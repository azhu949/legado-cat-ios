import { useCallback, useEffect, useRef, useState } from 'react';

import type { ExploreEntry } from '@/engine/source/legadoExplore';
import { hasRuleBookUrl, type SourceSearchBook } from '@/engine/source/legadoSearch';
import { loadExploreBooks } from '@/services/sourceExplore';
import { getErrorMessage } from '@/utils/errors';

export type ExploreMoreStatus = 'idle' | 'ready' | 'loading' | 'error' | 'end';

interface BookList {
  requestId: number;
  sourceId: string;
  entry: ExploreEntry;
  books: SourceSearchBook[];
  page: number;
  status: 'loading' | 'success' | 'error';
  error: string | null;
  moreStatus: ExploreMoreStatus;
}

/** 规则缺失详情地址时，多个结果的回退地址可能完全相同。 */
function bookKey(book: SourceSearchBook) {
  return hasRuleBookUrl(book) ? book.bookUrl : JSON.stringify([book.name, book.author]);
}

/** 两个发现入口共用。翻页保留已有内容，只有重新选择、刷新才替换整份书单。 */
export function useExploreBooks() {
  const [list, setList] = useState<BookList | null>(null);
  const requestId = useRef(0);
  const request = useRef<AbortController | null>(null);

  const clearBooks = useCallback(() => {
    requestId.current++;
    request.current?.abort();
    setList(null);
  }, []);

  useEffect(() => () => request.current?.abort(), []);

  const loadBooks = useCallback(
    async (sourceId: string, entry: ExploreEntry, previous?: BookList) => {
      // 列表测量和滚动可能在同一帧多次触底。过期回调不能中断新的首屏或追加请求。
      if (!entry.url || (previous && previous.requestId !== requestId.current)) return;
      const id = ++requestId.current;
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      const page = (previous?.page ?? 0) + 1;
      const pending: BookList = {
        requestId: id,
        sourceId,
        entry,
        page: page - 1,
        books: previous?.books ?? [],
        status: previous ? 'success' : 'loading',
        error: null,
        moreStatus: previous ? 'loading' : 'idle',
      };
      setList(pending);
      try {
        const result = await loadExploreBooks(sourceId, entry, controller.signal, page);
        if (controller.signal.aborted) return;

        const seen = new Set(pending.books.map(bookKey));
        const added = result.books.filter((book) => {
          const key = bookKey(book);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        // 部分书源忽略 page，重复返回第一页。没有新书时停止自动请求。
        const moreStatus = result.canPaginate && added.length ? 'ready' : previous ? 'end' : 'idle';
        setList({
          ...pending,
          page,
          status: 'success',
          books: previous ? previous.books.concat(added) : added,
          moreStatus,
        });
      } catch (error) {
        if (controller.signal.aborted) return;
        setList({
          ...pending,
          status: previous ? 'success' : 'error',
          error: getErrorMessage(error),
          moreStatus: previous ? 'error' : 'idle',
        });
      }
    },
    [],
  );

  const loadMore = () => {
    if (list?.moreStatus === 'ready' || list?.moreStatus === 'error') {
      void loadBooks(list.sourceId, list.entry, list);
    }
  };

  return { list, requestId, clearBooks, loadBooks, loadMore };
}
