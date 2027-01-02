import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';

import {
  loadReadingHistory,
  loadReadingHistorySummary,
  type ReadingHistoryEntry,
  type ReadingHistorySummary,
} from '@/services/readingHistory';
import { getErrorMessage } from '@/utils/errors';
import type { HistorySort } from './readingHistory';

const PAGE_SIZE = 50;

export interface HistoryPage {
  revision: number;
  query: { keyword: string; sort: HistorySort };
  entries: ReadingHistoryEntry[];
  summary: ReadingHistorySummary;
  now: number;
}

export function useReadingHistory(keyword: string, sort: HistorySort) {
  const query = useMemo(() => ({ keyword, sort }), [keyword, sort]);
  const [page, setPage] = useState<HistoryPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [moreState, setMoreState] = useState<'idle' | 'loading' | 'failed'>('idle');
  const [revision, setRevision] = useState(0);
  const generation = useRef(0);
  const loaded = useRef<HistoryPage | null>(null);
  const pending = useRef(false);
  const reload = useCallback(() => setRevision((value) => value + 1), []);

  useFocusEffect(
    useCallback(() => {
      const request = ++generation.current;
      pending.current = true;
      setError(null);
      setMoreState('idle');
      // 续读返回或删除后保留已翻过的页数。新搜索和新排序从第一页开始。
      const previous = loaded.current;
      const sameKeyword = previous?.query.keyword === query.keyword;
      const sameQuery = sameKeyword && previous.query.sort === query.sort;
      const limit = sameQuery ? Math.max(PAGE_SIZE, previous.entries.length) : PAGE_SIZE;
      const refresh = async () => {
        try {
          const [entries, summary] = await Promise.all([
            loadReadingHistory(limit, query),
            loadReadingHistorySummary(query.keyword),
          ]);
          if (generation.current !== request) return;
          const next = { revision, query, entries, summary, now: Date.now() };
          loaded.current = next;
          setPage(next);
        } catch (loadError) {
          if (generation.current !== request) return;
          setPage(null);
          setError(getErrorMessage(loadError));
        } finally {
          if (generation.current === request) pending.current = false;
        }
      };

      // 只对连续输入做防抖，切换排序立即查询。
      const timer = !sameKeyword && query.keyword ? setTimeout(refresh, 150) : undefined;
      if (timer === undefined) void refresh();
      const tomorrow = new Date();
      tomorrow.setHours(24, 0, 0, 0);
      const midnight = setTimeout(reload, tomorrow.getTime() - Date.now());
      return () => {
        clearTimeout(timer);
        clearTimeout(midnight);
        generation.current++;
        pending.current = true;
      };
    }, [query, reload, revision]),
  );

  // 切换排序时保持原列表挂载，新数据就绪后一次替换。不同关键词不能沿用旧结果。
  const current = page?.query.keyword === keyword && !error ? page : null;
  const hasMore = !!current && current.entries.length < current.summary.matchedCount;
  const loadMore = useCallback(async () => {
    // 列表尾行的出现事件和手动点击可能在同一帧到达。
    if (!current || current.revision !== revision || current.query.sort !== sort || !hasMore)
      return;
    if (pending.current || loaded.current !== current) return;
    const request = generation.current;
    pending.current = true;
    setMoreState('loading');
    try {
      const rows = await loadReadingHistory(PAGE_SIZE, {
        ...current.query,
        offset: current.entries.length,
      });
      if (generation.current !== request) return;
      const existing = new Set(current.entries.map((item) => item.bookId));
      if (!rows.length || rows.some((item) => existing.has(item.bookId))) {
        // 翻页期间阅读记录变动，重新定位分页边界，避免重复行或反复请求空页。
        reload();
        return;
      }
      const next = { ...current, entries: [...current.entries, ...rows] };
      loaded.current = next;
      setPage(next);
      setMoreState('idle');
    } catch {
      if (generation.current === request) setMoreState('failed');
    } finally {
      if (generation.current === request) pending.current = false;
    }
  }, [current, hasMore, reload, revision, sort]);

  return {
    page: current,
    hasHistory: !!page?.summary.bookCount,
    error,
    hasMore,
    moreState,
    loadMore,
    reload,
  };
}
