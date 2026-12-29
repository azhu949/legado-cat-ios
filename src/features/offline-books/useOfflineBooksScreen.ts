import { useIsFocused, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useEffect, useMemo, useState } from 'react';
import { Alert } from 'react-native';

import {
  MAX_BATCH_EXPORT_BOOKS,
  MAX_BATCH_EXPORT_TOTAL_BYTES,
  exportBookFile,
  exportBooksZip,
} from '@/services/bookExport';
import {
  isBookOffline,
  loadOfflineBooks,
  type OfflineBookItem,
  type OfflineBooksData,
} from '@/services/offlineBooks';
import { useAppStore } from '@/stores/appStore';
import { useOfflineBooksStore, type OfflineBookTask } from '@/stores/offlineBooksStore';
import { getErrorMessage } from '@/utils/errors';
import { formatFileSize } from '@/utils/format';

/**
 * 离线管理。
 *
 * 汇总在线书的离线进度与正文占用，支持单本/批量离线、取消任务与清除缓存，
 * 并可搜索/筛选后单本或批量导出已缓存正文（未缓存章节写入占位标记）。
 * 任务通过 offlineBooksStore 的串行队列执行，离开页面后仍会继续。
 */

export const OFFLINE_FILTER_OPTIONS = [
  { value: 'all', label: '全部' },
  { value: 'offline', label: '已离线' },
  { value: 'partial', label: '部分' },
  { value: 'none', label: '未离线' },
] as const;

type OfflineFilter = (typeof OFFLINE_FILTER_OPTIONS)[number]['value'];

const EMPTY_BOOKS: readonly OfflineBookItem[] = [];

function matchesFilter(item: OfflineBookItem, filter: OfflineFilter): boolean {
  if (filter === 'offline') {
    return isBookOffline(item);
  }

  if (filter === 'partial') {
    return !isBookOffline(item) && item.cachedChapters > 0;
  }

  if (filter === 'none') {
    return item.cachedChapters === 0;
  }

  return true;
}

function bookStatusLabel(item: OfflineBookItem, task: OfflineBookTask | undefined): string {
  if (task) {
    if (task.canceling) {
      return '正在取消，已完成部分会保留';
    }

    if (task.pendingTotal === null) {
      return task.status === 'queued' ? '排队中 · 待加载目录' : '正在加载目录';
    }

    if (task.status === 'queued') {
      return `排队中 · 本次 ${task.pendingTotal} 章`;
    }

    return `离线中 · 本次 ${task.done} / ${task.pendingTotal} 章`;
  }

  if (isBookOffline(item)) {
    return '已离线';
  }

  if (item.cachedChapters === 0) {
    return '未离线';
  }

  return item.outdatedChapters ? `${item.outdatedChapters} 章待更新配色` : '部分缓存';
}

function bookProgressRatio(item: OfflineBookItem, task: OfflineBookTask | undefined): number {
  if (task) {
    return task.pendingTotal ? Math.min(1, task.done / task.pendingTotal) : 0;
  }

  if (item.totalChapters <= 0) {
    return 0;
  }

  return Math.min(1, (item.cachedChapters - item.outdatedChapters) / item.totalChapters);
}

export function useOfflineBooksScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const ready = useAppStore((state) => state.bootstrapStatus === 'ready');
  const [data, setData] = useState<OfflineBooksData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [clearingId, setClearingId] = useState<string | null>(null);
  const [clearingAll, setClearingAll] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [filter, setFilter] = useState<OfflineFilter>('all');
  const [chapterLimits, setChapterLimits] = useState<Record<string, number>>({});
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [exportingAll, setExportingAll] = useState(false);

  const tasks = useOfflineBooksStore((state) => state.tasks);
  const revision = useOfflineBooksStore((state) => state.revision);
  const startOffline = useOfflineBooksStore((state) => state.startOffline);
  const cancelBook = useOfflineBooksStore((state) => state.cancelBook);
  const cancelAll = useOfflineBooksStore((state) => state.cancelAll);
  const clearBookCache = useOfflineBooksStore((state) => state.clearBookCache);
  const clearAllCaches = useOfflineBooksStore((state) => state.clearAllCaches);

  const retry = () => {
    setError(null);
    setRetryCount((count) => count + 1);
  };

  // 只在页面可见时读取统计，任务结束或重试时使上一次查询失效。
  useEffect(() => {
    if (!isFocused || !ready) return;

    let active = true;
    loadOfflineBooks()
      .then((next) => {
        if (active) {
          setData(next);
          setError(null);
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(getErrorMessage(loadError));
      });

    return () => {
      active = false;
    };
  }, [isFocused, ready, revision, retryCount]);

  const busy = clearingId !== null || clearingAll || exportingId !== null || exportingAll;
  const books = data?.books ?? EMPTY_BOOKS;
  const summary = data?.summary ?? null;
  const taskList = Object.values(tasks);
  const hasActiveTasks = taskList.length > 0;
  const canClearAll = !busy && !hasActiveTasks && (summary?.cachedChapters ?? 0) > 0;

  const runOffline = async (bookIds: string[], chapterLimit?: number) => {
    if (bookIds.length === 0) {
      return;
    }

    try {
      const results = await startOffline(bookIds, chapterLimit);
      const cached = results.reduce((sum, result) => sum + result.cached, 0);
      const failed = results.reduce((sum, result) => sum + result.failed, 0);
      const canceledCount = results.filter((result) => result.canceled).length;
      const errorResults = results.filter((result) => result.error);

      if (results.length === 1) {
        const [result] = results;

        if (!result) {
          return;
        }

        if (result.error) {
          Alert.alert('离线失败', result.error);
          return;
        }

        if (result.canceled) {
          Alert.alert(
            '离线已取消',
            `本次缓存 ${result.cached} 章，失败 ${result.failed} 章；已缓存章节会保留。`,
          );
          return;
        }

        if (result.cached === 0 && result.failed === 0) {
          Alert.alert('无需离线', '本次范围内没有需要下载的章节。');
          return;
        }

        Alert.alert(
          result.failed > 0 ? '离线部分完成' : '本次离线完成',
          result.failed > 0
            ? `本次缓存 ${result.cached} 章，失败 ${result.failed} 章。失败的章节可稍后重新离线。`
            : `本次缓存 ${result.cached} 章。`,
        );
        return;
      }

      const title =
        canceledCount > 0
          ? '离线已取消'
          : errorResults.length > 0 || failed > 0
            ? '离线部分完成'
            : '离线完成';
      const lines = [
        `共 ${results.length} 本书：本次缓存 ${cached} 章${failed > 0 ? `，失败 ${failed} 章` : ''}${canceledCount > 0 ? `，取消 ${canceledCount} 本` : ''}。`,
      ];

      if (errorResults.length > 0) {
        lines.push(
          `${errorResults.length} 本未能启动：${errorResults
            .slice(0, 2)
            .map((result) => result.error)
            .filter(Boolean)
            .join('；')}`,
        );
      }

      Alert.alert(title, lines.join('\n'));
    } catch (offlineError) {
      Alert.alert('离线失败', getErrorMessage(offlineError));
    }
  };

  const runClearBook = async (item: OfflineBookItem) => {
    setClearingId(item.bookId);

    try {
      const result = await clearBookCache(item.bookId);

      if (result.skipped) {
        return;
      }

      Alert.alert(
        '已清除',
        result.preservedCount > 0
          ? `共清除 ${result.removedCount} 章正文缓存，${result.preservedCount} 章手动编辑的正文已保留。`
          : `共清除 ${result.removedCount} 章正文缓存。`,
      );
    } catch (clearError) {
      Alert.alert('清除失败', getErrorMessage(clearError));
    } finally {
      setClearingId(null);
    }
  };

  const handleClearBook = (item: OfflineBookItem) => {
    if (busy || tasks[item.bookId] || item.cachedChapters === 0) {
      return;
    }

    Alert.alert(
      '清除缓存',
      `将清除《${item.title}》已缓存的 ${item.cachedChapters} 章正文（约 ${formatFileSize(item.cachedBytes)}），下次阅读时重新下载；手动编辑过的章节会保留。\n\n书架、目录、阅读进度、书签与划线不受影响。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '清除',
          style: 'destructive',
          onPress: () => {
            void runClearBook(item);
          },
        },
      ],
    );
  };

  const performClearAll = async () => {
    setClearingAll(true);

    try {
      const removed = await clearAllCaches();
      Alert.alert('已清除', `共清除 ${removed} 章正文缓存，手动编辑的章节已保留。`);
    } catch (clearError) {
      Alert.alert('清除失败', getErrorMessage(clearError));
    } finally {
      setClearingAll(false);
    }
  };

  const handleClearAll = () => {
    if (!summary || !canClearAll) {
      return;
    }

    Alert.alert(
      '清除全部缓存',
      `将清除全部在线书已缓存的 ${summary.cachedChapters} 章正文（约 ${formatFileSize(summary.cachedBytes)}），下次阅读时重新下载；手动编辑过的章节会保留。\n\n导入的 TXT / EPUB 与 RSS 文章正文不会受影响。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '清除',
          style: 'destructive',
          onPress: () => {
            void performClearAll();
          },
        },
      ],
    );
  };

  const keywordText = keyword.trim().toLowerCase();
  const filtering = keywordText.length > 0 || filter !== 'all';
  // 下载进度只更新行内状态，保持列表数据引用稳定，避免重置 iOS 列表的行高缓存。
  const filteredBooks = useMemo(() => {
    if (!filtering) return books;

    return books.filter((item) => {
      if (!matchesFilter(item, filter)) return false;
      if (!keywordText) return true;

      const haystack = `${item.title}\n${item.author ?? ''}`.toLowerCase();
      return haystack.includes(keywordText);
    });
  }, [books, filter, filtering, keywordText]);

  // 只有批量导出跟随搜索与筛选，全部离线和全部清除始终作用于整个书架。
  const exportTargets = filteredBooks.filter(
    (item) => item.cachedChapters > 0 && !tasks[item.bookId],
  );
  const exportChapters = exportTargets.reduce((sum, item) => sum + item.cachedChapters, 0);
  const offlineTargets = books.filter(
    (item) => (item.totalChapters === 0 || item.pendingChapters > 0) && !tasks[item.bookId],
  );
  const remainingChapters = offlineTargets.reduce((sum, item) => sum + item.pendingChapters, 0);

  const canStartAll = !busy && !hasActiveTasks && offlineTargets.length > 0;
  const canExportAll = !busy && !hasActiveTasks && exportTargets.length > 0;

  const performExportBook = async (item: OfflineBookItem) => {
    setExportingId(item.bookId);

    try {
      const file = await exportBookFile(item.bookId);
      const available = await Sharing.isAvailableAsync();

      if (!available) {
        Alert.alert('导出完成', `已生成 ${file.fileName}，当前设备不支持系统分享。`);
        return;
      }

      await Sharing.shareAsync(file.uri, { mimeType: file.mimeType });
    } catch (exportError) {
      Alert.alert('导出失败', getErrorMessage(exportError));
    } finally {
      setExportingId(null);
    }
  };

  const handleExportBook = (item: OfflineBookItem) => {
    if (busy || tasks[item.bookId] || item.cachedChapters === 0) {
      return;
    }

    if (item.cachedChapters < item.totalChapters) {
      Alert.alert(
        '缓存正文不完整',
        `《${item.title}》已缓存 ${item.cachedChapters} / ${item.totalChapters} 章。导出文件会按目录顺序标记未缓存章节，可先离线完整后再导出。`,
        [
          { text: '取消', style: 'cancel' },
          {
            text: '导出已缓存内容',
            onPress: () => {
              void performExportBook(item);
            },
          },
        ],
      );
      return;
    }

    void performExportBook(item);
  };

  const performBatchExport = async (bookIds: string[]) => {
    setExportingAll(true);

    try {
      const result = await exportBooksZip(bookIds);
      const available = await Sharing.isAvailableAsync();

      if (!available) {
        Alert.alert('导出完成', `已生成 ${result.file.fileName}，当前设备不支持系统分享。`);
        return;
      }

      await Sharing.shareAsync(result.file.uri, { mimeType: result.file.mimeType });

      if (result.failed.length > 0) {
        const failureLines = result.failed
          .slice(0, 5)
          .map((failure) => `《${failure.title}》：${failure.reason}`)
          .join('\n');

        Alert.alert(
          '部分书籍未导出',
          `${result.exportedCount} 本已打包，${result.failed.length} 本失败。\n${failureLines}`,
        );
      }
    } catch (exportError) {
      Alert.alert('导出失败', getErrorMessage(exportError));
    } finally {
      setExportingAll(false);
    }
  };

  const handleExportAll = () => {
    if (!data || busy || hasActiveTasks) {
      return;
    }

    if (exportTargets.length === 0) {
      Alert.alert('没有可导出的缓存', '当前筛选结果中没有已缓存正文的书籍。');
      return;
    }

    if (exportTargets.length > MAX_BATCH_EXPORT_BOOKS) {
      Alert.alert(
        '无法导出',
        `单次最多导出 ${MAX_BATCH_EXPORT_BOOKS} 本，当前有 ${exportTargets.length} 本，请通过搜索或筛选缩小范围后分批导出。`,
      );
      return;
    }

    const targetIds = exportTargets.map((item) => item.bookId);
    const scopeLabel = filtering ? '当前筛选结果中' : '';

    Alert.alert(
      '导出缓存正文',
      `将把${scopeLabel} ${exportTargets.length} 本已缓存书籍（共 ${exportChapters} 章）按目录顺序导出为 TXT 并打包为 zip。未缓存章节会以 [未缓存章节] 标记，导出过程不会下载新章节。\n\n单次最多导出 ${MAX_BATCH_EXPORT_BOOKS} 本、总大小不超过 ${Math.round(
        MAX_BATCH_EXPORT_TOTAL_BYTES / (1024 * 1024),
      )} MB，超过限制的书籍会跳过并在结束时说明。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '开始导出',
          onPress: () => {
            void performBatchExport(targetIds);
          },
        },
      ],
    );
  };

  const handleStartAll = () => {
    if (!canStartAll) {
      return;
    }

    const targetIds = offlineTargets.map((item) => item.bookId);
    const missingCatalogs = offlineTargets.filter((item) => item.totalChapters === 0).length;
    const scope = missingCatalogs
      ? `其中 ${missingCatalogs} 本需先加载目录，章数待确认`
      : `共约 ${remainingChapters} 章`;

    Alert.alert(
      '全部离线',
      `将为 ${offlineTargets.length} 本书离线剩余章节，${scope}。任务会逐本串行执行，可随时取消。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '开始',
          onPress: () => {
            void runOffline(targetIds);
          },
        },
      ],
    );
  };

  const getBookRow = (item: OfflineBookItem) => {
    const task = tasks[item.bookId];
    const hasCache = item.cachedChapters > 0;
    const needsCatalog = item.totalChapters === 0;
    const canStart = !task && (needsCatalog || item.pendingChapters > 0);
    // 0 表示全部剩余章节。按书保存选择，筛选或列表行复用时不会串到其他书。
    const selected = chapterLimits[item.bookId] ?? 0;
    const chapterLimit = needsCatalog ? selected : Math.min(selected, item.pendingChapters);
    const selectChapterLimit = (count: number) => {
      if (!canStart || busy) return;
      setChapterLimits((previous) => ({ ...previous, [item.bookId]: count }));
    };

    return {
      task,
      chapterLimit,
      selectChapterLimit,
      onCustomChapterLimit: () => {
        if (!canStart || busy) return;
        Alert.prompt(
          '本次离线章数',
          needsCatalog
            ? `《${item.title}》将在加载目录后按顺序离线，最多下载指定章数。`
            : `《${item.title}》还有 ${item.pendingChapters} 章待下载，按目录顺序离线。`,
          [
            { text: '取消', style: 'cancel' },
            {
              text: '确定',
              onPress: (value) => {
                const input = value?.trim() ?? '';
                const count = Number(input);
                if (!/^\d+$/.test(input) || !Number.isSafeInteger(count) || count < 1) {
                  Alert.alert('章数无效', '请输入正整数。');
                  return;
                }
                selectChapterLimit(needsCatalog ? count : Math.min(count, item.pendingChapters));
              },
            },
          ],
          'plain-text',
          chapterLimit ? String(chapterLimit) : '',
          'number-pad',
        );
      },
      statusLabel: bookStatusLabel(item, task),
      progress:
        task?.pendingTotal !== null && (task || hasCache) ? bookProgressRatio(item, task) : null,
      startLabel: canStart ? (hasCache ? '继续离线' : '开始离线') : null,
      clearing: clearingId === item.bookId,
      exporting: exportingId === item.bookId,
      onOpen: () => router.push(`/book/${item.bookId}`),
      onStart: () => {
        if (canStart && !busy) void runOffline([item.bookId], chapterLimit || undefined);
      },
      onCancel: () => cancelBook(item.bookId),
      onExport: () => handleExportBook(item),
      onClear: () => handleClearBook(item),
    };
  };

  return {
    ready,
    summary,
    error,
    retry,
    setKeyword,
    filter,
    setFilter,
    filtering,
    filteredBooks,
    getBookRow,
    busy,
    hasActiveTasks,
    cancelingAll: hasActiveTasks && taskList.every((task) => task.canceling),
    cancelAll,
    canStartAll,
    handleStartAll,
    canExportAll,
    exportingAll,
    handleExportAll,
    canClearAll,
    clearingAll,
    handleClearAll,
  };
}
