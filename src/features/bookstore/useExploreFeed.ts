import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { exploreEntryId, type ExploreEntry } from '@/engine/source/legadoExplore';
import type { SourceSearchBook } from '@/engine/source/legadoSearch';
import { loadExploreSources, type ExploreSource } from '@/services/bookSources';
import {
  changeExploreEntries,
  type ExploreChange,
  type ExploreChangeFeedback,
  loadExploreState,
  type ExploreHostAction,
} from '@/services/sourceExplore';
import { useAppStore } from '@/stores/appStore';
import type { AsyncStatus } from '@/types';
import { getErrorMessage } from '@/utils/errors';

import { classifyExploreEntry, exploreEntryLabel } from './exploreFilterBar';
import { useExploreBooks, type ExploreMoreStatus } from './useExploreBooks';

/**
 * 书城发现流的数据加载。
 *
 * 发现流 = 启用了发现能力的书源 + 书源内的分类 + 分类下的书籍。
 * 切换书源会重新读取 exploreUrl 生成的分类，并自动加载第一个分类；
 * 切换分类只重新拉取该分类的书籍。
 */

export interface ExploreFeed {
  sources: ExploreSource[];
  sourceStatus: AsyncStatus;
  /** 只有手动刷新才驱动原生下拉控件，重新聚焦时避免改变列表滚动位置。 */
  refreshing: boolean;
  sourceError: string | null;
  activeSourceId: string | null;
  canSearch: boolean;
  canLogin: boolean;
  selectSource: (id: string | null, reload?: boolean) => void;
  entries: ExploreEntry[];
  categoryStatus: AsyncStatus;
  categoryError: string | null;
  activeEntry: ExploreEntry | null;
  activeEntryUrl: string | null;
  activeEntryTitle: string;
  /** 发现页筛选值（书源会话 InfoMap；筛选写入进行中时叠加乐观值） */
  infoMap: Record<string, string>;
  /** 筛选写入进行中：胶囊已乐观选中，等待写库与脚本执行 */
  filterPending: boolean;
  /** 按钮动作脚本执行中 */
  actionPending: boolean;
  books: SourceSearchBook[];
  booksStatus: AsyncStatus;
  booksError: string | null;
  moreStatus: ExploreMoreStatus;
  loadMore: () => void;
  /** 从写入条件到首批结果返回，持续标记本次改动的筛选行。 */
  updatingFilters: string[];
  selectEntry: (entry: ExploreEntry) => void;
  /** 写入筛选值（含默认值），刷新动态标题并重载当前分类；声明 action 时先保存再执行 */
  applyFilter: (
    entry: ExploreEntry,
    value: string,
    submitButton?: ExploreEntry,
  ) => Promise<ExploreChangeFeedback | undefined>;
  /** 执行按钮/筛选条目的 action 脚本，返回脚本提示信息 */
  runEntryAction: (entry: ExploreEntry) => Promise<ExploreChangeFeedback | undefined>;
  applyChanges: (
    changes: readonly ExploreChange[],
    category?: ExploreEntry,
  ) => Promise<ExploreChangeFeedback | undefined>;
  refresh: (options?: { reloadCategories?: boolean }) => Promise<ExploreSource[] | null>;
  retryCategories: () => void;
  retryBooks: () => void;
}

function selectAvailableCategory(entries: ExploreEntry[], preferredUrl?: string | null) {
  const categories = entries.filter((entry) => classifyExploreEntry(entry) === 'category');
  return categories.find((entry) => exploreEntryId(entry) === preferredUrl) ?? categories[0];
}

/** 合集内容流实际消费的字段签名，内容未变时避免替换 sources 引用触发重载。 */
function sourceListSignature(sources: readonly ExploreSource[]): string {
  return sources.map((source) => `${source.id}:${source.updatedAt}:${source.name}`).join('|');
}

export function useExploreFeed(active: boolean, onSourceAction?: ExploreHostAction): ExploreFeed {
  const bootstrapStatus = useAppStore((state) => state.bootstrapStatus);

  const [sources, setSources] = useState<ExploreSource[]>([]);
  const [sourceStatus, setSourceStatus] = useState<AsyncStatus | 'refreshing'>('idle');
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [activeSourceId, setActiveSourceId] = useState<string | null>(null);
  const [capabilities, setCapabilities] = useState({ canSearch: false, canLogin: false });

  const [entries, setEntries] = useState<ExploreEntry[]>([]);
  const [categoryStatus, setCategoryStatus] = useState<AsyncStatus>('idle');
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const { list, requestId: booksRequestRef, loadBooks, clearBooks, loadMore } = useExploreBooks();
  const activeEntry = list?.entry ?? null;
  const activeEntryUrl = activeEntry ? exploreEntryId(activeEntry) : null;
  const activeEntryTitle = activeEntry ? exploreEntryLabel(activeEntry) : '';
  const [infoMap, setInfoMap] = useState<Record<string, string>>({});
  /** 筛选写入进行中的键值：胶囊据此乐观选中，并显示 pending 态 */
  const [pendingFilter, setPendingFilter] = useState<Record<string, string> | null>(null);
  /** 按钮动作脚本是否正在执行 */
  const [actionPending, setActionPending] = useState(false);

  const [loadingFilters, setLoadingFilters] = useState<string[]>([]);

  /**
   * 对外暴露的筛选值：筛选写入进行中叠加乐观值，
   * 让胶囊立即停在新值上，而不是等写库与脚本执行完才更新。
   */
  const displayInfoMap = useMemo(() => {
    if (!pendingFilter) {
      return infoMap;
    }

    return { ...infoMap, ...pendingFilter };
  }, [infoMap, pendingFilter]);

  // 同步标记刷新，防止同一帧的触底事件抢先发起追加，跳过首页重载。
  const sourceRequestRef = useRef<symbol | null>(null);
  const categoryAbortRef = useRef<AbortController | null>(null);
  /** 写入与动作共享一把锁；切源、重载后不再接收旧脚本结果。 */
  const changeRef = useRef<AbortController | null>(null);
  /** 与 activeSourceId 同步的引用，供异步回调判断当前书源 */
  const activeSourceIdRef = useRef<string | null>(null);
  const sourcesSignatureRef = useRef('');
  const sourceListRef = useRef<ExploreSource[]>([]);
  useEffect(
    () => () => {
      sourceRequestRef.current = null;
      categoryAbortRef.current?.abort();
      changeRef.current?.abort();
    },
    [],
  );

  const loadCategories = useCallback(
    async (sourceId: string, preferredUrl?: string | null) => {
      if (sourceId !== activeSourceIdRef.current) return;
      categoryAbortRef.current?.abort();
      const controller = new AbortController();
      categoryAbortRef.current = controller;

      // 重拉分类时使旧书籍和筛选动作失效。
      clearBooks();
      setLoadingFilters([]);
      changeRef.current?.abort();
      changeRef.current = null;
      setPendingFilter(null);
      setActionPending(false);

      setCategoryStatus('loading');
      setCapabilities({ canSearch: false, canLogin: false });
      setCategoryError(null);
      setEntries([]);

      try {
        const state = await loadExploreState(sourceId, {
          signal: controller.signal,
          onCapabilities: (next) => {
            if (!controller.signal.aborted) setCapabilities(next);
          },
        });
        if (controller.signal.aborted) return;

        setEntries(state.entries);
        setInfoMap(state.infoMap);
        setCategoryStatus('success');
        const selected = selectAvailableCategory(state.entries, preferredUrl);
        if (selected?.url) {
          void loadBooks(sourceId, selected);
        }
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }

        setCategoryStatus('error');
        setCategoryError(getErrorMessage(error));
      }
    },
    [clearBooks, loadBooks],
  );

  const resetFeed = useCallback(() => {
    categoryAbortRef.current?.abort();
    clearBooks();
    setLoadingFilters([]);
    changeRef.current?.abort();
    changeRef.current = null;
    setPendingFilter(null);
    setActionPending(false);
    setEntries([]);
    setCategoryStatus('idle');
    setCapabilities({ canSearch: false, canLogin: false });
    setCategoryError(null);
    setInfoMap({});
  }, [clearBooks]);

  const selectSource = useCallback(
    (id: string | null, reload = false) => {
      if (activeSourceIdRef.current === id) {
        if (id && reload) void loadCategories(id, activeEntryUrl);
        return;
      }

      activeSourceIdRef.current = id;
      resetFeed();
      setActiveSourceId(id);

      if (id) {
        void loadCategories(id);
      }
    },
    [activeEntryUrl, loadCategories, resetFeed],
  );

  const loadSourceList = useCallback(
    async (force = false): Promise<ExploreSource[] | null> => {
      const request = Symbol();
      sourceRequestRef.current = request;
      setSourceStatus(force ? 'refreshing' : 'loading');
      setSourceError(null);

      try {
        const list = await loadExploreSources();
        if (sourceRequestRef.current !== request) return null;
        const previousId = activeSourceIdRef.current;
        const previous = sourceListRef.current.find((source) => source.id === previousId);
        const next = list.find((source) => source.id === previousId) ?? list[0];
        const nextId = next?.id ?? null;
        const signature = sourceListSignature(list);

        if (force || signature !== sourcesSignatureRef.current) {
          sourceListRef.current = list;
          sourcesSignatureRef.current = signature;
          setSources(list);
        }
        setSourceStatus('success');

        if (nextId !== previousId || (!force && previous?.updatedAt !== next?.updatedAt)) {
          // 切源时同时取消旧源的筛选与按钮动作。
          resetFeed();
          activeSourceIdRef.current = nextId;
          setActiveSourceId(nextId);

          if (nextId) {
            void loadCategories(nextId);
          }
        }

        return list;
      } catch (error) {
        if (sourceRequestRef.current !== request) return null;
        sourcesSignatureRef.current = '';
        sourceListRef.current = [];
        setSources([]);
        setSourceStatus('error');
        setSourceError(getErrorMessage(error));
        return null;
      } finally {
        if (sourceRequestRef.current === request) sourceRequestRef.current = null;
      }
    },
    [loadCategories, resetFeed],
  );

  // 进入发现页时才读取书源；切回书城或重新聚焦时刷新一次书源状态
  useFocusEffect(
    useCallback(() => {
      if (!active || bootstrapStatus !== 'ready') {
        return;
      }

      void loadSourceList();
    }, [active, bootstrapStatus, loadSourceList]),
  );

  const selectEntry = useCallback(
    (entry: ExploreEntry) => {
      if (!activeSourceId || activeSourceIdRef.current !== activeSourceId || changeRef.current) {
        return;
      }

      setLoadingFilters([]);
      void loadBooks(activeSourceId, entry);
    },
    [activeSourceId, loadBooks],
  );

  /** 筛选与按钮都按当前来源处理；动作重建分类后优先留在原分类。 */
  const applyChanges = useCallback(
    async (changes: readonly ExploreChange[], category?: ExploreEntry) => {
      if (!activeSourceId || activeSourceIdRef.current !== activeSourceId || changeRef.current) {
        return;
      }
      if (!changes.length) {
        if (category) selectEntry(category);
        return;
      }
      const controller = new AbortController();
      changeRef.current = controller;
      const values: Record<string, string> = Object.create(null);
      for (const { entry, value } of changes) {
        if (value !== undefined) values[entry.title] = value;
      }
      if (Object.keys(values).length) setPendingFilter(values);
      else setActionPending(true);

      try {
        const next = await changeExploreEntries(activeSourceId, entries, changes, {
          signal: controller.signal,
          onSourceAction,
        });
        if (controller.signal.aborted) return;

        setEntries(next.entries);
        setInfoMap(next.infoMap);
        const selected = selectAvailableCategory(
          next.entries,
          category ? exploreEntryId(category) : activeEntryUrl,
        );
        setLoadingFilters(Object.keys(values));
        if (selected?.url) {
          void loadBooks(activeSourceId, selected);
        } else {
          clearBooks();
        }
        return { output: next.output, failed: next.failed };
      } catch (error) {
        if (controller.signal.aborted) return;
        throw error;
      } finally {
        if (changeRef.current === controller) {
          changeRef.current = null;
          setPendingFilter(null);
          setActionPending(false);
        }
      }
    },
    [activeEntryUrl, activeSourceId, clearBooks, entries, loadBooks, onSourceAction, selectEntry],
  );

  const refresh = useCallback(
    async (options?: { reloadCategories?: boolean }): Promise<ExploreSource[] | null> => {
      const reloadCategories = options?.reloadCategories !== false;
      const before = activeSourceIdRef.current;
      const booksRequest = booksRequestRef.current;
      const list = await loadSourceList(true);

      if (!list) {
        return null;
      }

      // 刷新保留当前分类，读取书源期间的新选择优先。
      if (
        reloadCategories &&
        !changeRef.current &&
        before &&
        activeSourceIdRef.current === before &&
        booksRequestRef.current === booksRequest
      ) {
        void loadCategories(before, activeEntryUrl);
      }

      return list;
    },
    [activeEntryUrl, booksRequestRef, loadCategories, loadSourceList],
  );

  const retryCategories = useCallback(() => {
    if (activeSourceId) {
      void loadCategories(activeSourceId);
    }
  }, [activeSourceId, loadCategories]);

  const retryBooks = useCallback(() => {
    if (list?.requestId === booksRequestRef.current) selectEntry(list.entry);
  }, [booksRequestRef, list, selectEntry]);

  return {
    sources,
    sourceStatus: sourceStatus === 'refreshing' ? 'loading' : sourceStatus,
    refreshing: sourceStatus === 'refreshing',
    sourceError,
    activeSourceId,
    ...capabilities,
    selectSource,
    entries,
    categoryStatus,
    categoryError,
    activeEntry,
    activeEntryUrl,
    activeEntryTitle,
    infoMap: displayInfoMap,
    filterPending: pendingFilter !== null,
    actionPending,
    books: list?.books ?? [],
    booksStatus: list?.status ?? 'idle',
    booksError: list?.error ?? null,
    moreStatus: list?.moreStatus ?? 'idle',
    loadMore: () => {
      if (active && !changeRef.current && !sourceRequestRef.current && sourceStatus === 'success') {
        loadMore();
      }
    },
    updatingFilters: pendingFilter
      ? Object.keys(pendingFilter)
      : list?.status === 'loading'
        ? loadingFilters
        : [],
    selectEntry,
    applyChanges,
    applyFilter: (entry, value, button) =>
      applyChanges(button ? [{ entry, value }, { entry: button }] : [{ entry, value }]),
    runEntryAction: (entry) => applyChanges([{ entry }]),
    refresh,
    retryCategories,
    retryBooks,
  };
}
