import { useEffect, useRef, useState } from 'react';

import type { SourceBookSummary } from '@/engine/source/legadoBook';
import {
  loadSourceCatalog,
  loadSourceDetail,
  runPreviewRequest,
  type DecodedSourceCover,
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
  const [catalogTask, setCatalogTask] = useState<Promise<SourceCatalogPreview> | null>(null);
  const [notice, setNotice] = useState<string | null>('正在加载详情');
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<'详情' | '目录'>('详情');
  const [reloadToken, setReloadToken] = useState(0);
  const request = useRef<AbortController | null>(null);
  const coverCache = useRef<DecodedSourceCover | null>(null);

  useEffect(() => {
    if (!sourceId || !bookUrl) return;

    const controller = new AbortController();
    request.current = controller;
    const options = (signal: AbortSignal, progress: () => void): SourcePreviewOptions => ({
      book: { type: bookType },
      coverCache,
      signal,
      onDetail: (detail) => {
        if (signal.aborted) return;
        // 目录阶段会重跑详情规则，保留已完成封面解密的详情，直到整次请求成功。
        if (stage === '详情') setSummary(detail);
        progress();
      },
      onCatalogProgress: (processed) => {
        if (signal.aborted) return;
        setNotice(`正在解析目录，已处理 ${processed} 条`);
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
      setCatalogTask(task);
      const result = await task;
      if (result.bookKind !== 'file') {
        if (!result.chapters.some((chapter) => !chapter.isVolume)) {
          throw new AppError('TOC_EMPTY', '书源未返回可阅读的章节，请重试或换源。');
        }
        if (!controller.signal.aborted) setCatalog(result);
      }
      return result;
    };

    void load()
      .then((result) => {
        if (controller.signal.aborted) return;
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
        setNotice(null);
        request.current = null;
      });

    return () => {
      request.current = null;
      controller.abort();
    };
  }, [bookType, bookUrl, reloadToken, sourceId, stage]);

  const start = (next: '详情' | '目录') => {
    if (request.current) return;
    setStage(next);
    setCatalog(null);
    setCatalogTask(null);
    setError(null);
    setNotice(`正在加载${next}`);
    setReloadToken((token) => token + 1);
  };

  return {
    summary,
    preview,
    catalog,
    catalogTask,
    notice,
    error,
    loadCatalog: () => start('目录'),
    retry: () => start(stage),
    stop: () => request.current?.abort(),
  };
}
