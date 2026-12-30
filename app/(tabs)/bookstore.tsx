import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { SegmentedControl, type SegmentOption } from '@/components/ui/SegmentedControl';
import { Spinner } from '@/components/ui/Spinner';
import { TextButton } from '@/components/ui/TextButton';
import { hasRuleBookUrl, type SourceSearchBook } from '@/engine/source/legadoSearch';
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
import {
  loadSearchCache,
  mergeCachedSearchGroups,
  saveSearchResults,
} from '@/services/searchCache';
import { loadSearchHistory, saveSearchHistory } from '@/services/searchHistory';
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

function buildSearchResult(groups: SourceSearchGroup[], canceled = false): MultiSourceSearchResult {
  return {
    groups,
    totalBooks: groups.reduce((total, group) => total + group.books.length, 0),
    searchedSources: groups.length,
    failedSources: groups.filter((group) => group.error !== null).length,
    canceled,
  };
}

function searchBookKey(book: SourceSearchBook): string {
  return hasRuleBookUrl(book) ? `url:${book.bookUrl}` : `name:${book.name}|${book.author ?? ''}`;
}

/** 把新一页的结果追加到已有列表，按详情地址（缺失时按书名 + 作者）去重。 */
function mergeSearchBooks(
  existing: readonly SourceSearchBook[],
  incoming: readonly SourceSearchBook[],
): { books: SourceSearchBook[]; added: number } {
  if (incoming.length === 0) {
    return { books: [...existing], added: 0 };
  }

  const keys = new Set(existing.map(searchBookKey));
  const books = [...existing];
  let added = 0;

  incoming.forEach((book) => {
    const key = searchBookKey(book);

    if (keys.has(key)) {
      return;
    }

    keys.add(key);
    books.push(book);
    added += 1;
  });

  return { books, added };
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
  const [result, setResult] = useState<MultiSourceSearchResult | null>(null);
  /** 本轮搜索命中过缓存，停止时可能仍有尚未刷新的书源。 */
  const [resultFromCache, setResultFromCache] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** 本次结果对应的关键词，输入框后续编辑不影响已出结果的排序。 */
  const [searchedKeyword, setSearchedKeyword] = useState('');
  const [matchMode, setMatchMode] = useState<MatchMode>(DEFAULT_MATCH_MODE);
  /** 各书源已加载到的页码与「加载更多」状态 */
  const [sourcePages, setSourcePages] = useState<Record<string, number>>({});
  const [loadingMoreSources, setLoadingMoreSources] = useState<Record<string, boolean>>({});
  const [endedSources, setEndedSources] = useState<Record<string, boolean>>({});
  const [loadMoreErrors, setLoadMoreErrors] = useState<Record<string, string>>({});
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

    void loadSearchHistory().then((history) => {
      if (!active) return;
      if (history.length > 0) setSearchHistory(history);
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
      invalidateSearch();
      const token = searchTokenRef.current;
      const controller = new AbortController();
      searchControllerRef.current = controller;
      setSourcePages({});
      setLoadingMoreSources({});
      setEndedSources({});
      setLoadMoreErrors({});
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

  /** 停止后保留当前结果（含缓存）和匹配方式，允许继续查看与手动翻页。 */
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
    setSourcePages({});
    setLoadingMoreSources({});
    setEndedSources({});
    setLoadMoreErrors({});
  }, [invalidateSearch]);

  const canCancelSearch = searching || result !== null || error !== null || query.trim().length > 0;

  // 不跨书源合并，同一本书在不同来源可以有不同的最新章节和详情地址。
  const { matches, matchedSources } = useMemo(() => {
    const keyword = normalizeSearchText(searchedKeyword);
    const items: (BookstoreSearchItem & { score: number })[] = [];
    const sources: SourceSearchGroup[] = [];

    for (const group of result?.groups ?? []) {
      const start = items.length;
      group.books.forEach((book, index) => {
        if (matchesKeyword(book, keyword, matchMode)) {
          items.push({
            key: `${group.sourceId}:${index}`,
            sourceId: group.sourceId,
            sourceName: group.sourceName,
            book,
            score: scoreBookMatch(book, searchedKeyword),
          });
        }
      });
      if (items.length > start) {
        sources.push(group);
      }
    }

    items.sort((left, right) => right.score - left.score);
    return { matches: items, matchedSources: sources };
  }, [matchMode, result, searchedKeyword]);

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
      matchMode !== 'all'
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

  const loadMoreForSource = useCallback(
    async (group: SourceSearchGroup) => {
      const sourceId = group.sourceId;
      const keyword = searchedKeyword;

      if (searching || !keyword || loadingMoreSources[sourceId] || endedSources[sourceId]) {
        return;
      }

      const token = searchTokenRef.current;
      const page = (sourcePages[sourceId] ?? 1) + 1;

      setLoadingMoreSources((previous) => ({ ...previous, [sourceId]: true }));
      setLoadMoreErrors((previous) => {
        const next = { ...previous };
        delete next[sourceId];
        return next;
      });

      try {
        const pageResult = await searchSourcePage(sourceId, keyword, page);

        if (token !== searchTokenRef.current) {
          return;
        }

        if (pageResult.error) {
          setLoadMoreErrors((previous) => ({
            ...previous,
            [sourceId]: pageResult.error ?? '加载失败',
          }));
          return;
        }

        const merged = mergeSearchBooks(group.books, pageResult.books);

        if (merged.added === 0) {
          setEndedSources((previous) => ({ ...previous, [sourceId]: true }));
          return;
        }

        setSourcePages((previous) => ({ ...previous, [sourceId]: page }));
        setResult((previous) => {
          if (!previous) {
            return previous;
          }

          return buildSearchResult(
            previous.groups.map((item) =>
              item.sourceId === sourceId
                ? {
                    ...item,
                    books: merged.books,
                    elapsedMs: item.elapsedMs + pageResult.elapsedMs,
                  }
                : item,
            ),
            previous.canceled,
          );
        });
      } catch (error) {
        if (token === searchTokenRef.current) {
          setLoadMoreErrors((previous) => ({
            ...previous,
            [sourceId]: getErrorMessage(error),
          }));
        }
      } finally {
        if (token === searchTokenRef.current) {
          setLoadingMoreSources((previous) => {
            const next = { ...previous };
            delete next[sourceId];
            return next;
          });
        }
      }
    },
    [endedSources, loadingMoreSources, searchedKeyword, searching, sourcePages],
  );

  const nextPages = searching
    ? null
    : matchedSources
        .filter((group) => !endedSources[group.sourceId])
        .map((group) => ({
          group,
          page: (sourcePages[group.sourceId] ?? 1) + 1,
          loading: loadingMoreSources[group.sourceId] === true,
          error: loadMoreErrors[group.sourceId],
        }));

  return (
    <Screen>
      <View style={[styles.header, { paddingTop: theme.spacing.md }]}>
        <AppText variant="largeTitle" numberOfLines={1} style={styles.title}>
          书城
        </AppText>

        <BookshelfGlass style={styles.modeCapsule}>
          <BookstoreModeSwitch mode={mode} onChange={setMode} />
        </BookshelfGlass>
      </View>

      <View style={[styles.pane, mode !== 'search' ? styles.hidden : null]}>
        <View style={[styles.searchRow, { marginTop: theme.spacing.md, gap: theme.spacing.md }]}>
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
          result.totalBooks === 0 ? (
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
              title={matchMode === 'exact' ? '暂未找到完全匹配的书籍' : '暂未找到包含关键词的书籍'}
              description={
                matchMode === 'exact'
                  ? '只记得部分书名或作者名？试试「包含关键词」'
                  : '书名和作者中都没有找到这个关键词'
              }
              actionLabel="查看全部结果"
              onAction={() => setMatchMode('all')}
            />
          ) : (
            <BookstoreSearchResults
              key={matchMode}
              items={matches}
              onOpen={openPreview}
              nextPages={nextPages}
              onLoadMore={loadMoreForSource}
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
        <ExplorePane active={mode === 'explore'} />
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
