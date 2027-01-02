import { useEffect, useRef, useState } from 'react';

import type { ReviewWebHandle } from '@/components/ui/ReviewWebView';

import { parseWebReviews, type WebReviewSnapshot } from './web/reviewPage';

type Pending = { id: string; count: number };

// 部分网页会先移除按钮再追加评论，期间无法判断是否到底。
function waitingForPage(snapshot: WebReviewSnapshot, previousCount: number) {
  return (
    snapshot.comments.length <= previousCount &&
    (snapshot.pagination === 'more' || snapshot.pagination === 'unknown')
  );
}

/** 保持原网页挂载。解析失败时可直接使用原页，翻页失败时保留已读列表。 */
export function useWebReviews() {
  const webRef = useRef<ReviewWebHandle>(null);
  const [snapshot, setSnapshot] = useState<WebReviewSnapshot | null>(null);
  const [ready, setReady] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [original, setOriginal] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);

  useEffect(() => {
    if (snapshot || !ready) return;
    const timer = setTimeout(() => setFallback(true), 4500);
    return () => clearTimeout(timer);
  }, [snapshot, ready]);

  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => {
      setPending(null);
      if (pending.id === 'more') {
        setSnapshot((current) =>
          current && waitingForPage(current, pending.count)
            ? { ...current, pagination: 'retry' }
            : current,
        );
      } else {
        setOriginal(true);
      }
    }, 6000);
    return () => clearTimeout(timer);
  }, [pending]);

  const onMessage = (data: string) => {
    if (pending?.id.startsWith('web:') && data === '"reader-show-replies"') {
      setPending(null);
      setOriginal(true);
      return;
    }
    // 原网页只发送变化的快照，手动翻页或展开回复后也要同步到列表。
    const next = parseWebReviews(data);
    if (!next) return;
    setSnapshot(next);
    if (!pending) return;
    if (pending.id === 'more') {
      if (!waitingForPage(next, pending.count)) setPending(null);
    } else if (
      (next.comments.find((item) => item.id === pending.id)?.replies?.length ?? 0) > pending.count
    ) {
      setPending(null);
    }
  };

  const more = () => {
    if (pending || !snapshot) return;
    setPending({ id: 'more', count: snapshot.comments.length });
    webRef.current?.injectJavaScript('window.__readerReviews?.more(); true;');
  };

  const replies = (id: string) => {
    if (pending || !snapshot) return;
    const index = snapshot.comments.findIndex((item) => item.id === id);
    if (index < 0) return;
    setPending({ id, count: snapshot.comments[index].replies?.length ?? 0 });
    webRef.current?.injectJavaScript(`window.__readerReviews?.replies(${index}); true;`);
  };

  return {
    webRef,
    snapshot,
    original: original || (!snapshot && fallback),
    setOriginal,
    pending: pending?.id,
    more,
    replies,
    onMessage,
    onReady: () => setReady(true),
    onFailure: () => setFallback(true),
  };
}
