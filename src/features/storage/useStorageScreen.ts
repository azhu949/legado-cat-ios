import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import {
  CHAPTER_CACHE_LIMIT_OPTIONS,
  DEFAULT_CHAPTER_CACHE_LIMIT_BYTES,
  enforceChapterCacheLimit,
  loadChapterCacheLimit,
  saveChapterCacheLimit,
} from '@/services/chapterCacheLimit';
import {
  clearChapterCache,
  clearOldBackups,
  clearSourceFileCache,
  clearTtsCache,
  clearWebCacheFiles,
  getStorageOverview,
  vacuumDatabase,
  type StorageOverview,
} from '@/services/storage';
import { getErrorMessage } from '@/utils/errors';
import { formatFileSize } from '@/utils/format';

/**
 * 存储管理。
 *
 * 只做体积统计与清理，不提供任意目录浏览：
 * 导入的书籍与字体属于用户数据，需要在各自的页面里删除。
 */

type BusyKey =
  'chapter' | 'tts' | 'sourceFiles' | 'backups' | 'web' | 'vacuum' | 'all' | 'limit' | null;

function describeSourceFileClear(result: ReturnType<typeof clearSourceFileCache>) {
  const cleared = result.removed > 0 || result.bytes > 0;
  const summary = cleared ? `书源文件缓存（释放 ${formatFileSize(result.bytes)}）` : '';
  const warning = [
    result.failed > 0 ? `书源文件缓存有 ${result.failed} 项处理失败，请稍后重试。` : '',
    result.invalidIndex ? '书源文件索引异常，未删除无法确认归属的文件。' : '',
  ].join('');

  return { summary, warning };
}

/** 默认上限的显示名与选项保持一致 */
const DEFAULT_CHAPTER_CACHE_LIMIT_LABEL =
  CHAPTER_CACHE_LIMIT_OPTIONS.find((option) => option.bytes === DEFAULT_CHAPTER_CACHE_LIMIT_BYTES)
    ?.label ?? formatFileSize(DEFAULT_CHAPTER_CACHE_LIMIT_BYTES);

export const STORAGE_NOTE =
  '包含数据库、导入书籍与封面、字体、朗读缓存、书源文件缓存、本地备份与网页缓存。系统缓存与安装包不计入。';
export const LIMIT_DEFAULT_NOTE = `默认上限为 ${DEFAULT_CHAPTER_CACHE_LIMIT_LABEL}。选择「不限」会关闭自动清理，已有缓存会保留。`;
export const LIMIT_NOTE =
  '仅统计可重新下载的在线书正文。写入章节或调整上限时，超出部分从最早缓存的章节开始清理。手动编辑过的章节、当前阅读章节、导入书与 RSS 正文会保留。整书离线期间暂缓清理。';
export const USER_DATA_NOTE =
  '导入的书籍请在「本地书籍」移除，字体请在阅读页「排版 → 字体」里删除。导入的 TXT / EPUB 正文与 RSS 文章正文不参与缓存清理。';
export const TABLES_NOTE =
  '正文缓存与阅读数据都在同一个数据库文件里，删除数据后可用「整理数据库」回收空间。';

/**
 * 让出一帧：先让忙碌状态渲染到界面，再执行会阻塞 JS 线程的文件遍历与删除。
 * 只等待微任务不足以让原生侧交付一次绘制。
 */
function yieldToUi(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      setTimeout(resolve, 0);
    });
  });
}

/** Android 额外请求 WebView 清理私有缓存，返回 false 表示已排队。 */
export function useStorageScreen(requestAndroidWebClear?: () => boolean) {
  const router = useRouter();

  const [overview, setOverview] = useState<StorageOverview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<BusyKey>(null);
  const [tablesOpen, setTablesOpen] = useState(false);
  const [cacheLimitBytes, setCacheLimitBytes] = useState(DEFAULT_CHAPTER_CACHE_LIMIT_BYTES);

  const refresh = useCallback(async () => {
    try {
      setOverview(await getStorageOverview());
      setLoadError(null);
    } catch (error) {
      setLoadError(getErrorMessage(error));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
      loadChapterCacheLimit()
        .then((bytes) => setCacheLimitBytes(bytes))
        .catch(() => undefined);
    }, [refresh]),
  );

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace('/(tabs)/profile');
  };

  const clearWebCache = async () => {
    const freed = await clearWebCacheFiles();
    const requested = requestAndroidWebClear?.();
    return { freed, requested, queued: requested === false };
  };

  const handleSelectCacheLimit = (bytes: number) => {
    if (busy || bytes === cacheLimitBytes) {
      return;
    }

    void (async () => {
      setBusy('limit');
      // Picker 会先在原生侧选中，保存失败时也要让它同步回原值。
      setCacheLimitBytes(bytes);
      let saved: number;

      try {
        saved = await saveChapterCacheLimit(bytes);
        setCacheLimitBytes(saved);
      } catch (error) {
        setCacheLimitBytes(cacheLimitBytes);
        setBusy(null);
        Alert.alert('保存失败', getErrorMessage(error));
        return;
      }

      try {
        const result = saved > 0 ? await enforceChapterCacheLimit() : null;
        await refresh();

        if (result && result.removedChapters > 0) {
          Alert.alert(
            '已保存',
            `已按新上限自动清理 ${result.removedChapters} 章在线书正文缓存，释放 ${formatFileSize(result.freedBytes)}。`,
          );
        }
      } catch (error) {
        Alert.alert('上限已保存，自动清理失败', getErrorMessage(error));
      } finally {
        setBusy(null);
      }
    })();
  };

  const sourceFiles = overview?.files.find((group) => group.key === 'sourceFiles');
  const tts = overview?.files.find((group) => group.key === 'tts');
  const backups = overview?.files.find((group) => group.key === 'backups');

  const confirmAction = (
    key: Exclude<BusyKey, 'limit' | null>,
    title: string,
    message: string,
    perform: () => Promise<[string, string]> | [string, string],
  ) => {
    if (busy) return;

    const run = async () => {
      setBusy(key);
      try {
        await yieldToUi();
        const [resultTitle, resultMessage] = await perform();
        await refresh();
        Alert.alert(resultTitle, resultMessage);
      } catch (error) {
        Alert.alert(key === 'vacuum' ? '整理失败' : '清理失败', getErrorMessage(error));
      } finally {
        setBusy(null);
      }
    };

    Alert.alert(title, message, [
      { text: '取消', style: 'cancel' },
      {
        text: key === 'vacuum' ? '开始整理' : '清理',
        style: key === 'vacuum' ? 'default' : 'destructive',
        onPress: () => void run(),
      },
    ]);
  };

  const handleClearChapterCache = () => {
    if (!overview) return;

    const { chapters, bytes } = overview.chapterCache;
    confirmAction(
      'chapter',
      '清理正文缓存',
      `将删除 ${chapters} 章在线书的已缓存正文（约 ${formatFileSize(bytes)}），下次阅读时重新下载；手动编辑过的章节会保留。导入的 TXT / EPUB 正文属于用户数据，RSS 文章正文在订阅源轮换后可能已无法重新获取，两者都不会被删除。\n\n书架、目录、阅读进度、书签与划线不受影响；当前打开的阅读页可能仍保留内存中的正文，重新进入后生效。`,
      async () => {
        const removed = await clearChapterCache();
        return ['已清理', `共清除 ${removed} 章正文缓存。`];
      },
    );
  };

  const handleClearTtsCache = () => {
    if (!overview) return;

    confirmAction(
      'tts',
      '清理 TTS 音频',
      `将删除 HTTP TTS 朗读缓存的 ${tts?.count ?? 0} 个音频文件（约 ${formatFileSize(tts?.bytes)}）。下一次朗读会重新请求接口生成音频。`,
      () => {
        const freed = clearTtsCache();
        return [
          '已清理',
          freed > 0
            ? `已释放 ${formatFileSize(freed)}。`
            : '没有释放空间：可能没有音频缓存，或缓存文件正被占用。',
        ];
      },
    );
  };

  const handleClearSourceFileCache = () => {
    if (!sourceFiles) return;

    confirmAction(
      'sourceFiles',
      '清理书源文件缓存',
      `将删除书源脚本下载的缓存文件及其索引（共 ${sourceFiles.count} 个文件，约 ${formatFileSize(sourceFiles.bytes)}）。下次使用时可能需要重新下载。不会清理正文缓存或导入的书籍。`,
      () => {
        const { summary, warning } = describeSourceFileClear(clearSourceFileCache());
        if (!summary) {
          return [warning ? '清理失败' : '无需清理', warning || '没有可清理的书源文件缓存。'];
        }
        return [warning ? '部分清理' : '已清理', `已清理${summary}。${warning}`];
      },
    );
  };

  const handleClearOldBackups = () => {
    if (!overview) return;

    confirmAction(
      'backups',
      '清理旧备份',
      `本地共有 ${backups?.count ?? 0} 份备份。将保留最新一份，其余全部删除，删除后无法恢复。\n\nWebDAV 上的备份不受影响。`,
      () => {
        const result = clearOldBackups();
        if (result.removed === 0) {
          return [
            result.failed > 0 ? '清理失败' : '无需清理',
            result.failed > 0
              ? `${result.failed} 份旧备份没能删除，可能正被系统占用，请稍后重试。`
              : '本地只有一份备份，已经保留。',
          ];
        }

        return [
          '已清理',
          result.failed > 0
            ? `删除 ${result.removed} 份旧备份，释放 ${formatFileSize(result.bytes)}；另有 ${result.failed} 份没能删除。`
            : `删除 ${result.removed} 份旧备份，释放 ${formatFileSize(result.bytes)}。`,
        ];
      },
    );
  };

  const handleClearWebCache = () => {
    confirmAction(
      'web',
      '清理网页缓存',
      '会清除内置浏览器的网络缓存：词典查询、RSS 文章与书源预览下次会重新加载页面。\n\n不影响书架数据与正文缓存。',
      async () => {
        const result = await clearWebCache();
        if (result.freed > 0) {
          return ['已清理', `已释放 ${formatFileSize(result.freed)}。`];
        }

        if (result.requested !== undefined) {
          return [
            result.requested ? '已请求清理' : '清理已排队',
            result.requested
              ? '已请求清除内置浏览器的网页缓存；Android 的缓存由系统维护，无法统计具体体积。'
              : '内置浏览器还没准备好，清理请求已排队，页面就绪后会自动执行。',
          ];
        }

        return ['没有释放空间', '可能还没有可清理的缓存，或缓存文件正被内置浏览器占用。'];
      },
    );
  };

  const handleClearAll = () => {
    if (!overview) return;

    confirmAction(
      'all',
      '一键清理',
      `将清理正文缓存（${overview.chapterCache.chapters} 章，仅在线书，手动编辑过的章节会保留）、TTS 音频、书源脚本下载的缓存文件及索引（约 ${formatFileSize(sourceFiles?.bytes)}）与网页缓存，并删除最新一份之外的本地备份。导入的 TXT / EPUB 正文（${overview.chapterCache.localChapters} 章，约 ${formatFileSize(overview.chapterCache.localBytes)}）与 RSS 文章正文不会被删除。\n\n书架、书源、目录、阅读进度、书签与划线不受影响；导入的书籍与字体需要到各自页面删除。`,
      async () => {
        const removedChapters = await clearChapterCache();
        const freedTts = clearTtsCache();
        const oldBackups = clearOldBackups();
        const webClear = await clearWebCache();
        const sourceClear = describeSourceFileClear(clearSourceFileCache());

        const parts = [
          removedChapters > 0 ? `正文缓存 ${removedChapters} 章` : '',
          freedTts > 0 ? `TTS 音频 ${formatFileSize(freedTts)}` : '',
          sourceClear.summary,
          oldBackups.removed > 0
            ? `旧备份 ${oldBackups.removed} 份（${formatFileSize(oldBackups.bytes)}）`
            : '',
          webClear.freed > 0 ? `网页缓存 ${formatFileSize(webClear.freed)}` : '',
          webClear.requested ? '网页缓存（已请求清理）' : '',
        ].filter(Boolean);

        const failedNote = [
          sourceClear.warning,
          oldBackups.failed > 0 ? `${oldBackups.failed} 份旧备份没能删除。` : '',
        ].join('');
        const queuedNote = webClear.queued
          ? '网页缓存清理已排队，内置浏览器就绪后会自动执行。'
          : '';
        const clearedNote = parts.length > 0 ? `已清理 ${parts.join('、')}。` : '';

        return [
          failedNote ? '清理未全部完成' : '清理完成',
          clearedNote + failedNote + queuedNote || '当前没有可清理的内容。',
        ];
      },
    );
  };

  const handleVacuum = () => {
    confirmAction(
      'vacuum',
      '整理数据库',
      '会对数据库执行 VACUUM：回收删除数据后留下的空闲页，数据库文件可能变小。\n\n整理期间请不要退出应用，耗时取决于数据量。',
      async () => {
        const result = await vacuumDatabase();
        const freed = Math.max(0, result.before - result.after);
        return [
          '整理完成',
          freed > 0
            ? `数据库 ${formatFileSize(result.before)} → ${formatFileSize(result.after)}，释放 ${formatFileSize(freed)}。`
            : `数据库当前 ${formatFileSize(result.after)}，没有可回收的空闲页。`,
        ];
      },
    );
  };

  /** 概览还没加载出来时，依赖统计的清理行给出的提示；加载成功后回落到各行原文案 */
  const unavailableHint = overview ? null : loadError ? '统计失败，点上方「重试」' : '统计中';

  const tablesMessage = overview
    ? [
        ...overview.database.tables.map((table) => `${table.label}：${table.rows} 行`),
        '',
        TABLES_NOTE,
      ].join('\n')
    : '';

  const usageRows = overview
    ? ([
        {
          id: 'database',
          title: '数据库',
          subtitle: `含可清理正文缓存（在线书）${formatFileSize(overview.chapterCache.bytes)} · 导入书正文 ${formatFileSize(overview.chapterCache.localBytes)} · ${overview.database.tables.length} 项数据`,
          trailing: formatFileSize(overview.database.bytes),
        },
        ...overview.files.map(({ key, label, count, bytes }) => ({
          id: key,
          title: label,
          subtitle:
            key === 'backups'
              ? `${count} 份`
              : `${count} 个文件${key === 'sourceFiles' ? '（含索引）' : ''}`,
          trailing: formatFileSize(bytes),
        })),
        {
          id: 'web',
          title: '网页缓存',
          subtitle: requestAndroidWebClear ? '由系统维护，无法统计体积' : 'WebView 与网络临时文件',
          trailing: requestAndroidWebClear ? '系统管理' : formatFileSize(overview.webCacheBytes),
        },
      ] as const)
    : [];

  const cleanupRows = [
    {
      id: 'chapter',
      title: '清理正文缓存',
      subtitle: unavailableHint ?? '删除在线书的已缓存正文，阅读时重新下载；RSS 文章正文保留',
      trailing: overview
        ? `${overview.chapterCache.chapters} 章 · ${formatFileSize(overview.chapterCache.bytes)}`
        : '—',
      onPress: overview ? handleClearChapterCache : undefined,
    },
    {
      id: 'tts',
      title: '清理 TTS 音频',
      subtitle: unavailableHint ?? 'HTTP TTS 生成的朗读音频缓存',
      trailing: tts ? formatFileSize(tts.bytes) : '—',
      onPress: overview ? handleClearTtsCache : undefined,
    },
    {
      id: 'sourceFiles',
      title: '清理书源文件缓存',
      subtitle: unavailableHint ?? '书源脚本下载的缓存文件及索引',
      trailing: sourceFiles ? formatFileSize(sourceFiles.bytes) : '—',
      onPress: sourceFiles ? handleClearSourceFileCache : undefined,
    },
    {
      id: 'backups',
      title: '清理旧备份',
      subtitle: unavailableHint ?? '只保留最新一份本地备份',
      trailing: backups ? `${backups.count} 份` : '—',
      onPress: overview ? handleClearOldBackups : undefined,
    },
    {
      id: 'web',
      title: '清理网页缓存',
      subtitle: '词典、RSS 与书源预览的内置浏览器缓存',
      trailing: undefined,
      onPress: handleClearWebCache,
    },
  ] as const;

  return {
    goBack,
    overview,
    loadError,
    refresh,
    busy,
    usageRows,
    cleanupRows,
    cacheLimitBytes,
    handleSelectCacheLimit,
    handleClearAll,
    tablesOpen,
    setTablesOpen,
    tablesMessage,
    handleVacuum,
  };
}
