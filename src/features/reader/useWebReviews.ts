import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import type { ReviewWebHandle } from '@/components/ui/ReviewWebView';

import { parseWebReviews, type WebReviewSnapshot } from './web/reviewPage';
import { parseReviewStructure, reviewStructureScript } from './web/reviewStructure';

type Pending = { id: string; count: number; inlineReplies?: boolean };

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
  const [failedReplies, setFailedReplies] = useState<Pending[]>([]);
  const [structure, setStructure] = useState<string | null>(null);
  const inspection = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (inspection.current) clearTimeout(inspection.current);
    };
  }, []);

  const inspect = () => {
    if (!webRef.current || inspection.current) return;
    inspection.current = setTimeout(() => {
      inspection.current = null;
      Alert.alert('未能读取页面结构', '请等评论网页加载完成后再试。');
    }, 3000);
    webRef.current.injectJavaScript(reviewStructureScript);
  };

  useEffect(() => {
    if (snapshot || !ready) return;
    const timer = setTimeout(() => setFallback(true), 4500);
    return () => clearTimeout(timer);
  }, [snapshot, ready]);

  const failReplies = (request: Pending) => {
    if (request.inlineReplies) {
      setFailedReplies((current) => [...current, request]);
    } else {
      setOriginal(true);
    }
  };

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
        failReplies(pending);
      }
    }, 6000);
    return () => clearTimeout(timer);
  }, [pending]);

  const onMessage = (data: string) => {
    if (inspection.current) {
      const result = parseReviewStructure(data);
      if (result) {
        clearTimeout(inspection.current);
        inspection.current = null;
        setStructure(result);
        return;
      }
    }
    if (pending?.id.startsWith('web:') && data === '"reader-show-replies"') {
      setPending(null);
      failReplies(pending);
      return;
    }
    // 原网页只发送变化的快照，手动翻页或展开回复后也要同步到列表。
    const next = parseWebReviews(data);
    if (!next) return;
    setSnapshot(next);
    // 按原始行号和请求前的回复数判断，迟到的回复也能清掉该行的错误。
    const waitingForReplies = ({ id, count }: Pending) => {
      const row = next.comments.find((item) => item.id === id);
      return row && (row.replies?.length ?? 0) <= count;
    };
    setFailedReplies((current) => (current.length ? current.filter(waitingForReplies) : current));
    if (!pending) return;
    if (pending.id === 'more') {
      if (!waitingForPage(next, pending.count)) setPending(null);
    } else if (!waitingForReplies(pending)) {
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
    setFailedReplies((current) => current.filter((request) => request.id !== id));
    setPending({
      id,
      count: snapshot.comments[index].replies?.length ?? 0,
      inlineReplies: snapshot.inlineReplies,
    });
    webRef.current?.injectJavaScript(`window.__readerReviews?.replies(${index}); true;`);
  };

  return {
    webRef,
    inspect,
    structure,
    closeStructure: () => setStructure(null),
    snapshot,
    original: original || (!snapshot && fallback),
    setOriginal,
    pending: pending?.id,
    failedReplies,
    more,
    replies,
    onMessage,
    onReady: () => setReady(true),
    onFailure: () => setFallback(true),
  };
}
