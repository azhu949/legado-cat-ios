import { Host, Picker, Text } from '@expo/ui/swift-ui';
import { font, frame, labelsHidden, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { SegmentedControl, type SegmentOption } from '@/components/ui/SegmentedControl';
import { Spinner } from '@/components/ui/Spinner';
import { TextButton } from '@/components/ui/TextButton';
import { hasRuleBookUrl, searchBookKey, type SourceSearchBook } from '@/engine/source/legadoSearch';
import {
  BOOK_KIND_LABELS,
  BOOK_KIND_OPTIONS,
  sourceBookKind,
  type BookKindFilter,
} from '@/features/book/bookKind';
import { BookshelfGlass } from '@/features/bookshelf/components/BookshelfGlass';
import {
  BookstoreModeSwitch,
  type BookstoreMode,
} from '@/features/bookstore/components/BookstoreModeSwitch';
import { BookstoreSearchField } from '@/features/bookstore/components/BookstoreSearchField';
import { SearchHistoryRow } from '@/features/bookstore/components/SearchHistoryRow';
import {
  BookstoreSearchResults,
  type BookstoreSearchItem,
} from '@/features/bookstore/components/BookstoreSearchResults';
import { ExplorePane } from '@/features/bookstore/ExplorePane';
import { SourceEmptyState } from '@/features/source/components/SourceEmptyState';
import { previewBookParams } from '@/features/source/previewBook';
import { useStartupTabReady } from '@/hooks/useStartupSplash';
import { getNetworkSettings } from '@/services/networkSettings';
import {
  loadSearchCache,
  mergeCachedSearchGroups,
  saveSearchResults,
} from '@/services/searchCache';
import {
  loadSearchHistory,
  loadSearchKind,
  saveSearchHistory,
  saveSearchKind,
} from '@/services/searchHistory';
import {
  searchAcrossSources,
  searchSourcePage,
  type MultiSourceSearchResult,
  type SourceSearchGroup,
} from '@/services/sourceSearch';
import { useAppStore } from '@/stores/appStore';
import { useAppTheme } from '@/theme';
import { getErrorMessage } from '@/utils/errors';
import { normalizeSearchText, scoreBookMatch } from '@/utils/searchRanking';

type MatchMode = 'exact' | 'contains' | 'all';

const DEFAULT_MATCH_MODE: MatchMode = 'exact';
const MATCH_OPTIONS: readonly SegmentOption<MatchMode>[] = [
  { value: 'exact', label: '完全匹配' },
  { value: 'contains', label: '包含关键词' },
  { value: 'all', label: '全部结果' },
];

interface BookstoreGroup extends SourceSearchGroup {
  books: (SourceSearchBook & { batch?: number })[];
  page?: number;
  lastAttempt?: number;
  pageFailed?: boolean;
}

interface BookstoreResult extends MultiSourceSearchResult {
  groups: BookstoreGroup[];
}

function buildSearchResult(groups: BookstoreGroup[], canceled = false): BookstoreResult {
  return {
    groups,
    totalBooks: groups.reduce((total, group) => total + group.books.length, 0),
    searchedSources: groups.length,
    failedSources: groups.filter((group) => group.error !== null).length,
    canceled,
  };
}

/** 同一书源按详情地址（缺失时按书名 + 作者）去重。失败不推进页码，空页和重复页停翻。 */
function appendSearchPage(
  group: BookstoreGroup,
  page: SourceSearchGroup | null,
  batch: number,
): BookstoreGroup {
  if (!page || (page.error && !page.variants)) {
    return { ...group, lastAttempt: batch, pageFailed: true };
  }

  // 某分类首屏失败后可能保留了旧缓存。重试成功时替换该分类，避免旧行混入新页。
  const refreshed = page.variants?.filter(
    (item) =>
      !item.failed &&
      item.page === 1 &&
      group.variants?.some((prev) => prev.kind === item.kind && prev.failed),
  );
  const books = group.books.filter(
    (book) => !refreshed?.some((item) => item.kind === sourceBookKind(book.type)),
  );
  const keys = new Set(books.map(searchBookKey));
  const added = new Set<string>();
  for (const book of page.books) {
    const key = searchBookKey(book);
    if (keys.has(key)) continue;
    keys.add(key);
    added.add(sourceBookKind(book.type));
    books.push({ ...book, batch });
  }

  const variants = page.variants?.map((item) => ({
    ...item,
    ended: item.ended || (!item.failed && !added.has(item.kind)),
  }));
  return {
    ...group,
    books,
    variants,
    error: page.error,
    canPaginate: variants ? variants.some((item) => !item.ended) : added.size > 0,
    page: (group.page ?? 1) + 1,
    lastAttempt: batch,
    pageFailed: !!page.error,
    elapsedMs: group.elapsedMs + page.elapsedMs,
  };
}

function matchesKeyword(book: SourceSearchBook, keyword: string, mode: MatchMode): boolean {
  if (mode === 'all') {
    return true;
  }
  if (!keyword) {
    return false;
  }

  const name = normalizeSearchText(book.name);
  const author = normalizeSearchText(book.author);
  return mode === 'exact'
    ? name === keyword || author === keyword
    : name.includes(keyword) || author.includes(keyword);
}

export default function BookstoreScreen() {
  const theme = useAppTheme();
  const router = useRouter();

  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<BookstoreMode>('search');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const searching = progress !== null;
  const [result, setResult] = useState<BookstoreResult | null>(null);
  /** 本轮搜索命中过缓存，停止时可能仍有尚未刷新的书源。 */
  const [resultFromCache, setResultFromCache] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** 本次结果对应的关键词，输入框后续编辑不影响已出结果的排序。 */
  const [searchedKeyword, setSearchedKeyword] = useState('');
  const [matchMode, setMatchMode] = useState<MatchMode>(DEFAULT_MATCH_MODE);
  const [preferredKind, setPreferredKind] = useState<BookKindFilter | null>(null);
  /** 空结果页的「查看全部结果」只对本次搜索生效。 */
  const [showAllKinds, setShowAllKinds] = useState(false);
  const kindFilter = showAllKinds ? 'all' : (preferredKind ?? 'all');
  const [loadingMore, setLoadingMore] = useState(false);
  /** 开始、停止或退出搜索时递增，忽略上一轮的进度、结果与分页响应。 */
  const searchTokenRef = useRef(0);
  const searchControllerRef = useRef<AbortController | null>(null);

  const databaseReady = useAppStore((state) => state.bootstrapStatus === 'ready');
  const [historyLoaded, setHistoryLoaded] = useState(false);
  useStartupTabReady(historyLoaded);
  const searchHistory = useAppStore((state) => state.searchHistory);
  const setSearchHistory = useAppStore((state) => state.setSearchHistory);
  const addSearchHistory = useAppStore((state) => state.addSearchHistory);
  const removeSearchHistory = useAppStore((state) => state.removeSearchHistory);
  const clearSearchHistory = useAppStore((state) => state.clearSearchHistory);

  const invalidateSearch = useCallback(() => {
    searchTokenRef.current += 1;
    searchControllerRef.current?.abort();
    searchControllerRef.current = null;
  }, []);

  useEffect(() => {
    if (!databaseReady) return;
    let active = true;

    void Promise.all([loadSearchHistory(), loadSearchKind()]).then(([history, kind]) => {
      if (!active) return;
      if (history.length > 0) setSearchHistory(history);
      // 加载期间用户已经操作过时，以新选择为准。
      setPreferredKind((current) => current ?? kind);
      setHistoryLoaded(true);
    });

    return () => {
      active = false;
      invalidateSearch();
    };
  }, [databaseReady, invalidateSearch, setSearchHistory]);

  const runSearch = useCallback(
    async (value: string) => {
      const keyword = value.trim();

      if (!keyword) {
        return;
      }

      addSearchHistory(keyword);
      void saveSearchHistory(useAppStore.getState().searchHistory);
      setQuery(keyword);
      setSearchedKeyword(keyword);
      setMatchMode(DEFAULT_MATCH_MODE);
      setShowAllKinds(false);
      invalidateSearch();
      const token = searchTokenRef.current;
      const controller = new AbortController();
      searchControllerRef.current = controller;
      setLoadingMore(false);
      setResult(null);
      setResultFromCache(false);
      setError(null);
      setProgress({ done: 0, total: 0 });

      try {
        const cachedGroups = await loadSearchCache(keyword);

        if (token !== searchTokenRef.current) {
          return;
        }

        let activeSourceIds: readonly string[] | null = null;

        const data = await searchAcrossSources(
          keyword,
          (done, total) => {
            if (token === searchTokenRef.current) {
              setProgress({ done, total });
            }
          },
          {
            includeBookVariants: true,
            signal: controller.signal,
            shouldCancel: () => token !== searchTokenRef.current,
            onSourcesResolved: (sourceIds) => {
              if (token !== searchTokenRef.current) {
                return;
              }

              activeSourceIds = sourceIds;
              setProgress({ done: 0, total: sourceIds.length });

              if (cachedGroups.length === 0) {
                return;
              }

              const allowedIds = new Set(sourceIds);
              const visibleCached = cachedGroups.filter((group) => allowedIds.has(group.sourceId));

              if (visibleCached.length > 0) {
                setResult(buildSearchResult(visibleCached));
                setResultFromCache(true);
              }
            },
            onUpdate: (partial) => {
              if (token !== searchTokenRef.current) {
                return;
              }

              setResult(
                buildSearchResult(
                  mergeCachedSearchGroups(
                    cachedGroups,
                    partial.groups,
                    activeSourceIds ?? undefined,
                  ),
                ),
              );
            },
          },
        );

        if (token !== searchTokenRef.current) {
          return;
        }

        setResult(
          buildSearchResult(
            mergeCachedSearchGroups(cachedGroups, data.groups, activeSourceIds ?? undefined),
            data.canceled,
          ),
        );
        if (data.canceled) {
          return;
        }

        setResultFromCache(false);
        void saveSearchResults(keyword, data.groups, {
          activeSourceIds: activeSourceIds ?? undefined,
        });
      } catch (searchError) {
        if (token === searchTokenRef.current) {
          setError(getErrorMessage(searchError));
        }
      } finally {
        if (token === searchTokenRef.current) {
          searchControllerRef.current = null;
          setProgress(null);
        }
      }
    },
    [addSearchHistory, invalidateSearch],
  );

  const handleClearHistory = useCallback(() => {
    clearSearchHistory();
    void saveSearchHistory([]);
  }, [clearSearchHistory]);

  const handleRemoveHistory = useCallback(
    (keyword: string) => {
      removeSearchHistory(keyword);
      void saveSearchHistory(useAppStore.getState().searchHistory);
    },
    [removeSearchHistory],
  );

  const handleSubmit = (value: string) => {
    if (searching) {
      return;
    }

    void runSearch(value);
  };

  /** 停止后保留当前结果（含缓存）和匹配方式，滚动不再发起请求。 */
  const handleStopSearch = useCallback(() => {
    if (!searchControllerRef.current) {
      return;
    }

    invalidateSearch();
    setProgress(null);
    setResult((current) => buildSearchResult(current?.groups ?? [], true));
  }, [invalidateSearch]);

  /** 点「取消」：让进行中的搜索失效，清空关键词与结果，回到搜索历史。 */
  const handleCancelSearch = useCallback(() => {
    invalidateSearch();
    Keyboard.dismiss();
    setQuery('');
    setSearchedKeyword('');
    setProgress(null);
    setResult(null);
    setResultFromCache(false);
    setError(null);
    setMatchMode(DEFAULT_MATCH_MODE);
    setShowAllKinds(false);
    setLoadingMore(false);
  }, [invalidateSearch]);

  const canCancelSearch = searching || result !== null || error !== null || query.trim().length > 0;

  // 不跨书源合并，同一本书在不同来源可以有不同的最新章节和详情地址。
  const { matches, nextSources } = useMemo(() => {
    const keyword = normalizeSearchText(searchedKeyword);
    const items: (BookstoreSearchItem & { score: number; batch: number })[] = [];
    const sources: BookstoreGroup[] = [];

    for (const group of result?.groups ?? []) {
      const start = items.length;
      group.books.forEach((book, index) => {
        if (kindFilter !== 'all' && sourceBookKind(book.type) !== kindFilter) return;
        if (matchesKeyword(book, keyword, matchMode)) {
          items.push({
            key: `${group.sourceId}:${index}`,
            sourceId: group.sourceId,
            sourceName: group.sourceName,
            book,
            batch: book.batch ?? 0,
            score: scoreBookMatch(book, searchedKeyword),
          });
        }
      });
      const retry = group.variants?.some(
        (item) => item.failed && (kindFilter === 'all' || item.kind === kindFilter),
      );
      if (
        (items.length > start || retry) &&
        group.canPaginate &&
        (!group.error || group.variants)
      ) {
        sources.push(group);
      }
    }

    // 仅在同一批内按相关度排序，翻页时不移动已经显示的书。
    items.sort((left, right) => left.batch - right.batch || right.score - left.score);
    // 多个书源轮流翻页，慢源或失败的书源不会一直占用下一批名额。
    sources.sort((left, right) => (left.lastAttempt ?? 0) - (right.lastAttempt ?? 0));
    return { matches: items, nextSources: sources };
  }, [kindFilter, matchMode, result, searchedKeyword]);

  const hasBooks = result !== null && result.totalBooks > 0;

  const summary: string[] = [];
  if (progress) {
    summary.push(
      progress.total > 0
        ? `${resultFromCache ? '刷新中' : '已搜索'} ${progress.done}/${progress.total} 个书源`
        : '正在准备搜索',
    );
  } else if (result) {
    summary.push(result.canceled ? '搜索已停止' : `已搜索 ${result.searchedSources} 个书源`);
  }
  if (hasBooks) {
    if (resultFromCache) {
      summary.push('含缓存');
    }
    summary.push(
      matchMode !== 'all' || kindFilter !== 'all'
        ? `匹配 ${matches.length}/${result.totalBooks} 条`
        : `${result.totalBooks} 条结果`,
    );
    if (result.failedSources > 0) {
      summary.push(`${result.failedSources} 个书源失败`);
    }
  }

  const openPreview = useCallback(
    ({ book, sourceId }: BookstoreSearchItem) => {
      if (!hasRuleBookUrl(book)) {
        return;
      }

      router.push({
        pathname: '/source/preview',
        params: previewBookParams(sourceId, book),
      });
    },
    [router],
  );

  const canLoadMore =
    mode === 'search' && !searching && !result?.canceled && nextSources.length > 0;

  const retryEmpty = canLoadMore && matches.length === 0;
  const loadNextBatch = useCallback(async () => {
    // 原生列表可能在同一帧多次报告触底，用同步锁挡住重复请求。
    if (!canLoadMore || !result || loadingMore || searchControllerRef.current) return;

    const controller = new AbortController();
    searchControllerRef.current = controller;
    setLoadingMore(true);

    try {
      // 一次上滑只请求一小批书源，每个书源只翻一页。
      const limit = Math.min(4, getNetworkSettings().searchConcurrency);
      let batch = result.groups.reduce((max, group) => Math.max(max, group.lastAttempt ?? 0), 0);
      await Promise.all(
        nextSources.slice(0, limit).map(async (group) => {
          const first = group.variants?.find((item) => !item.ended);
          const page = await searchSourcePage(
            group.sourceId,
            searchedKeyword,
            first ? first.page + (first.failed ? 0 : 1) : (group.page ?? 1) + 1,
            controller.signal,
            group.variants,
          ).catch(() => null);
          if (controller.signal.aborted) return;

          // 各书源独立追加，先返回的书不必等慢源，也不会被后返回的结果挤到下面。
          batch += 1;
          const updated = appendSearchPage(group, page, batch);
          setResult((current) => {
            if (!current || controller.signal.aborted) return current;
            return buildSearchResult(
              current.groups.map((item) => (item.sourceId === group.sourceId ? updated : item)),
            );
          });
        }),
      );
    } finally {
      if (searchControllerRef.current === controller) {
        searchControllerRef.current = null;
        setLoadingMore(false);
      }
    }
  }, [canLoadMore, loadingMore, nextSources, result, searchedKeyword]);

  return (
    <Screen>
      <View style={[styles.pane, mode !== 'search' ? styles.hidden : null]}>
        <View style={[styles.header, { paddingTop: theme.spacing.md }]}>
          <AppText variant="largeTitle" numberOfLines={1} style={styles.title}>
            书城
          </AppText>
          <BookshelfGlass style={styles.modeCapsule}>
            <BookstoreModeSwitch
              mode={mode}
              onChange={(next) => {
                Keyboard.dismiss();
                setMode(next);
              }}
            />
          </BookshelfGlass>
        </View>

        <View style={[styles.searchRow, { marginTop: theme.spacing.md, gap: theme.spacing.sm }]}>
          <Host
            matchContents
            ignoreSafeArea="container"
            colorScheme={theme.scheme}
            seedColor={theme.colors.accent}
          >
            <Picker<BookKindFilter>
              label="书籍类型"
              selection={kindFilter}
              onSelectionChange={(kind) => {
                setShowAllKinds(false);
                setPreferredKind(kind);
                void saveSearchKind(kind);
              }}
              modifiers={[
                pickerStyle('menu'),
                labelsHidden(),
                font({ size: theme.typography.subheadline.fontSize, weight: 'medium' }),
                frame({ minHeight: theme.layout.minTouchTarget }),
              ]}
            >
              {BOOK_KIND_OPTIONS.map(({ value, label }) => (
                <Text key={value} modifiers={[tag(value)]}>
                  {value === 'all' ? '全部' : label}
                </Text>
              ))}
            </Picker>
          </Host>
          <View style={styles.searchField}>
            <BookstoreSearchField
              value={query}
              placeholder="搜索书名、作者"
              onChangeText={setQuery}
              onSubmit={handleSubmit}
              accessibilityLabel="搜索书城"
            />
          </View>

          {canCancelSearch ? (
            <TextButton
              label="取消"
              size="body"
              onPress={handleCancelSearch}
              accessibilityLabel="取消搜索，返回搜索历史"
            />
          ) : null}
        </View>

        {searching || hasBooks ? (
          <View style={{ marginTop: theme.spacing.md, gap: theme.spacing.sm }}>
            <SegmentedControl options={MATCH_OPTIONS} value={matchMode} onChange={setMatchMode} />

            <View style={styles.progressRow}>
              {searching ? <Spinner size="small" /> : null}

              <AppText variant="footnote" color="secondaryLabel" style={{ flex: 1 }}>
                {summary.join(' · ')}
              </AppText>

              {searching ? (
                <TextButton
                  label="停止搜索"
                  symbol="stop.circle"
                  onPress={handleStopSearch}
                  accessibilityLabel="停止搜索，保留已有结果"
                />
              ) : null}
            </View>
          </View>
        ) : null}

        {error ? (
          <Card style={{ marginTop: theme.spacing.md }}>
            <AppText variant="subheadline" color="danger">
              搜索失败
            </AppText>

            <AppText
              variant="footnote"
              color="secondaryLabel"
              style={{ marginTop: theme.spacing.xs }}
            >
              {error}
            </AppText>
          </Card>
        ) : null}

        {searching && !hasBooks ? null : result ? (
          retryEmpty ? (
            <SourceEmptyState
              symbol="arrow.clockwise"
              title={loadingMore ? '正在重试' : '部分分类搜索失败'}
              description="暂时没有匹配的书籍，可重试失败的分类。"
              actionLabel={loadingMore ? undefined : '重试'}
              onAction={loadingMore ? undefined : () => void loadNextBatch()}
            />
          ) : result.totalBooks === 0 ? (
            result.canceled ? (
              <SourceEmptyState
                symbol="stop.circle"
                title="搜索已停止"
                description="停止时还没有书籍结果"
                actionLabel="重新搜索"
                onAction={() => void runSearch(searchedKeyword)}
              />
            ) : (
              <SourceEmptyState
                symbol="magnifyingglass"
                title="没有找到相关书籍"
                description={
                  result.failedSources > 0
                    ? `${result.failedSources} 个书源请求失败，可稍后重试或到书源页测试`
                    : `已搜索 ${result.searchedSources} 个书源，换个关键词试试`
                }
              />
            )
          ) : matches.length === 0 ? (
            <SourceEmptyState
              symbol="magnifyingglass"
              title={
                kindFilter !== 'all'
                  ? `暂未找到匹配的${BOOK_KIND_LABELS[kindFilter]}`
                  : matchMode === 'exact'
                    ? '暂未找到完全匹配的书籍'
                    : '暂未找到包含关键词的书籍'
              }
              description={
                kindFilter !== 'all'
                  ? '可以切换书籍类型或放宽关键词匹配条件'
                  : matchMode === 'exact'
                    ? '只记得部分书名或作者名？试试「包含关键词」'
                    : '书名和作者中都没有找到这个关键词'
              }
              actionLabel="查看全部结果"
              onAction={() => {
                setShowAllKinds(true);
                setMatchMode('all');
              }}
            />
          ) : (
            <BookstoreSearchResults
              key={`${kindFilter}:${matchMode}`}
              items={matches}
              onOpen={openPreview}
              loadingMore={loadingMore}
              pageFailed={nextSources.some((group) => group.pageFailed || group.error !== null)}
              onEndReached={canLoadMore && !loadingMore ? loadNextBatch : undefined}
            />
          )
        ) : (
          <ScrollView
            style={{ flex: 1 }}
            contentInsetAdjustmentBehavior="automatic"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: theme.spacing.huge }}
          >
            <View style={{ marginTop: theme.layout.sectionGap }}>
              <View
                style={[
                  styles.sectionHeader,
                  { marginBottom: theme.spacing.md, marginHorizontal: theme.spacing.xs },
                ]}
              >
                <View style={[styles.sectionTitleRow, { gap: theme.spacing.sm }]}>
                  <AppText variant="title3">搜索历史</AppText>

                  {searchHistory.length > 0 ? (
                    <AppText variant="footnote" color="secondaryLabel">
                      {searchHistory.length} 条
                    </AppText>
                  ) : null}
                </View>

                {searchHistory.length > 0 ? (
                  <TextButton
                    label="清空"
                    onPress={handleClearHistory}
                    accessibilityLabel="清空搜索历史"
                  />
                ) : null}
              </View>

              {searchHistory.length > 0 ? (
                <Card padded={false}>
                  {searchHistory.map((keyword, index) => (
                    <SearchHistoryRow
                      key={keyword}
                      keyword={keyword}
                      showDivider={index < searchHistory.length - 1}
                      onPress={() => void runSearch(keyword)}
                      onRemove={() => handleRemoveHistory(keyword)}
                    />
                  ))}
                </Card>
              ) : (
                <SourceEmptyState
                  symbol="clock"
                  title="暂无搜索历史"
                  description="搜索过的关键词会保存在这里，方便再次查找"
                />
              )}
            </View>
          </ScrollView>
        )}
      </View>

      <View style={[styles.pane, mode !== 'explore' ? styles.hidden : null]}>
        <ExplorePane active={mode === 'explore'} onOpenSearch={() => setMode('search')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    flexShrink: 1,
  },
  modeCapsule: {
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexShrink: 1,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchField: {
    flex: 1,
    minWidth: 0,
  },
  pane: {
    flex: 1,
  },
  hidden: {
    display: 'none',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
