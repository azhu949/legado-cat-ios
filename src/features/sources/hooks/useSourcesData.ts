import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import {
  loadSourceSummaries,
  setSourcesEnabled,
  type BookSourceSortDirection,
  type BookSourceSortKey,
  type BookSourceSummary,
  type SourcesData,
} from '@/services/bookSources';
import { loadSourceHealth, type SourceHealthMap } from '@/services/sourceHealth';
import type { AsyncStatus } from '@/types';
import { getErrorMessage } from '@/utils/errors';

export interface UseSourcesDataInput {
  /** 数据库与排序偏好都就绪后再查询，避免首次进入时按两种顺序重复加载。 */
  ready: boolean;
  keyword: string;
  /** undefined 表示全部，null 表示未分组 */
  groupId: string | null | undefined;
  /** 排序方式，默认 weight（手工自定义顺序） */
  sort?: BookSourceSortKey;
  /** 排序方向；未传时由数据库按排序方式采用默认方向 */
  sortDirection?: BookSourceSortDirection;
}

export interface SourcesDataState extends SourcesData<BookSourceSummary> {
  status: AsyncStatus;
  /** 按书源 id 索引的连续失败次数与自动停用标记 */
  health: SourceHealthMap;
  error: string | null;
}

const SEARCH_DELAY_MS = 160;

const initialState: SourcesDataState = {
  status: 'idle',
  sources: [],
  groups: [],
  total: 0,
  enabledCount: 0,
  health: {},
  error: null,
};

/**
 * 按筛选条件加载书源，页面聚焦时自动刷新。
 */
export function useSourcesData({
  ready,
  keyword,
  groupId,
  sort,
  sortDirection,
}: UseSourcesDataInput) {
  const [state, setState] = useState<SourcesDataState>(initialState);
  const requestRef = useRef(0);
  const queryRef = useRef<Omit<UseSourcesDataInput, 'ready'> | null>(null);
  const search = keyword.trim();

  const load = useCallback(async () => {
    const query = queryRef.current;
    if (!query) {
      return;
    }

    const requestId = requestRef.current + 1;
    requestRef.current = requestId;

    setState((previous) => ({ ...previous, status: 'loading', error: null }));

    try {
      const [data, health] = await Promise.all([loadSourceSummaries(query), loadSourceHealth()]);

      if (requestRef.current !== requestId) {
        return;
      }

      setState({ ...data, status: 'success', health, error: null });
    } catch (error) {
      if (requestRef.current !== requestId) {
        return;
      }

      setState((previous) => ({
        ...previous,
        status: 'error',
        sources: [],
        health: {},
        error: getErrorMessage(error),
      }));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!ready) {
        return;
      }

      queryRef.current = { keyword: search, groupId, sort, sortDirection };
      // 合并连续输入。筛选变更时立即让旧请求失效，避免等待期间回填旧结果。
      let timer: ReturnType<typeof setTimeout> | undefined;
      if (search) {
        setState((previous) => ({ ...previous, status: 'loading', error: null }));
        timer = setTimeout(() => void load(), SEARCH_DELAY_MS);
      } else {
        void load();
      }

      return () => {
        clearTimeout(timer);
        queryRef.current = null;
        requestRef.current += 1;
      };
    }, [groupId, load, ready, search, sort, sortDirection]),
  );

  const setEnabled = useCallback(
    async (id: string, enabled: boolean) => {
      const requestId = requestRef.current;
      await setSourcesEnabled([id], enabled);

      // 写入与刷新交错时，重新读取当前筛选，避免过期的行或计数覆盖写入结果。
      if (state.status !== 'success' || requestId !== requestRef.current) {
        await load();
        return;
      }

      setState((previous) => {
        const index = previous.sources.findIndex((source) => source.id === id);
        if (index < 0 || previous.sources[index].enabled === enabled) {
          return previous;
        }

        const sources = previous.sources.slice();
        sources[index] = { ...sources[index], enabled };
        let health = previous.health;
        if (enabled && health[id]) {
          health = { ...health };
          delete health[id];
        }

        return {
          ...previous,
          sources,
          health,
          enabledCount: previous.enabledCount + (enabled ? 1 : -1),
        };
      });
    },
    [load, state.status],
  );

  return { ...state, reload: load, setEnabled };
}
