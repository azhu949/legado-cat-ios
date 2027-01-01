import { useFocusEffect, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Spinner } from '@/components/ui/Spinner';
import { hostNameOf } from '@/engine/network/url';
import type { ExploreEntry } from '@/engine/source/legadoExplore';
import { hasRuleBookUrl, type SourceSearchBook } from '@/engine/source/legadoSearch';
import { previewBookParams } from '@/features/source/previewBook';
import { SourceEmptyState } from '@/features/source/components/SourceEmptyState';
import { SourceIconButton } from '@/features/source/components/SourceIconButton';
import { loadHomepageCustomSets, type HomepageCustomSet } from '@/services/homepageCustomSets';
import { homepageEntryKey } from '@/services/homepageSetFeed';
import type {
  ExploreChange,
  ExploreChangeFeedback,
  ExploreHostAction,
} from '@/services/sourceExplore';
import { getErrorMessage } from '@/utils/errors';
import type { ExploreAggregatedBook, ExploreAggregateSource } from '@/services/exploreAggregate';
import { useAppTheme } from '@/theme';

import { DiscoverBookRow } from './components/DiscoverBookRow';
import {
  ActiveFilters,
  DiscoverSortPanel,
  DiscoverToolbar,
  type DiscoverControlsProps,
} from './components/DiscoverFilters';
import { DiscoverFilterPanel, type FilterSection } from './components/DiscoverFilterPanel';
import {
  DiscoverAction,
  DiscoverPanel,
  PanelBody,
  useDiscoverPanel,
} from './components/DiscoverPanel';
import { DiscoverSettingsPanel } from './components/DiscoverSettingsPanel';
import { ExplorePageControls } from './components/ExplorePageControls';
import { ExplorePickerSheet } from './components/ExplorePickerSheet';
import { HomepageCustomSetManager } from './components/HomepageCustomSetManager';
import { HomepageSetFeed } from './components/HomepageSetFeed';
import { PillTabs, type PillTab } from './components/PillTabs';
import { SourcePickerSheet, type SourcePickerItem } from './components/SourcePickerSheet';
import { buildExploreFilterBar } from './exploreFilterBar';
import {
  discoverEmptyBooks,
  discoverFilters,
  discoverLabel as plainLabel,
  discoverValue,
  splitDiscoverControls,
} from './discoverFilters';
import {
  classifyExploreModuleLayout,
  limitExploreBooks,
  resolveExploreLayout,
} from './exploreLayout';
import { useExplorePins } from './useExplorePins';
import { useExploreAggregate } from './useExploreAggregate';
import { useExploreFeed } from './useExploreFeed';

const RANKING_TAB_KEY = '__ranking__';
const CATEGORY_TAB_PREFIX = 'category:';

/** 聚合书籍的来源说明：来源数 + 前两个书源名 */
function sourceSummary(book: ExploreAggregatedBook): string {
  const names = book.sources.map((source) => source.sourceName);
  const preview = names.slice(0, 2).join('、');
  const suffix = names.length > 2 ? ' 等' : '';

  return `${book.sources.length} 个来源 · ${preview}${suffix}`;
}

interface ExplorePaneProps {
  /** 书城切到发现页时才加载数据，避免停留在搜索页时发起网络请求 */
  active: boolean;
  onOpenSearch: () => void;
}

/** 单书源与聚合共用图文书单，合集保留按模块分组的横向书架。 */
export function ExplorePane({ active, onOpenSearch }: ExplorePaneProps) {
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const sheet = useDiscoverPanel();
  const { panel } = sheet;
  const picker = panel === 'source' || panel === 'category' ? panel : null;
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3200);
    return () => clearTimeout(timer);
  }, [notice]);

  const loginSource = useRef<string | null>(null);
  const openLogin = useCallback(
    (id: string) => {
      loginSource.current = id;
      router.push({ pathname: '/source/login/[id]', params: { id } });
    },
    [router],
  );
  const onSourceAction = useCallback<ExploreHostAction>(
    (id, action) => {
      if (action.type === 'reLoginView') {
        openLogin(id);
      } else if (action.type === 'searchBook') {
        router.push({ pathname: '/source/search/[id]', params: { id, keyword: action.key } });
      }
    },
    [openLogin, router],
  );
  const feed = useExploreFeed(active, onSourceAction);
  const [view, setView] = useState<'source' | 'aggregate' | 'sets'>('source');
  const activeSource = feed.sources.find((source) => source.id === feed.activeSourceId);
  const [sourcePicker, setSourcePicker] = useState<ExploreAggregatedBook | null>(null);
  const [customSets, setCustomSets] = useState<HomepageCustomSet[]>([]);
  const [selectedSetId, setSelectedSetId] = useState<string | null>(null);
  const [setsError, setSetsError] = useState<string | null>(null);
  const setsRequest = useRef(0);
  const selectedSet = customSets.find((set) => set.id === selectedSetId) ?? customSets[0];
  const [customSetManagerOpen, setCustomSetManagerOpen] = useState(false);
  // 聚合修改了后台保留的单源会话时，再次打开需要同步分类、筛选值与第一页。
  const staleSourceRef = useRef<string | null>(null);
  const bar = useMemo(
    () => buildExploreFilterBar(feed.entries, feed.infoMap, feed.activeEntryUrl),
    [feed.activeEntryUrl, feed.entries, feed.infoMap],
  );
  const filters = useMemo(() => discoverFilters(bar), [bar]);
  const pins = useExplorePins(feed.activeSourceId, filters.defaults);
  const aggregate = useExploreAggregate(
    active && view === 'aggregate',
    feed.sources,
    feed.sourceStatus,
    onSourceAction,
  );

  const { reload: reloadAggregate } = aggregate;
  const { selectSource: selectFeedSource } = feed;

  // 登录页可切换线路或改写会话，返回时同步一次。普通书籍详情返回仍保留页码和书单。
  useFocusEffect(
    useCallback(() => {
      const id = loginSource.current;
      if (!active || !id) return;
      loginSource.current = null;
      if (view === 'aggregate') reloadAggregate();
      else if (feed.activeSourceId === id) selectFeedSource(id, true);
    }, [active, view, reloadAggregate, feed.activeSourceId, selectFeedSource]),
  );

  const reloadCustomSets = useCallback(() => {
    const request = ++setsRequest.current;
    return loadHomepageCustomSets().then(
      (sets) => {
        if (request !== setsRequest.current) return;
        setCustomSets(sets);
        setSetsError(null);
      },
      (error) => {
        if (request !== setsRequest.current) return;
        setSetsError(getErrorMessage(error));
        throw error;
      },
    );
  }, []);

  useEffect(() => {
    if (active) void reloadCustomSets().catch(() => undefined);
  }, [active, reloadCustomSets]);

  const openManager = async () => {
    try {
      if (!customSets.length || setsError) await reloadCustomSets();
      setCustomSetManagerOpen(true);
    } catch (error) {
      Alert.alert('读取合集失败', getErrorMessage(error));
    }
  };

  const currentCustomModule = useMemo(() => {
    if (
      view !== 'source' ||
      !feed.activeSourceId ||
      !feed.activeEntry ||
      feed.categoryStatus !== 'success'
    )
      return null;
    const moduleKey = homepageEntryKey(feed.activeEntry);
    if (!moduleKey) return null;
    return { sourceId: feed.activeSourceId, moduleKey, title: feed.activeEntryTitle || moduleKey };
  }, [view, feed.activeEntry, feed.activeSourceId, feed.activeEntryTitle, feed.categoryStatus]);

  const changing =
    view === 'aggregate' ? aggregate.pending : feed.filterPending || feed.actionPending;
  const aggregateBars = useMemo(
    () =>
      aggregate.controlSources.map((source) => ({
        source,
        ...splitDiscoverControls(buildExploreFilterBar(source.entries, source.infoMap)),
      })),
    [aggregate.controlSources],
  );
  const aggregateFilters = aggregateBars.filter(
    ({ controls }) => controls.filters.length || controls.buttons.length,
  );
  const aggregateSettings = aggregateBars.filter(
    ({ management }) => management.filters.length || management.buttons.length,
  );

  const sourceLayout = useMemo(() => resolveExploreLayout(feed.activeEntry), [feed.activeEntry]);
  const ranking = classifyExploreModuleLayout(feed.activeEntry) === 'ranking';
  const filtering = feed.updatingFilters.length > 0;
  const sourceBooks = useMemo(() => {
    if (feed.filterPending) return [];
    // 只有固定模块使用行数上限。连续书单追加后不能再次截断到首屏。
    return feed.moreStatus === 'idle' ? limitExploreBooks(feed.books, sourceLayout) : feed.books;
  }, [feed.books, feed.filterPending, feed.moreStatus, sourceLayout]);

  const busy =
    feed.sourceStatus === 'loading' ||
    (view === 'aggregate'
      ? aggregate.categoryStatus === 'loading' || aggregate.booksStatus === 'loading'
      : view === 'source' && (feed.categoryStatus === 'loading' || feed.booksStatus === 'loading'));

  const handleRefresh = () => {
    if (changing || busy) return;
    setNotice(null);
    if (view === 'sets') {
      void feed.refresh({ reloadCategories: false });
      void reloadCustomSets().catch(() => undefined);
      return;
    }
    if (view !== 'aggregate') {
      void feed.refresh();
      return;
    }

    void (async () => {
      const list = await feed.refresh({ reloadCategories: false });

      if (list) {
        aggregate.reload(list);
      }
    })();
  };

  const openPreview = (book: SourceSearchBook, sourceId = feed.activeSourceId) => {
    if (!sourceId || !hasRuleBookUrl(book)) {
      return;
    }

    router.push({
      pathname: '/source/preview',
      params: previewBookParams(sourceId, book),
    });
  };

  const openAggregatedBook = (item: ExploreAggregatedBook) => {
    const available = item.sources.filter((source) => hasRuleBookUrl(source.book));

    if (available.length === 0) {
      return;
    }

    if (available.length === 1 && available[0]) {
      openPreview(available[0].book, available[0].sourceId);
      return;
    }

    setSourcePicker(item);
  };

  const renderSourceEmpty = () => {
    if (filtering) return <LoadingView label="正在筛选书籍" />;
    if (feed.categoryStatus === 'idle' || feed.categoryStatus === 'loading') {
      return <LoadingView label="正在读取书源分类" />;
    }

    if (feed.categoryStatus === 'error') {
      return (
        <SourceEmptyState
          symbol="exclamationmark.triangle"
          title="发现页加载失败"
          description={feed.categoryError ?? '书源脚本执行失败，可在书源页测试'}
          actionLabel="重试"
          onAction={feed.retryCategories}
        />
      );
    }

    if (
      feed.categoryStatus === 'success' &&
      bar.categories.length === 0 &&
      bar.filters.length === 0 &&
      bar.buttons.length === 0
    ) {
      return (
        <SourceEmptyState
          symbol="safari"
          title="该书源没有可用的发现分类"
          description="没有可用的发现分类或首页模块"
          actionLabel={feed.sources.length > 1 ? '切换书源' : '去书源页'}
          onAction={() =>
            feed.sources.length > 1 ? sheet.open('source') : router.push('/(tabs)/sources')
          }
        />
      );
    }

    if (bar.categories.length === 0) {
      return (
        <SourceEmptyState
          symbol="safari"
          title="当前书源只有筛选或按钮"
          description="调整筛选条件，或在更多设置中执行书源操作后再查看"
        />
      );
    }

    if (feed.booksStatus === 'idle' || feed.booksStatus === 'loading') {
      return <LoadingView label="正在加载分类书籍" />;
    }

    if (sourceBooks.length) return null;
    const failed = feed.booksStatus === 'error';
    const message = failed
      ? { title: '分类书籍加载失败', description: feed.booksError ?? '请稍后重试或换一个分类' }
      : discoverEmptyBooks(feed.activeEntryTitle);
    const recovery = failed
      ? { label: '重试', run: feed.retryBooks }
      : bar.categories.length > 1
        ? { label: '切换分类', run: () => sheet.open('category') }
        : feed.sources.length > 1
          ? { label: '切换书源', run: () => sheet.open('source') }
          : { label: '重试', run: feed.retryBooks };

    return (
      <SourceEmptyState
        symbol={failed ? 'exclamationmark.triangle' : 'safari'}
        {...message}
        actionLabel={recovery.label}
        onAction={recovery.run}
      />
    );
  };

  const renderSourceContent = () => {
    const canAppend = active && !changing && !busy && feed.moreStatus === 'ready';
    return (
      <FlatList
        data={sourceBooks}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={renderSourceEmpty() ?? undefined}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        onEndReached={canAppend ? feed.loadMore : undefined}
        onEndReachedThreshold={0.4}
        keyExtractor={(book, index) => (book.bookUrl ?? book.name) + '-' + index}
        style={styles.root}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: theme.spacing.huge }}
        onRefresh={handleRefresh}
        refreshing={feed.refreshing}
        ListFooterComponent={
          sourceBooks.length ? (
            <ExplorePageControls status={feed.moreStatus} onRetry={feed.loadMore} />
          ) : undefined
        }
        renderItem={({ item, index }) => (
          <DiscoverBookRow
            book={item}
            rank={ranking ? index + 1 : undefined}
            canOpen={hasRuleBookUrl(item)}
            onPress={() => openPreview(item)}
          />
        )}
      />
    );
  };

  const renderAggregateEmpty = () => {
    if (aggregate.pending) return <LoadingView label="正在更新书单" />;
    if (aggregate.categoryStatus === 'idle' || aggregate.categoryStatus === 'loading') {
      return <LoadingView label="正在聚合各书源分类" />;
    }

    if (aggregate.categoryStatus === 'error') {
      return (
        <SourceEmptyState
          symbol="exclamationmark.triangle"
          title="聚合分类加载失败"
          description={aggregate.categoryError ?? '请稍后重试'}
          actionLabel="重试"
          onAction={aggregate.retryCategories}
        />
      );
    }

    if (aggregate.categories.length === 0) {
      if (aggregateBars.length > 0) {
        return (
          <SourceEmptyState
            symbol="safari"
            title="当前只有筛选或按钮"
            description="可在筛选或更多设置中按书源调整条件或执行操作"
          />
        );
      }
      return (
        <SourceEmptyState
          symbol="safari"
          title="没有可聚合的发现分类"
          description="启用发现能力的书源都没有返回带地址的分类"
        />
      );
    }

    if (aggregate.booksStatus === 'error') {
      return (
        <SourceEmptyState
          symbol="exclamationmark.triangle"
          title="聚合书籍加载失败"
          description={aggregate.booksError ?? '请稍后重试或换一个聚合分类'}
          actionLabel="重试"
          onAction={aggregate.retryBooks}
        />
      );
    }

    if (aggregate.booksStatus === 'idle' || aggregate.booksStatus === 'loading') {
      return <LoadingView label="正在加载聚合书籍" />;
    }

    if (aggregate.books.length === 0) {
      const category =
        selection?.kind === 'category'
          ? aggregateCategories.find((item) => item.key === selection.key)
          : undefined;
      const message = discoverEmptyBooks(category?.title ?? '');
      return (
        <SourceEmptyState
          symbol="safari"
          title={message.title}
          description={message.description ?? '换一个聚合分类，或刷新后再试'}
        />
      );
    }

    return null;
  };

  const renderAggregateContent = () => {
    return (
      <FlatList
        key="aggregate"
        data={aggregate.pending ? [] : aggregate.books}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={renderAggregateEmpty() ?? undefined}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item, index) => item.key + '-' + index}
        style={styles.root}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: theme.spacing.huge }}
        onRefresh={handleRefresh}
        refreshing={feed.refreshing}
        renderItem={({ item }) => (
          <DiscoverBookRow
            book={item.book}
            canOpen={item.sources.some((source) => hasRuleBookUrl(source.book))}
            onPress={() => openAggregatedBook(item)}
            sources={sourceSummary(item)}
          />
        )}
      />
    );
  };

  const renderContent = () => {
    if (
      feed.sourceStatus === 'idle' ||
      (feed.sourceStatus === 'loading' && feed.sources.length === 0)
    ) {
      return <LoadingView label="正在读取发现书源" />;
    }

    if (feed.sourceStatus === 'error') {
      return (
        <SourceEmptyState
          symbol="exclamationmark.triangle"
          title="发现书源加载失败"
          description={feed.sourceError ?? '请稍后重试'}
          actionLabel="重试"
          onAction={() => void feed.refresh()}
        />
      );
    }

    if (view === 'sets') {
      if (setsError) {
        return (
          <SourceEmptyState
            symbol="exclamationmark.triangle"
            title="读取合集失败"
            description={setsError}
            actionLabel="重试"
            onAction={handleRefresh}
          />
        );
      }
      if (!selectedSet?.modules.length) {
        return (
          <SourceEmptyState
            symbol="books.vertical"
            title={selectedSet ? '这个合集还没有模块' : '还没有合集'}
            description="在单个书源中选好分类，再从更多设置进入管理合集。"
            actionLabel={selectedSet && feed.sources.length ? '选择发现分类' : '管理合集'}
            onAction={() =>
              selectedSet && feed.sources.length ? sheet.open('source') : void openManager()
            }
          />
        );
      }
      return active ? (
        <HomepageSetFeed
          key={selectedSet.id}
          set={selectedSet}
          sources={feed.sources}
          onOpen={(sourceId, book) => openPreview(book, sourceId)}
        />
      ) : null;
    }

    if (feed.sources.length === 0) {
      return (
        <SourceEmptyState
          symbol="safari"
          title="暂无发现书源"
          description="请启用书源的发现功能，并配置发现地址或首页模块"
          actionLabel="去书源页"
          onAction={() => router.push('/(tabs)/sources')}
        />
      );
    }

    return view === 'aggregate' ? renderAggregateContent() : renderSourceContent();
  };

  const selection = aggregate.selection;
  const aggregateCategories =
    view === 'aggregate' ? aggregate.categories.filter((category) => !category.ranking) : [];

  const categoryTabs: PillTab[] =
    view === 'sets'
      ? customSets.map((set) => ({
          key: set.id,
          label: set.name,
          selected: set.id === selectedSet?.id,
        }))
      : view === 'aggregate' && aggregate.categories.length > 0
        ? [
            ...(aggregate.hasRanking
              ? [{ key: RANKING_TAB_KEY, label: '榜单', selected: selection?.kind === 'ranking' }]
              : []),
            ...aggregateCategories.map((category) => ({
              key: `${CATEGORY_TAB_PREFIX}${category.key}`,
              label: `${plainLabel(category.title)} · ${category.sourceIds.length} 源`,
              selected: selection?.kind === 'category' && selection.key === category.key,
            })),
          ]
        : [];

  const selectSource = (id: string) => {
    setView('source');
    feed.selectSource(id, staleSourceRef.current === id);
    staleSourceRef.current = null;
  };

  const handleCategoryTab = (key: string) => {
    if (view === 'sets') {
      setSelectedSetId(key);
      return;
    }
    if (key === RANKING_TAB_KEY) {
      aggregate.selectRanking();
      return;
    }

    if (!key.startsWith(CATEGORY_TAB_PREFIX)) {
      return;
    }

    const categoryKey = key.slice(CATEGORY_TAB_PREFIX.length);
    const category = aggregate.categories.find((item) => item.key === categoryKey);

    if (category) {
      aggregate.selectCategory(category);
    }
  };

  const pickerItems = useMemo(() => {
    if (picker === 'source') {
      return feed.sources.map((source) => ({
        key: source.id,
        label: source.name,
        detail: /^https?:\/\//i.test(source.url) ? hostNameOf(source.url) : undefined,
        selected: view === 'source' && source.id === feed.activeSourceId,
      }));
    }
    if (picker === 'category' && view === 'source') {
      return bar.categories.map(({ key, label, selected }) => ({
        key,
        label: plainLabel(label),
        selected,
      }));
    }
    return [];
  }, [picker, feed.sources, feed.activeSourceId, view, bar.categories]);

  const changeSourceEntry = (entry: ExploreEntry, value?: string, submitButton?: ExploreEntry) => {
    aggregate.invalidate();
    return value === undefined
      ? feed.runEntryAction(entry)
      : feed.applyFilter(entry, value, submitButton);
  };

  const changeAggregateEntry = (
    source: ExploreAggregateSource,
    entry: ExploreEntry,
    value?: string,
  ) => {
    if (source.sourceId === feed.activeSourceId) staleSourceRef.current = source.sourceId;
    return aggregate.changeEntry(source, entry, value);
  };

  const sourcePickerItems: SourcePickerItem[] =
    sourcePicker?.sources.map((source, index) => ({
      key: `${source.sourceId}-${index}`,
      title: source.sourceName,
      meta:
        [source.book.author, source.book.latestChapter]
          .filter((value) => Boolean(value))
          .join(' · ') || '无附加信息',
      disabled: !hasRuleBookUrl(source.book),
      accessibilityLabel: `使用 ${source.sourceName} 查看 ${sourcePicker.book.name}`,
      onPress: () => openPreview(source.book, source.sourceId),
    })) ?? [];

  const sourceTitle =
    view === 'sets'
      ? selectedSet?.name || '我的合集'
      : view === 'aggregate'
        ? '多源聚合'
        : plainLabel(activeSource?.name ?? '') || '选择书源';
  const resultLabel = [
    filtering ? '正在筛选' : feed.booksStatus === 'success' ? sourceBooks.length + ' 本书' : '',
    plainLabel(feed.activeEntryTitle),
  ]
    .filter(Boolean)
    .join(' · ');

  const runChange = (
    task: () => Promise<ExploreChangeFeedback | undefined>,
    origin: 'filters' | 'settings' = 'filters',
  ) => {
    if (changing) return;
    setNotice(null);
    const showFailure = () => setNotice('书源操作未完成，请稍后重试');
    void task().then((result) => {
      if (result?.failed) return showFailure();
      // 书源设置页返回的脚本输出可能包含配置和调试信息，不在书城回显。
      if (origin !== 'settings' && result?.output) setNotice(result.output);
    }, showFailure);
  };

  const controls: DiscoverControlsProps = {
    filters,
    categories: bar.categories,
    updatingFilters: feed.updatingFilters,
    pins,
    disabled: changing,
    onChange: (entry, value, button) => {
      Keyboard.dismiss();
      runChange(() => changeSourceEntry(entry, value, button));
    },
    onCategories: () => sheet.open('category'),
    onSelect: (entry) => {
      Keyboard.dismiss();
      setNotice(null);
      feed.selectEntry(entry);
    },
  };

  const closeSheet = () => sheet.close();
  const applyFilters = (edits: Map<string, ExploreChange[]>, category?: ExploreEntry) => {
    sheet.close(() => {
      if (!edits.size && !category) return;
      if (view === 'aggregate') {
        if (feed.activeSourceId && edits.has(feed.activeSourceId)) {
          staleSourceRef.current = feed.activeSourceId;
        }
        runChange(() => aggregate.applyChanges(edits));
      } else if (activeSource) {
        if (edits.size) aggregate.invalidate();
        runChange(() => feed.applyChanges(edits.get(activeSource.id) ?? [], category));
      }
    });
  };

  const filterSections = (): FilterSection[] => {
    if (view === 'aggregate') {
      return aggregateFilters.map(({ source, controls }) => ({
        sourceId: source.sourceId,
        title: plainLabel(source.sourceName),
        groups: controls.filters.map((item) => ({
          id: 'filter:' + item.infoMapKey,
          label: plainLabel(item.infoMapKey),
          item,
        })),
        actions: controls.buttons,
      }));
    }
    if (!activeSource) return [];
    const groups = [...filters.groups];
    if (filters.sort) groups.push({ id: 'sort', label: '排序', item: filters.sort });
    return [{ sourceId: activeSource.id, groups, actions: filters.actions }];
  };

  const renderSheet = () => {
    if (picker) {
      return (
        <ExplorePickerSheet
          kind={picker}
          header={
            picker === 'source' ? (
              <PillTabs
                tabs={[
                  { key: 'aggregate', label: '多源聚合', selected: view === 'aggregate' },
                  { key: 'sets', label: '我的合集', selected: view === 'sets' },
                ]}
                onSelect={(key) =>
                  sheet.close(() => {
                    setNotice(null);
                    setView(key === 'sets' ? 'sets' : 'aggregate');
                  })
                }
                style={{ marginBottom: theme.spacing.sm }}
              />
            ) : undefined
          }
          items={picker === 'category' && view === 'aggregate' ? categoryTabs : pickerItems}
          onClose={closeSheet}
          onSelect={(key) =>
            sheet.close(() => {
              setNotice(null);
              if (picker === 'source') selectSource(key);
              else if (view === 'aggregate') handleCategoryTab(key);
              else {
                const item = bar.categories.find((category) => category.key === key);
                if (item && !item.selected) feed.selectEntry(item.entry);
              }
            })
          }
        />
      );
    }
    if (panel === 'more') {
      const sections =
        view === 'aggregate'
          ? aggregateSettings.map(({ source, management }) => ({
              sourceId: source.sourceId,
              title: plainLabel(source.sourceName),
              management,
            }))
          : view === 'source' && activeSource
            ? [{ sourceId: activeSource.id, management: filters.management }]
            : [];
      return (
        <DiscoverSettingsPanel
          sections={sections}
          onClose={closeSheet}
          onChange={(sourceId, entry, value) =>
            sheet.close(() => {
              if (view === 'aggregate') {
                const source = aggregate.controlSources.find((item) => item.sourceId === sourceId);
                if (source) runChange(() => changeAggregateEntry(source, entry, value), 'settings');
              } else if (sourceId === feed.activeSourceId) {
                runChange(() => changeSourceEntry(entry, value), 'settings');
              }
            })
          }
        >
          {view === 'source' && activeSource && feed.canLogin ? (
            <DiscoverAction
              title="登录书源"
              symbol="person.crop.circle"
              onPress={() =>
                sheet.close(() => {
                  aggregate.invalidate();
                  openLogin(activeSource.id);
                })
              }
            />
          ) : null}
          {view === 'source' && filters.groups.length ? (
            <DiscoverAction
              title="顶部筛选"
              symbol="slider.horizontal.3"
              onPress={() => sheet.close(() => sheet.open('filters'))}
            />
          ) : null}
          <DiscoverAction
            title="管理合集"
            symbol="books.vertical"
            onPress={() => sheet.close(() => void openManager())}
          />
          <DiscoverAction
            title="刷新发现"
            symbol="arrow.clockwise"
            disabled={busy}
            onPress={() => sheet.close(handleRefresh)}
          />
          <DiscoverAction
            title="书城多源搜索"
            symbol="magnifyingglass"
            onPress={() => sheet.close(onOpenSearch)}
          />
        </DiscoverSettingsPanel>
      );
    }
    if (panel === 'sort' && filters.sort) {
      return (
        <PanelBody title="排序" onClose={closeSheet}>
          <DiscoverSortPanel
            item={filters.sort}
            disabled={changing}
            onReselect={closeSheet}
            onChange={(entry, value) => sheet.close(() => controls.onChange(entry, value))}
          />
        </PanelBody>
      );
    }
    if (panel === 'filters') {
      return (
        <DiscoverFilterPanel
          key={view === 'source' ? activeSource?.id : view}
          sections={filterSections()}
          categories={view === 'source' ? bar.categories : undefined}
          pins={view === 'source' ? pins : undefined}
          onClose={closeSheet}
          onApply={applyFilters}
        />
      );
    }
    return null;
  };

  const categoryBar = categoryTabs.length ? (
    <View style={[styles.toolbar, { marginTop: theme.spacing.sm }]}>
      <PillTabs
        tabs={categoryTabs}
        onSelect={handleCategoryTab}
        disabled={changing}
        style={styles.result}
      />
      {view === 'aggregate' && categoryTabs.length > 1 ? (
        <Pressable
          accessibilityRole="button"
          disabled={changing}
          style={styles.tap}
          onPress={() => sheet.open('category')}
        >
          <AppText variant="footnote" color="accent">
            全部分类
          </AppText>
        </Pressable>
      ) : null}
    </View>
  ) : null;

  const listHeader = (
    <>
      {categoryBar}
      {view === 'source' && activeSource && feed.categoryStatus === 'success' ? (
        <DiscoverToolbar
          key={activeSource.id}
          controls={controls}
          result={resultLabel}
          onSearch={
            feed.canSearch
              ? (keyword) =>
                  router.push({
                    pathname: '/source/search/[id]',
                    params: { id: activeSource.id, keyword },
                  })
              : undefined
          }
          onFilters={() => sheet.open('filters')}
          onSort={() => sheet.open('sort')}
        />
      ) : view === 'aggregate' && aggregate.categoryStatus === 'success' ? (
        <View style={[styles.toolbar, { minHeight: theme.layout.minTouchTarget }]}>
          <AppText
            variant="footnote"
            color="secondaryLabel"
            numberOfLines={1}
            style={styles.result}
          >
            {!aggregate.pending && aggregate.booksStatus === 'success'
              ? aggregate.books.length + ' 本书 · 按来源数排序'
              : ''}
          </AppText>
          {aggregateFilters.length ? (
            <Pressable
              accessibilityRole="button"
              disabled={changing}
              onPress={() => sheet.open('filters')}
              style={styles.tap}
            >
              <AppText variant="subheadline" color="accent">
                筛选
              </AppText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {view === 'aggregate' ? (
        <ActiveFilters
          disabled={changing || aggregate.booksStatus === 'loading'}
          items={aggregateFilters.flatMap(({ source, controls }) =>
            controls.filters
              .filter((item) => item.value !== item.defaultValue)
              .map((item) => ({
                key: JSON.stringify([source.sourceId, item.key]),
                label: plainLabel(source.sourceName) + ' · ' + plainLabel(item.infoMapKey),
                value: discoverValue(item),
                clear: () =>
                  runChange(() => changeAggregateEntry(source, item.entry, item.defaultValue)),
              })),
          )}
        />
      ) : null}
    </>
  );

  return (
    <View style={styles.root}>
      <View style={[styles.toolbar, { paddingTop: theme.spacing.sm, minHeight: 56 }]}>
        <SourceIconButton
          symbol="chevron.left"
          size={20}
          label="返回书城搜索"
          onPress={() => {
            Keyboard.dismiss();
            sheet.reset();
            onOpenSearch();
          }}
        />
        <AppText variant="title1" accessibilityRole="header" style={styles.heading}>
          找书
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={'切换书源与合集，当前为' + sourceTitle}
          accessibilityState={{ disabled: changing }}
          disabled={changing}
          onPress={() => sheet.open('source')}
          style={({ pressed }) => [
            styles.sourceButton,
            { minHeight: theme.layout.minTouchTarget, opacity: changing || pressed ? 0.55 : 1 },
          ]}
        >
          <AppText
            variant="footnote"
            color="secondaryLabel"
            numberOfLines={1}
            style={styles.sourceName}
          >
            {sourceTitle}
          </AppText>
          <SymbolView name="chevron.down" size={12} tintColor={theme.colors.secondaryLabel} />
        </Pressable>
        {changing ? <Spinner size="small" color={theme.colors.secondaryLabel} /> : null}
        <SourceIconButton
          symbol="ellipsis"
          size={22}
          label="更多设置"
          onPress={panel === 'more' && sheet.visible ? closeSheet : () => sheet.open('more')}
          disabled={changing}
        />
      </View>
      {view === 'sets' ? categoryBar : null}
      <View style={styles.root}>{renderContent()}</View>

      {notice ? (
        <View
          pointerEvents="none"
          style={[
            styles.notice,
            {
              bottom: insets.bottom + theme.layout.tabBarHeight + theme.spacing.md,
              backgroundColor: theme.colors.label,
              borderRadius: theme.radius.md,
            },
          ]}
        >
          <AppText
            variant="footnote"
            style={{ color: theme.colors.background, textAlign: 'center' }}
            numberOfLines={2}
            accessibilityLiveRegion="polite"
          >
            {notice}
          </AppText>
        </View>
      ) : null}

      {panel ? (
        <DiscoverPanel
          sheet={sheet}
          compactHeight={
            panel === 'sort' && filters.sort ? 80 + 52 * filters.sort.options.length : undefined
          }
        >
          {renderSheet()}
        </DiscoverPanel>
      ) : null}

      {sourcePicker ? (
        <SourcePickerSheet
          title={sourcePicker.book.name}
          subtitle={`选择书源查看详情（共 ${sourcePicker.sources.length} 个来源）`}
          items={sourcePickerItems}
          onClose={() => setSourcePicker(null)}
        />
      ) : null}
      {customSetManagerOpen ? (
        <HomepageCustomSetManager
          sets={customSets}
          sourceNames={new Map(feed.sources.map((source) => [source.id, source.name]))}
          currentModule={currentCustomModule}
          onClose={() => setCustomSetManagerOpen(false)}
          onOpen={(id) => {
            setSelectedSetId(id);
            setView('sets');
            setCustomSetManagerOpen(false);
          }}
          onChanged={reloadCustomSets}
        />
      ) : null}
    </View>
  );
}

function LoadingView({ label }: { label: string }) {
  const theme = useAppTheme();

  return (
    <View
      style={{ paddingVertical: theme.spacing.xxxl, alignItems: 'center', gap: theme.spacing.sm }}
    >
      <Spinner color={theme.colors.secondaryLabel} />
      <AppText variant="footnote" color="secondaryLabel">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  heading: { fontSize: 25, letterSpacing: -0.8 },
  notice: {
    position: 'absolute',
    alignSelf: 'center',
    maxWidth: '90%',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  sourceName: { flexShrink: 1, fontWeight: '500' },
  sourceButton: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  result: { flex: 1, minWidth: 0 },
  tap: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
