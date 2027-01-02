import * as DocumentPicker from 'expo-document-picker';
import { useIsFocused, usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import {
  MAX_BOOK_LIST_BYTES,
  MAX_IMPORT_BOOKS,
  MAX_IMPORT_SEARCH_SOURCES,
  importBookList,
  readBookListFile,
  type BookListItem,
  type ImportBookListOutcome,
} from '@/services/bookList';
import { useBookshelfUpdateStore } from '@/stores/bookshelfUpdateStore';
import { getErrorMessage } from '@/utils/errors';

export interface BookImportRow {
  index: number;
  book: BookListItem;
  outcome: ImportBookListOutcome | 'unprocessed';
  detail: string | null;
}

interface BookImportReport {
  title: string;
  summary: string;
  rows: BookImportRow[];
}

interface ImportProgress {
  done: number;
  total: number;
  title: string;
  canceling: boolean;
}

export function useBookListImport(blocked: boolean) {
  const focused = useIsFocused();
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [report, setReport] = useState<BookImportReport | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);
  const leavePrompt = useRef<{ onStay?: () => void } | null>(null);

  // 临时失焦不应取消任务。真正移除页面时才清理仍在执行的请求。
  useEffect(() => {
    return () => {
      controllerRef.current?.abort();
      controllerRef.current = null;
      leavePrompt.current = null;
    };
  }, []);

  function cancel() {
    const controller = controllerRef.current;
    if (!controller || controller.signal.aborted) return;
    setProgress((current) => current && { ...current, canceling: true });
    controller.abort();
  }

  usePreventRemove(!!progress && !progress.canceling, ({ repeat }) => {
    if (leavePrompt.current) return;
    leavePrompt.current = {};
    Alert.alert('停止导入并返回？', '返回会停止后续导入，已加入书架的书籍会保留。', [
      {
        text: '留在此页',
        style: 'cancel',
        onPress: () => {
          const pending = leavePrompt.current;
          leavePrompt.current = null;
          pending?.onStay?.();
        },
      },
      {
        text: '停止并返回',
        style: 'destructive',
        onPress: () => {
          cancel();
          repeat();
        },
      },
    ]);
  });

  // 用户考虑是否返回时，任务可能已经结束。选择留下后再展示结果或错误。
  function presentWhenReady(present: () => void) {
    if (leavePrompt.current) leavePrompt.current.onStay = present;
    else present();
  }

  async function run(rows: BookImportRow[], selected = rows) {
    if (blocked || controllerRef.current || !selected.length) return;

    const controller = new AbortController();
    controllerRef.current = controller;
    const retry = selected[0].outcome !== 'unprocessed';
    const items = selected.map((row) => row.book);
    function updateProgress(done: number, total: number, current: BookListItem) {
      if (!controller.signal.aborted) {
        setProgress({ done, total, title: current.name, canceling: false });
      }
    }

    updateProgress(0, items.length, items[0]);
    try {
      const result = await importBookList(items, {
        signal: controller.signal,
        shouldCancel: () => controller.signal.aborted,
        onProgress: updateProgress,
      });
      if (result.added > 0) useBookshelfUpdateStore.getState().bumpRefreshTick();
      if (controllerRef.current !== controller) return;

      // 服务按输入顺序返回已处理的前缀。按原位置回填，保留同名条目和中断前的其他结果。
      const next = rows.slice();
      result.items.forEach(({ outcome, detail }, index) => {
        const row = selected[index];
        next[row.index] = { ...row, outcome, detail };
      });
      const action = retry ? '重试' : '书单导入';
      const summary = [`共 ${rows.length} 本`];
      if (retry) {
        summary.push(`本次重试已处理 ${result.items.length}/${selected.length} 本`);
      } else if (result.canceled) {
        summary.push(`未处理 ${selected.length - result.items.length} 本`);
      }
      setReport({
        title: `${action}${result.canceled ? '已取消' : '完成'}`,
        summary: summary.join(' · '),
        rows: next,
      });
      presentWhenReady(() => setReportOpen(true));
    } catch (error) {
      if (!controller.signal.aborted) {
        presentWhenReady(() => Alert.alert('导入书单失败', getErrorMessage(error)));
      }
    } finally {
      controllerRef.current = null;
      setProgress(null);
    }
  }

  async function pick() {
    if (blocked || controllerRef.current) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    setReading(true);
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (controller.signal.aborted || picked.canceled) return;
      const asset = picked.assets[0];
      if (!asset) return;
      if (!asset.name.toLowerCase().endsWith('.json')) {
        Alert.alert('不支持的格式', '请选择 JSON 书单文件，例如 Legado 导出的 books.json。');
        return;
      }
      if (typeof asset.size === 'number' && asset.size > MAX_BOOK_LIST_BYTES) {
        Alert.alert('读取书单失败', '书单文件过大，请精简后再导入');
        return;
      }

      const items = await readBookListFile(asset.uri);
      if (controller.signal.aborted) return;
      Alert.alert(
        '导入书单',
        `将从「${asset.name}」导入 ${items.length} 本书。\n\n按书名和作者搜索，跳过书架中已有的书。每本最多搜索 ${MAX_IMPORT_SEARCH_SOURCES} 个已启用的书源，单次最多导入 ${MAX_IMPORT_BOOKS} 本。\n\n本地书与 RSS 书无法仅凭书单恢复。导入可随时停止，已加入的书会保留。`,
        [
          { text: '取消', style: 'cancel' },
          {
            text: '开始导入',
            onPress: () =>
              void run(
                items.map((book, index) => ({ index, book, outcome: 'unprocessed', detail: null })),
              ),
          },
        ],
      );
    } catch (error) {
      if (!controller.signal.aborted) Alert.alert('读取书单失败', getErrorMessage(error));
    } finally {
      controllerRef.current = null;
      setReading(false);
    }
  }

  return {
    reading,
    progress,
    cancel,
    pick,
    report,
    reportOpen: reportOpen && focused,
    setReportOpen,
    retry: (selected: BookImportRow[]) => {
      if (report) void run(report.rows, selected);
    },
  };
}
