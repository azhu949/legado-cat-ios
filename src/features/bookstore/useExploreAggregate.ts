import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { ExploreSource } from '@/services/bookSources';
import { classifyExploreEntry, type ExploreEntry } from '@/engine/source/legadoExplore';
import {
  buildAggregateCategories,
  collectRankingEntries,
  loadAggregateSources,
  loadAggregatedBooks,
  MAX_AGGREGATE_ENTRIES,
  type ExploreAggregateCategory,
  type ExploreAggregatedBook,
  type ExploreAggregateSource,
  type ExploreBookSnapshot,
} from '@/services/exploreAggregate';
import {
  changeExploreEntries,
  type ExploreChange,
  type ExploreChangeFeedback,
  type ExploreHostAction,
} from '@/services/sourceExplore';
import type { AsyncStatus } from '@/types';
import { getErrorMessage } from '@/utils/errors';

export type ExploreAggregateSelection = { kind: 'ranking' } | { kind: 'category'; key: string };

export interface ExploreAggregateFeed {
  categories: ExploreAggregateCategory[];
  hasRanking: boolean;
  categoryStatus: AsyncStatus;
  categoryError: string | null;
  selection: ExploreAggregateSelection | null;
  selectRanking: () => void;
  selectCategory: (category: ExploreAggregateCategory) => void;
  books: ExploreAggregatedBook[];
  booksStatus: AsyncStatus;
  booksError: string | null;
  controlSources: ExploreAggregateSource[];
  pending: boolean;
  changeEntry: (
    source: ExploreAggregateSource,
    entry: ExploreEntry,
    value?: string,
  ) => Promise<ExploreChangeFeedback | undefined>;
  applyChanges: (
    edits: ReadonlyMap<string, readonly ExploreChange[]>,
  ) => Promise<ExploreChangeFeedback | undefined>;
  /** 单源视图修改过会话后，下次进入聚合时重新读取。 */
  invalidate: () => void;
  reload: (nextSources?: readonly ExploreSource[]) => void;
  retryCategories: () => void;
  retryBooks: () => void;
}

function sourceSignatureOf(sources: readonly ExploreSource[]): string {
  return sources.map((source) => `${source.id}:${source.updatedAt}:${source.name}`).join('|');
}

function selectEntries(
  selection: ExploreAggregateSelection | null,
  categories: ExploreAggregateCategory[],
) {
  if (!selection) return [];
  const entries =
    selection.kind === 'ranking'
      ? collectRankingEntries(categories)
      : (categories.find((category) => category.key === selection.key)?.entries ?? []);
  return entries.slice(0, MAX_AGGREGATE_ENTRIES);
}

/** 同名分组使用原始标题；动态标题变化时保留选中项，分类消失才回退到榜单或首项。 */
function availableSelection(
  categories: ExploreAggregateCategory[],
  previous: ExploreAggregateSelection | null,
): ExploreAggregateSelection | null {
  if (previous && selectEntries(previous, categories).length) return previous;
  if (categories.some((item) => item.ranking)) return { kind: 'ranking' };
  return categories[0] ? { kind: 'category', key: categories[0].key } : null;
}

/** 书城发现页的多源聚合：分类按同名合并，筛选和动作始终绑定原始书源。 */
export function useExploreAggregate(
  active: boolean,
  sources: ExploreSource[],
  sourceStatus: AsyncStatus,
  onSourceAction?: ExploreHostAction,
): ExploreAggregateFeed {
  const [states, setStates] = useState<ExploreAggregateSource[]>([]);
  const categories = useMemo(() => buildAggregateCategories(states), [states]);
  const [categoryStatus, setCategoryStatus] = useState<AsyncStatus>('idle');
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [selection, setSelection] = useState<ExploreAggregateSelection | null>(null);
  const [books, setBooks] = useState<ExploreAggregatedBook[]>([]);
  const [booksStatus, setBooksStatus] = useState<AsyncStatus>('idle');
  const [booksError, setBooksError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const selectionRef = useRef<ExploreAggregateSelection | null>(null);
  const loadedSignatureRef = useRef<string | null>(null);
  const categoryAbortRef = useRef<AbortController | null>(null);
  const booksAbortRef = useRef<AbortController | null>(null);
  const changeRef = useRef<AbortController | null>(null);
  const snapshotRef = useRef<ExploreBookSnapshot>(new Map());

  const controlSources = useMemo(() => {
    const participating = new Set(
      selectEntries(selection, categories).map(({ ref }) => ref.sourceId),
    );
    return states.filter(({ sourceId, entries }) => {
      // 没有分类地址的独立按钮也要保留，例如执行动作后才生成分类的书源。
      if (
        !participating.has(sourceId) &&
        entries.some((entry) => classifyExploreEntry(entry) === 'category')
      )
        return false;
      return entries.some((entry) => {
        const kind = classifyExploreEntry(entry);
        return kind === 'filter' || (kind === 'button' && entry.action);
      });
    });
  }, [categories, selection, states]);

  const loadBooksFor = useCallback(
    async (
      next: ExploreAggregateSelection | null,
      list: ExploreAggregateCategory[],
      changedSourceIds?: readonly string[],
    ) => {
      const entries = selectEntries(next, list);
      booksAbortRef.current?.abort();
      booksAbortRef.current = null;
      const snapshot: ExploreBookSnapshot = changedSourceIds
        ? new Map(snapshotRef.current)
        : new Map();
      for (const id of changedSourceIds ?? []) snapshot.delete(id);
      setBooksError(null);
      setBooks([]);
      if (!entries.length) {
        snapshotRef.current = new Map();
        setBooksStatus('success');
        return;
      }

      const controller = new AbortController();
      booksAbortRef.current = controller;
      setBooksStatus('loading');
      try {
        const merged = await loadAggregatedBooks(entries, { signal: controller.signal, snapshot });
        if (controller.signal.aborted) return;
        snapshotRef.current = snapshot;
        setBooks(merged);
        setBooksStatus('success');
      } catch (error) {
        if (controller.signal.aborted) return;
        snapshotRef.current = new Map();
        setBooksStatus('error');
        setBooksError(getErrorMessage(error));
      } finally {
        if (booksAbortRef.current === controller) booksAbortRef.current = null;
      }
    },
    [],
  );

  const loadCategories = useCallback(
    async (list: readonly ExploreSource[]) => {
      categoryAbortRef.current?.abort();
      booksAbortRef.current?.abort();
      changeRef.current?.abort();
      changeRef.current = null;
      setPending(false);
      snapshotRef.current = new Map();
      const controller = new AbortController();
      categoryAbortRef.current = controller;
      setCategoryStatus('loading');
      setCategoryError(null);
      setStates([]);
      setSelection(null);
      setBooks([]);
      setBooksStatus('idle');
      setBooksError(null);
      try {
        const next = await loadAggregateSources(list, { signal: controller.signal });
        if (controller.signal.aborted) return;
        const groups = buildAggregateCategories(next);
        const selected = availableSelection(groups, selectionRef.current);
        setStates(next);
        setCategoryStatus('success');
        selectionRef.current = selected;
        setSelection(selected);
        void loadBooksFor(selected, groups);
      } catch (error) {
        if (controller.signal.aborted) return;
        setCategoryStatus('error');
        setCategoryError(getErrorMessage(error));
      } finally {
        if (categoryAbortRef.current === controller) categoryAbortRef.current = null;
      }
    },
    [loadBooksFor],
  );

  // 离开聚合入口时仅使未完成的快照失效，避免在单源视图调度请求。
  useEffect(() => {
    if (!active) return;
    return () => {
      if (categoryAbortRef.current || booksAbortRef.current || changeRef.current) {
        loadedSignatureRef.current = null;
      }
      categoryAbortRef.current?.abort();
      booksAbortRef.current?.abort();
      changeRef.current?.abort();
    };
  }, [active]);

  const reload = useCallback(
    (list: readonly ExploreSource[] = sources) => {
      loadedSignatureRef.current = sourceSignatureOf(list);
      void loadCategories(list);
    },
    [loadCategories, sources],
  );

  useEffect(() => {
    if (!active || sourceStatus !== 'success') return;
    const signature = sourceSignatureOf(sources);
    if (loadedSignatureRef.current === signature) return;
    const timer = setTimeout(() => {
      if (loadedSignatureRef.current !== signature) reload(sources);
    }, 0);
    return () => clearTimeout(timer);
  }, [active, reload, sourceStatus, sources]);

  const selectSelection = (next: ExploreAggregateSelection) => {
    if (
      changeRef.current ||
      (selection?.kind === next.kind &&
        (selection.kind === 'ranking' || (next.kind === 'category' && selection.key === next.key)))
    )
      return;
    selectionRef.current = next;
    setSelection(next);
    void loadBooksFor(next, categories);
  };

  // 同一次确认可能修改多个来源。依次执行，避免两个来源同时请求登录或验证码。
  const applyChanges = async (edits: ReadonlyMap<string, readonly ExploreChange[]>) => {
    if (!active || changeRef.current || !edits.size) return;
    const controller = new AbortController();
    changeRef.current = controller;
    setPending(true);
    try {
      const next = [...states];
      const messages: string[] = [];
      let failed = false;
      const changed: string[] = [];
      for (const [index, source] of states.entries()) {
        const changes = edits.get(source.sourceId);
        if (!changes?.length) continue;
        try {
          const {
            entries,
            infoMap,
            output,
            failed: sourceFailed,
          } = await changeExploreEntries(source.sourceId, source.entries, changes, {
            signal: controller.signal,
            onSourceAction,
          });
          next[index] = { ...source, entries, infoMap };
          changed.push(source.sourceId);
          if (sourceFailed) failed = true;
          else if (output) messages.push(source.sourceName + ' · ' + output);
        } catch {
          failed = true;
        }
        if (controller.signal.aborted) return;
      }
      if (changed.length) {
        const groups = buildAggregateCategories(next);
        const selected = availableSelection(groups, selectionRef.current);
        const reuse = selected === selectionRef.current;
        setStates(next);
        selectionRef.current = selected;
        setSelection(selected);
        await loadBooksFor(selected, groups, reuse ? changed : undefined);
      }
      return { output: messages.join('\n'), failed };
    } finally {
      if (changeRef.current === controller) {
        changeRef.current = null;
        setPending(false);
      }
    }
  };

  return {
    categories,
    hasRanking: categories.some((category) => category.ranking),
    categoryStatus,
    categoryError,
    selection,
    selectRanking: () => selectSelection({ kind: 'ranking' }),
    selectCategory: (category) => selectSelection({ kind: 'category', key: category.key }),
    books,
    booksStatus,
    booksError,
    controlSources,
    pending,
    applyChanges,
    changeEntry: (source, entry, value) =>
      states.includes(source)
        ? applyChanges(new Map([[source.sourceId, [{ entry, value }]]]))
        : Promise.resolve(undefined),
    invalidate: () => {
      loadedSignatureRef.current = null;
    },
    reload,
    retryCategories: () => reload(),
    retryBooks: () => {
      if (selection) void loadBooksFor(selection, categories);
    },
  };
}
