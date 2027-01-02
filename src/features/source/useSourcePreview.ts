import { useEffect, useRef, useState } from 'react';

import type { SourceBookSummary } from '@/engine/source/legadoBook';
import { resolveDetailBookType } from '@/engine/source/legadoConfig';
import type { PreviewCatalogTask } from '@/services/onlineBook';
import {
  loadSourceCatalog,
  loadSourceDetail,
  runPreviewRequest,
  type DecodedSourceCover,
  type PartialCatalog,
  type SourceCatalogPreview,
  type SourceDetailPreview,
  type SourcePreviewOptions,
} from '@/services/sourcePreview';
import { AppError, getErrorMessage } from '@/utils/errors';

/** 页面按书源、书址和类型重新挂载。目录只在用户打开时获取，失败保留详情。 */
export function useSourcePreview(sourceId: string, bookUrl: string, bookType: number | null) {
  const [summary, setSummary] = useState<SourceBookSummary | null>(null);
  const [preview, setPreview] = useState<SourceDetailPreview | null>(null);
  const [catalog, setCatalog] = useState<SourceCatalogPreview | null>(null);
  const [partial, setPartial] = useState<PartialCatalog | null>(null);
  const [catalogTask, setCatalogTask] = useState<PreviewCatalogTask | null>(null);
  const [notice, setNotice] = useState<string | null>('正在加载详情');
  const [error, setError] = useState<string | null>(null);
  const [loadOptions, setLoadOptions] = useState<{ stage: '详情' | '目录'; type: number | null }>({
    stage: '详情',
    type: bookType,
  });
  const resolvedType = resolveDetailBookType(
    partial?.detail.type ?? summary?.type,
    loadOptions.type,
    partial?.bookKind ?? preview?.bookKind,
  );
  const request = useRef<AbortController | null>(null);
  const coverCache = useRef<DecodedSourceCover | null>(null);

  useEffect(() => {
    if (!sourceId || !bookUrl) return;

    const { stage, type } = loadOptions;
    const controller = new AbortController();
    request.current = controller;
    let reportToShelf: SourcePreviewOptions['onCatalogProgress'];
    let latest: PartialCatalog | undefined;
    const options = (signal: AbortSignal, progress: () => void): SourcePreviewOptions => ({
      book: { type },
      coverCache,
      signal,
      onDetail: (detail) => {
        if (signal.aborted) return;
        // 目录阶段会重跑详情规则，保留已完成封面解密的详情，直到整次请求成功。
        if (stage === '详情') setSummary(detail);
        progress();
      },
      includePartialCatalog: true,
      onCatalogProgress: (processed, snapshot) => {
        if (signal.aborted) return;
        latest = snapshot;
        if (request.current === controller) {
          if (snapshot) setPartial(snapshot);
          setNotice(`正在解析目录，已处理 ${processed} 条`);
        }
        reportToShelf?.(processed, snapshot);
        progress();
      },
    });

    const load = async () => {
      if (stage === '详情') {
        return runPreviewRequest(stage, controller, (signal, progress) =>
          loadSourceDetail(sourceId, bookUrl, options(signal, progress)),
        );
      }

      const task = runPreviewRequest(stage, controller, (signal, progress) =>
        loadSourceCatalog(sourceId, bookUrl, options(signal, progress)),
      );
      // 加架和打开阅读器可能发生在解析期间，直接复用这次请求。
      setCatalogTask({
        sourceId,
        bookUrl,
        catalog: task,
        requestedType: type,
        retain: (report) => {
          reportToShelf = report;
          if (latest) report(latest.chapters.length, latest);
        },
      });
      const result = await task;
      if (result.bookKind !== 'file') {
        if (!result.chapters.some((chapter) => !chapter.isVolume)) {
          throw new AppError('TOC_EMPTY', '书源未返回可阅读的章节，请重试或换源。');
        }
        if (!controller.signal.aborted && request.current === controller) setCatalog(result);
      }
      return result;
    };

    void load()
      .then((result) => {
        if (controller.signal.aborted || request.current !== controller) return;
        setSummary(result.detail);
        setPreview(result);
      })
      .catch((reason) => {
        if (request.current !== controller) return;
        setCatalogTask(null);
        const message = getErrorMessage(reason);
        setError(controller.signal.aborted ? message : `${stage}加载失败：${message}`);
      })
      .finally(() => {
        if (request.current !== controller) return;
        setPartial(null);
        setNotice(null);
        request.current = null;
      });

    return () => {
      request.current = null;
      // 空目录书籍已接手请求时，离开预览页不再中断它。显式停止仍由用户控制。
      if (!reportToShelf) controller.abort();
    };
  }, [bookUrl, loadOptions, sourceId]);

  const start = (next: '详情' | '目录') => {
    if (request.current) return;
    // 目录会重跑详情规则，沿用上次结果确认的书籍类型。
    setLoadOptions({ stage: next, type: resolvedType });
    setPartial(null);
    setCatalog(null);
    setCatalogTask(null);
    setError(null);
    setNotice(`正在加载${next}`);
  };

  return {
    resolvedType,
    summary,
    preview,
    catalog,
    partial,
    catalogTask,
    notice,
    error,
    loadCatalog: () => start('目录'),
    retry: () => start(loadOptions.stage),
    stop: () => request.current?.abort(),
  };
}
