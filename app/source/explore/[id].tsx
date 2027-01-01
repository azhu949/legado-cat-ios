import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { SourceWebPage, type SourceWebPageRequest } from '@/components/ui/SourceWebPage';
import type {
  LegadoBrowserPageOptions,
  LegadoBrowserRequest,
  LegadoBrowserResult,
} from '@/engine/legado-js/types';
import type { ExploreEntry } from '@/engine/source/legadoExplore';
import { hasRuleBookUrl, type SourceSearchBook } from '@/engine/source/legadoSearch';
import { SourceEmptyState } from '@/features/source/components/SourceEmptyState';
import { ExploreControls } from '@/features/bookstore/components/ExploreControls';
import { ExplorePageControls } from '@/features/bookstore/components/ExplorePageControls';
import { useExploreBooks } from '@/features/bookstore/useExploreBooks';
import { discoverEmptyBooks } from '@/features/bookstore/discoverFilters';
import { buildExploreFilterBar, exploreEntryLabel } from '@/features/bookstore/exploreFilterBar';
import { SourceNavButton } from '@/features/source/components/SourceNavButton';
import { previewBookParams } from '@/features/source/previewBook';
import { loadBookSource } from '@/services/bookSources';
import { changeExploreEntry, loadExploreState } from '@/services/sourceExplore';
import { useAppTheme } from '@/theme';
import { getErrorMessage } from '@/utils/errors';

const SYMBOL_PATTERN = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2B00}-\u{2BFF}]/gu;

function plainLabel(value: string): string {
  return value.replace(SYMBOL_PATTERN, '').replace(/\s+/g, ' ').trim() || value;
}

export default function SourceExploreScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const sourceId = typeof params.id === 'string' ? params.id : '';

  const [sourceName, setSourceName] = useState('');
  const [entries, setEntries] = useState<ExploreEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [infoMap, setInfoMap] = useState<Record<string, string>>({});
  const [pendingValues, setPendingValues] = useState<Record<string, string> | null>(null);
  const pending = pendingValues !== null;
  const activeSourceIdRef = useRef(sourceId);
  const requestRef = useRef<AbortController | null>(null);
  const bar = useMemo(
    () =>
      buildExploreFilterBar(entries, pendingValues ? { ...infoMap, ...pendingValues } : infoMap),
    [entries, infoMap, pendingValues],
  );
  const [webPage, setWebPage] = useState<
    | (SourceWebPageRequest & {
        resolve: ((result: LegadoBrowserResult) => void) | null;
      })
    | null
  >(null);
  const { list: bookList, loadBooks, clearBooks, loadMore } = useExploreBooks();
  useEffect(() => {
    activeSourceIdRef.current = sourceId;
    clearBooks();
  }, [clearBooks, sourceId]);

  const load = useCallback(async () => {
    if (sourceId !== activeSourceIdRef.current) return;
    if (!sourceId) {
      setError('缺少书源参数');
      setLoading(false);
      return;
    }

    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    setPendingValues(null);
    setError(null);

    try {
      const [{ source }, state] = await Promise.all([
        loadBookSource(sourceId),
        loadExploreState(sourceId, { signal: controller.signal }),
      ]);
      if (controller.signal.aborted) return;
      setSourceName(source.name);
      setEntries(state.entries);
      setInfoMap(state.infoMap);
    } catch (loadError) {
      if (controller.signal.aborted) return;
      setError(getErrorMessage(loadError));
      setEntries([]);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [sourceId]);

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => requestRef.current?.abort();
    }, [load]),
  );

  const goBack = () => {
    if (bookList) {
      requestRef.current?.abort();
      requestRef.current = new AbortController();
      setLoading(false);
      setError(null);
      clearBooks();
      return;
    }

    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace('/(tabs)/sources');
  };

  const openBooks = (entry: ExploreEntry) => {
    if (!sourceId || sourceId !== activeSourceIdRef.current || !entry.url) return;
    setError(null);
    void loadBooks(sourceId, entry);
  };

  const openBrowser = useCallback(
    (request: LegadoBrowserRequest) =>
      new Promise<LegadoBrowserResult>((resolve) => {
        setWebPage({
          url: request.url,
          title: request.title,
          html: request.html,
          resolve,
        });
      }),
    [],
  );

  const openUrl = useCallback(
    (url: string, title?: string, html?: string, options?: LegadoBrowserPageOptions) => {
      const target = url.trim();

      // 书源的 startBrowser 与设置页保持一致，统一在应用内打开
      if (target.startsWith('data:') || /^https?:\/\//i.test(target) || Boolean(html?.trim())) {
        setWebPage({ url: target, title: title || '书源页面', html, ...options, resolve: null });
        return;
      }

      void Linking.openURL(target).catch(() => {
        setError(`无法打开链接：${target}`);
      });
    },
    [],
  );

  const changeEntry = async (entry: ExploreEntry, value?: string) => {
    const signal = requestRef.current?.signal;
    if (!sourceId || sourceId !== activeSourceIdRef.current || signal?.aborted || pending)
      return '';
    // 选项即时高亮；文本框自行保留草稿，失败时不重置输入。
    setPendingValues(
      value !== undefined && entry.type?.toLowerCase() !== 'text' ? { [entry.title]: value } : {},
    );
    setError(null);
    try {
      const next = await changeExploreEntry(sourceId, entries, entry, value, {
        signal,
        onOpenUrl: openUrl,
        openBrowser,
        onSourceAction: (id, action) => {
          if (action.type === 'reLoginView') {
            router.push({ pathname: '/source/login/[id]', params: { id } });
          } else if (action.type === 'searchBook') {
            router.push({ pathname: '/source/search/[id]', params: { id, keyword: action.key } });
          }
        },
        reloadAfterAction: true,
      });
      if (signal?.aborted) return '';
      setEntries(next.entries);
      setInfoMap(next.infoMap);
      return next.output;
    } finally {
      if (!signal?.aborted) setPendingValues(null);
    }
  };

  const openPreview = (book: SourceSearchBook) => {
    if (!hasRuleBookUrl(book)) {
      return;
    }

    router.push({
      pathname: '/source/preview',
      params: previewBookParams(sourceId, book),
    });
  };

  return (
    <Screen scroll={!bookList}>
      <View style={[styles.header, { paddingTop: theme.spacing.sm }]}>
        <SourceNavButton symbol="chevron.left" label="返回" onPress={goBack} />
        <SourceNavButton
          symbol="arrow.clockwise"
          label="刷新发现页"
          disabled={pending || loading || bookList?.status === 'loading'}
          onPress={() => (bookList ? openBooks(bookList.entry) : void load())}
        />
      </View>

      <AppText variant="title2" style={{ marginTop: theme.spacing.md }}>
        {bookList
          ? plainLabel(exploreEntryLabel(bookList.entry))
          : `${sourceName || '书源'} · 发现`}
      </AppText>

      {loading && !bookList ? (
        <View style={{ marginTop: theme.spacing.xl, alignItems: 'center' }}>
          <ActivityIndicator color={theme.colors.accent} />
          <AppText
            variant="footnote"
            color="secondaryLabel"
            style={{ marginTop: theme.spacing.sm }}
          >
            正在通过书源脚本加载
          </AppText>
        </View>
      ) : null}

      {error ? (
        <Card style={{ marginTop: theme.spacing.md }}>
          <AppText variant="subheadline" color="danger">
            加载失败
          </AppText>
          <AppText variant="footnote" color="secondaryLabel" style={{ marginTop: 6 }}>
            {error}
          </AppText>
        </Card>
      ) : null}

      {!loading &&
      !error &&
      !bookList &&
      !bar.categories.length &&
      !bar.buttons.length &&
      !bar.filters.length ? (
        <SourceEmptyState
          symbol="safari"
          title="该书源没有发现页"
          description="书源没有可用的发现分类或首页模块，可以通过搜索查找书籍"
        />
      ) : null}

      {!loading && !bookList && entries.length > 0 ? (
        <View style={{ marginTop: theme.spacing.lg }}>
          <ExploreControls
            key={sourceId}
            bar={bar}
            onSelectEntry={openBooks}
            onApplyFilter={changeEntry}
            onEntryAction={changeEntry}
            disabled={pending}
          />
        </View>
      ) : null}

      {bookList ? (
        <FlatList
          style={{ flex: 1, marginTop: theme.spacing.sm }}
          contentContainerStyle={{ paddingBottom: theme.spacing.huge }}
          contentInsetAdjustmentBehavior="never"
          showsVerticalScrollIndicator={false}
          data={bookList.books}
          keyExtractor={(book, index) => (book.bookUrl ?? book.name) + '-' + index}
          onEndReached={bookList.moreStatus === 'ready' ? loadMore : undefined}
          onEndReachedThreshold={0.4}
          ListHeaderComponent={
            <Pressable
              accessibilityRole="button"
              onPress={goBack}
              style={{
                alignSelf: 'flex-start',
                minHeight: theme.layout.minTouchTarget,
                justifyContent: 'center',
              }}
            >
              <AppText variant="subheadline" color="accent">
                返回分类
              </AppText>
            </Pressable>
          }
          ListEmptyComponent={
            bookList.status === 'loading' ? (
              <ActivityIndicator
                style={{ marginTop: theme.spacing.xl }}
                color={theme.colors.accent}
              />
            ) : bookList.status === 'error' ? (
              <SourceEmptyState
                symbol="exclamationmark.triangle"
                title="分类书籍加载失败"
                description={bookList.error ?? '请稍后重试'}
                actionLabel="重试"
                onAction={() => openBooks(bookList.entry)}
              />
            ) : (
              <SourceEmptyState
                symbol="books.vertical"
                {...discoverEmptyBooks(exploreEntryLabel(bookList.entry))}
              />
            )
          }
          ListFooterComponent={
            <ExplorePageControls status={bookList.moreStatus} onRetry={loadMore} />
          }
          renderItem={({ item: book, index }) => (
            <Pressable
              onPress={() => openPreview(book)}
              disabled={!hasRuleBookUrl(book)}
              accessibilityRole="button"
              accessibilityLabel={`查看 ${book.name}`}
              style={({ pressed }) => [
                styles.bookRow,
                {
                  backgroundColor: pressed ? theme.colors.fill : theme.colors.surface,
                  borderBottomColor: theme.colors.separator,
                  borderBottomWidth:
                    index < bookList.books.length - 1 ? StyleSheet.hairlineWidth : 0,
                  opacity: hasRuleBookUrl(book) ? 1 : 0.6,
                },
              ]}
            >
              <View style={styles.bookText}>
                <AppText variant="body" numberOfLines={1}>
                  {book.name}
                </AppText>

                <AppText
                  variant="caption1"
                  color="secondaryLabel"
                  numberOfLines={1}
                  style={{ marginTop: 2 }}
                >
                  {[book.author, book.latestChapter]
                    .concat(book.updateTime ? [`更新 ${book.updateTime}`] : [])
                    .filter((value) => Boolean(value))
                    .join(' · ') || '无附加信息'}
                </AppText>
              </View>
            </Pressable>
          )}
        />
      ) : null}

      <SourceWebPage
        page={webPage}
        capture={webPage?.resolve != null}
        onClose={(html, meta) => {
          webPage?.resolve?.({ html, cookie: meta?.cookie, url: meta?.url });
          setWebPage(null);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bookRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
  },
  bookText: {
    flex: 1,
  },
});
