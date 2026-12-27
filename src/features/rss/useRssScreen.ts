import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';

import {
  fetchRssArticles,
  readRssWebSorts,
  resolveRssSorts,
  resolveRssStartPage,
  type RssStartPage,
  type RssArticle,
  type RssSort,
} from '@/services/rss';
import { loadRssReadLinks } from '@/services/rssFavorites';
import type { RssSource } from '@/services/rssSources';
import { convertRssSourceToBook, findRssBookId } from '@/services/rssToBook';
import { sourceHasLogin } from '@/services/sourceLogin';
import { useRssSourcesStore } from '@/stores/rssSourcesStore';
import { getErrorMessage } from '@/utils/errors';
import { rssArticleRows } from './rssArticleRows';

/** 搜索和网页指定的文章列表都应跳过订阅源起始页。 */
async function resolveEntry(
  source: RssSource,
  searchKey: string,
  articlesFor: string,
  articleSort: string,
) {
  if (searchKey) return { page: null, sorts: [] };
  if (articlesFor === source.id) {
    return { page: null, sorts: readRssWebSorts(source, articleSort) };
  }
  return { page: await resolveRssStartPage(source), sorts: [] };
}

/** 订阅主页共享的源切换、文章请求、分页与转书操作。 */
export function useRssScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    articlesFor?: string;
    articleSort?: string;
    articleSearch?: string;
  }>();
  const articlesFor = typeof params?.articlesFor === 'string' ? params.articlesFor : '';
  const articleSort = typeof params?.articleSort === 'string' ? params.articleSort : '';
  const initialSearchKey =
    typeof params?.articleSearch === 'string' ? params.articleSearch.trim() : '';

  const sources = useRssSourcesStore((state) => state.sources);
  const sourcesLoaded = useRssSourcesStore((state) => state.loaded);
  const loadSources = useRssSourcesStore((state) => state.load);
  const loadError = useRssSourcesStore((state) => state.loadError);

  const [activeSourceId, setActiveSourceId] = useState<string | null>(articlesFor || null);
  const [start, setStart] = useState<{ source: RssSource; page: RssStartPage } | null>(null);
  const [reload, setReload] = useState(0);
  const [searchQuery, setSearchQuery] = useState(initialSearchKey);
  const [searchKey, setSearchKey] = useState(initialSearchKey);
  const returnFromLogin = useRef(false);
  const preloadOnScroll = useRef(false);
  const [articles, setArticles] = useState<RssArticle[]>([]);
  /** 搜索期间隐藏分类，退出搜索或切回订阅源时从新列表中找回原选择。 */
  const rememberedSorts = useRef(new Map<string, RssSort>());
  const [sortsState, setSortsState] = useState<{
    source: RssSource;
    list: RssSort[];
    selected: RssSort;
  } | null>(null);
  /** 当前文章列表属于哪个源，切换源时避免短暂显示上一个源的文章 */
  const [loadedSourceId, setLoadedSourceId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [readLinks, setReadLinks] = useState<Set<string>>(new Set());
  /** 订阅源是否已经转为书籍；sourceId 用于避免切源后沿用上一个源的按钮文案 */
  const [rssBook, setRssBook] = useState<{ sourceId: string; bookId: string | null } | null>(null);
  const [convertBusy, setConvertBusy] = useState(false);

  const pageRef = useRef(1);
  const nextPageRef = useRef<number | null>(null);
  const nextUrlRef = useRef<string | null>(null);
  const requestTokenRef = useRef(0);
  const requestAbortRef = useRef<AbortController | null>(null);
  /** articles 当前属于哪个源，用于切源时清空列表 */
  const articlesSourceRef = useRef<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void loadSources();
      if (returnFromLogin.current) {
        returnFromLogin.current = false;
        setReload((count) => count + 1);
      }
      void loadRssReadLinks().then(setReadLinks);
    }, [loadSources]),
  );

  const enabledSources = useMemo(() => sources.filter((source) => source.enabled), [sources]);

  const activeSource = useMemo(
    () =>
      enabledSources.find((source) => source.id === activeSourceId) ??
      (articlesFor && activeSourceId === articlesFor ? null : (enabledSources[0] ?? null)),
    [activeSourceId, articlesFor, enabledSources],
  );

  const startPage = !searchKey && start?.source === activeSource ? start.page : null;
  const hasLogin =
    activeSource &&
    sourceHasLogin(
      activeSource.loginUrl,
      activeSource.loginUi,
      activeSource.loginUrl,
      activeSource.jsLib,
    );
  const activeSorts = !searchKey && sortsState?.source === activeSource ? sortsState : null;
  const sorts = activeSorts?.list ?? [];
  const selectedSort = activeSorts?.selected ?? null;

  const activeSourceKey = activeSource?.id ?? null;
  const activeSourceUrl = activeSource?.sourceUrl ?? null;

  // 切换源后旧请求返回前，不展示上一个源的文章与错误
  const rows = useMemo(
    () =>
      rssArticleRows(
        loadedSourceId === activeSource?.id ? articles : [],
        activeSource?.articleStyle ?? 0,
      ),
    [activeSource, articles, loadedSourceId],
  );
  const visibleError = loadedSourceId === activeSource?.id ? error : null;
  const rssBookId = rssBook && rssBook.sourceId === activeSource?.id ? rssBook.bookId : null;

  const loadArticles = useCallback(
    async (source: RssSource, mode: 'refresh' | 'more', sort: RssSort | null, query = '') => {
      const token = requestTokenRef.current + 1;
      requestTokenRef.current = token;
      requestAbortRef.current?.abort();
      const controller = new AbortController();
      requestAbortRef.current = controller;

      preloadOnScroll.current = false;
      if (mode === 'refresh') {
        setLoadingMore(false);
        setRefreshing(true);
        setError(null);

        // 切换订阅源时先清空上一个源的文章，并让加载/错误状态归属新源；
        // 同一源下拉刷新时保留现有文章，刷新失败也仍可阅读。
        if (articlesSourceRef.current !== source.id) {
          articlesSourceRef.current = source.id;
          setArticles([]);
        }

        setLoadedSourceId(source.id);
      } else {
        setRefreshing(false);
        setLoadingMore(true);
        setError(null);
      }

      try {
        const page = mode === 'refresh' ? 1 : (nextPageRef.current ?? pageRef.current + 1);
        const result = await fetchRssArticles(source, {
          page,
          nextUrl: mode === 'refresh' ? null : nextUrlRef.current,
          sortName: sort?.name,
          sortUrl: sort?.url,
          searchKey: query,
          signal: controller.signal,
        });

        if (token !== requestTokenRef.current) {
          return;
        }

        pageRef.current = page;
        nextPageRef.current = result.nextPage;
        nextUrlRef.current = result.nextUrl;
        setHasMore(result.nextUrl !== null || result.nextPage !== null);
        setLoadedSourceId(source.id);
        setArticles((current) => {
          if (mode === 'refresh') {
            return result.articles;
          }

          const seen = new Set(current.map((article) => article.link));

          return [...current, ...result.articles.filter((article) => !seen.has(article.link))];
        });
      } catch (unknownError) {
        if (token === requestTokenRef.current && !controller.signal.aborted) {
          setError(getErrorMessage(unknownError));
        }
      } finally {
        // 只有最新请求才复位自己的指示器，避免旧请求关掉新请求的转圈
        if (token === requestTokenRef.current) {
          requestAbortRef.current = null;
          if (mode === 'refresh') {
            setRefreshing(false);
          } else {
            setLoadingMore(false);
          }
        }
      }
    },
    [],
  );

  // 下拉刷新与首次进入共用解析流程，原生刷新控件等请求结束后再收起。
  const loadSource = useCallback(async () => {
    const source = activeSource;
    const token = ++requestTokenRef.current;
    requestAbortRef.current?.abort();
    requestAbortRef.current = null;
    preloadOnScroll.current = false;
    pageRef.current = 1;
    nextPageRef.current = null;
    nextUrlRef.current = null;
    if (!source) return;

    const entry = await resolveEntry(source, searchKey, articlesFor, articleSort).catch(
      (err: unknown) => {
        if (token !== requestTokenRef.current) return;
        setStart(null);
        setSortsState(null);
        setLoadedSourceId(source.id);
        setArticles([]);
        setRefreshing(false);
        setLoadingMore(false);
        setHasMore(false);
        setError(getErrorMessage(err));
      },
    );
    if (!entry || token !== requestTokenRef.current) return;
    setHasMore(false);
    setLoadingMore(false);
    setError(null);
    setStart(entry.page ? { source, page: entry.page } : null);
    if (entry.page || searchKey) {
      setSortsState(null);
      if (searchKey) await loadArticles(source, 'refresh', null, searchKey);
      else setRefreshing(false);
      return;
    }

    // 分类脚本只在这里解析一次，结果供首次加载、刷新与加载更多复用
    setRefreshing(true);
    let list: RssSort[] = entry.sorts;
    try {
      if (!list.length) list = await resolveRssSorts(source);
    } catch {
      list = [];
    }
    if (token !== requestTokenRef.current) return;

    const safeList = list.length > 0 ? list : [{ name: '', url: source.sourceUrl }];
    const previous = rememberedSorts.current.get(source.id);
    const selected =
      safeList.find((sort) => sort.url === previous?.url && sort.name === previous.name) ??
      safeList[0];

    rememberedSorts.current.set(source.id, selected);
    setSortsState({ source, list: safeList, selected });
    await loadArticles(source, 'refresh', selected);
  }, [activeSource, articleSort, articlesFor, loadArticles, searchKey]);

  useEffect(() => {
    void loadSource();
    return () => {
      requestTokenRef.current += 1;
      requestAbortRef.current?.abort();
    };
  }, [loadSource, reload]);

  const selectSort = (sort: RssSort) => {
    if (!activeSorts) {
      return;
    }

    const { source } = activeSorts;
    rememberedSorts.current.set(source.id, sort);
    setSearchKey('');
    setSearchQuery('');
    setSortsState({ ...activeSorts, selected: sort });
    pageRef.current = 1;
    nextPageRef.current = null;
    nextUrlRef.current = null;
    setHasMore(false);
    setArticles([]);

    void loadArticles(source, 'refresh', sort, '');
  };

  const submitSearch = (value: string) => {
    if (!activeSource?.searchUrl.trim()) {
      return;
    }

    const normalized = value.trim();
    setSearchQuery(value);

    if (normalized === searchKey) {
      // 关键字未变化时主 effect 不会重跑；非空关键字需要主动重载，避免列表一直停在加载占位。
      if (searchKey) {
        setReload((count) => count + 1);
      }
      return;
    }

    setArticles([]);
    setLoadedSourceId(null);
    setHasMore(false);
    setSearchKey(normalized);
  };

  const updateSearchQuery = (value: string) => {
    setSearchQuery(value);

    if (!value.trim() && searchKey) {
      setArticles([]);
      setLoadedSourceId(null);
      setHasMore(false);
      setSearchKey('');
    }
  };

  const selectSource = (id: string) => {
    updateSearchQuery('');
    setActiveSourceId(id);
  };

  useEffect(() => {
    if (activeSourceKey === null || activeSourceUrl === null) {
      return;
    }

    let canceled = false;

    void findRssBookId(activeSourceUrl).then((id) => {
      if (!canceled) {
        setRssBook({ sourceId: activeSourceKey, bookId: id });
      }
    });

    return () => {
      canceled = true;
    };
  }, [activeSourceKey, activeSourceUrl]);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace('/(tabs)/profile');
  };

  const openArticle = useCallback(
    (article: Pick<RssArticle, 'link' | 'title' | 'pubDate'>) => {
      if (!activeSource) {
        return;
      }

      router.push({
        pathname: '/rss-article',
        params: {
          sourceId: activeSource.id,
          link: article.link,
          title: article.title,
          pubDate: article.pubDate ?? '',
        },
      });
    },
    [activeSource, router],
  );

  const handleConvert = async () => {
    if (!activeSource || convertBusy) {
      return;
    }

    // 列表还没加载出来时转书会拿着空数组建书，先让用户等列表就绪
    if (loadedSourceId !== activeSource.id) {
      Alert.alert('文章还没加载完', '请等列表加载完成后再转为书籍。');
      return;
    }

    // 当前源一篇都解析不到时不建书：0 章书在阅读器里只能一直转圈
    if (rows.length === 0) {
      Alert.alert('暂无可转文章', '当前订阅源没有解析到文章，请检查规则或下拉刷新后再试。');
      return;
    }

    const sourceId = activeSource.id;

    setConvertBusy(true);

    try {
      const result = await convertRssSourceToBook(
        activeSource,
        undefined,
        selectedSort ? { sortName: selectedSort.name, sortUrl: selectedSort.url } : undefined,
      );

      setRssBook({ sourceId, bookId: result.bookId });
      Alert.alert(
        result.created ? '已转为书籍' : '已同步',
        `本次新增 ${result.added} 章，共 ${result.total} 章。`,
        [
          { text: '留在这里' },
          {
            text: '打开书籍',
            onPress: () => router.push({ pathname: '/book/[id]', params: { id: result.bookId } }),
          },
        ],
      );
    } catch (unknownError) {
      Alert.alert('转换失败', getErrorMessage(unknownError));
    } finally {
      setConvertBusy(false);
    }
  };

  const openLogin =
    activeSource && hasLogin
      ? () => {
          returnFromLogin.current = true;
          router.push({
            pathname: '/source/login/[id]',
            params: { id: activeSource.id, kind: 'rss' },
          });
        }
      : undefined;
  const openFavorites = () => router.push('/rss-favorites');
  const openSources = () => router.push('/rss-sources');
  const sourceEmpty = loadError
    ? {
        title: '订阅源读取失败',
        description: loadError,
        actionLabel: '重试',
        onAction: () => {
          void loadSources();
        },
      }
    : sourcesLoaded
      ? {
          title: articlesFor ? '当前订阅源不可用' : '还没有启用的订阅源',
          description: articlesFor
            ? '请检查订阅源是否已删除或停用'
            : '添加 RSS/Atom 地址或导入 Legado 订阅源，就能在这里看文章',
          actionLabel: '管理订阅源',
          onAction: openSources,
        }
      : null;

  const refresh = async () => {
    if (!activeSource || refreshing) return;
    if (selectedSort || searchKey) {
      await loadArticles(activeSource, 'refresh', selectedSort, searchKey);
    } else {
      setRefreshing(true);
      setError(null);
      await loadSource();
    }
  };

  const loadMore = () => {
    if (
      !activeSource ||
      !hasMore ||
      !rows.length ||
      refreshing ||
      loadingMore ||
      requestAbortRef.current
    ) {
      return;
    }
    void loadArticles(activeSource, 'more', selectedSort, searchKey);
  };

  const beginScroll = () => {
    if (!requestAbortRef.current) preloadOnScroll.current = true;
  };

  const preloadMore = () => {
    if (activeSource?.preload && preloadOnScroll.current && !visibleError) {
      loadMore();
    }
  };

  return {
    goBack,
    openLogin,
    openFavorites,
    openSources,
    sourceEmpty,
    enabledSources,
    activeSource,
    selectSource,
    searchQuery,
    updateSearchQuery,
    submitSearch,
    sorts: sorts.length > 1 || sorts.some((sort) => sort.name.trim()) ? sorts : [],
    selectedSort,
    selectSort,
    startPage,
    reload,
    rows,
    readLinks,
    openArticle,
    refreshing,
    loadingMore: loadingMore && rows.length > 0,
    hasMore,
    visibleError,
    articleLoading: refreshing || loadedSourceId !== activeSource?.id,
    refresh,
    beginScroll,
    preloadMore,
    loadMore,
    convertBusy,
    convertLabel: rssBookId ? '同步新文章' : '转为书籍',
    handleConvert,
  };
}
