import { BottomSheet, RNHostView } from '@expo/ui';
import { Button, Host, Menu, Image as SwiftImage } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  contentShape,
  disabled as disabledModifier,
  font,
  frame,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { SegmentedControl, type SegmentOption } from '@/components/ui/SegmentedControl';
import type { Book } from '@/domain';
import { resolveOnlineBookType } from '@/engine/source/aggregateBook';
import { createLegadoBookContext, type SourceChapter } from '@/engine/source/legadoBook';
import { displayBookKind } from '@/engine/source/legadoBookFields';
import { validateLegadoBookType } from '@/engine/source/legadoConfig';
import { bookActionLabel, sourceBookKind } from '@/features/book/bookKind';
import { BookInfoEditModal } from '@/features/book/components/BookInfoEditModal';
import { BookDetailActionBar } from '@/features/book/components/BookDetailActionBar';
import { BookCatalog } from '@/features/book/components/BookCatalog';
import { BookDetailLayout, BookDetailTheme } from '@/features/book/components/BookDetailLayout';
import { BookSourceRow } from '@/features/book/components/BookSourceRow';
import { ChapterPreview, findPreviewChapterIndex } from '@/features/book/components/ChapterPreview';
import { BookDetailHero } from '@/features/book/components/BookDetailHero';
import { BookIntroduction } from '@/features/book/components/BookIntroduction';
import { RelatedBooks } from '@/features/book/components/RelatedBooks';
import { BookCover } from '@/features/bookshelf/components/BookCover';
import { SourceEmptyState } from '@/features/source/components/SourceEmptyState';
import { coverToneIndex } from '@/features/bookshelf/utils/coverTone';
import { BookstoreSearchField } from '@/features/bookstore/components/BookstoreSearchField';
import { computeTocScrollRuler } from '@/features/reader/utils/tocScrollRuler';
import { SourceIconButton } from '@/features/source/components/SourceIconButton';
import { getPreviewBook } from '@/features/source/previewBook';
import { useSourcePreview } from '@/features/source/useSourcePreview';
import {
  addOnlineBook,
  ensureOnlineBookCatalog,
  findShelfBookId,
  resolveOnlineIntro,
} from '@/services/onlineBook';
import { loadBookDetail } from '@/services/reader';
import { discardTemporaryBooks, loadBookOverview } from '@/services/bookshelf';
import {
  recordShelfBookRelocation,
  useBookshelfUpdateStore,
  useShelfBookId,
  useShelfBookUrl,
} from '@/stores/bookshelfUpdateStore';
import { useAppTheme } from '@/theme';
import { AppError, getErrorMessage } from '@/utils/errors';

/** 导航栏按钮的点击区域边长，即 iOS 要求的 44pt 最小触控尺寸 */
const CONTROL_SIZE = 44;
/** 图标字号，与系统导航栏按钮一致 */
const ICON_POINT_SIZE = 17;

type TocTab = 'catalog' | 'bookmarks' | 'highlights';
type BookAction = 'add' | 'addAndRead' | 'read';

const TOC_TAB_OPTIONS: readonly SegmentOption<TocTab>[] = [
  { value: 'catalog', label: '目录' },
  { value: 'bookmarks', label: '书签' },
  { value: 'highlights', label: '划线' },
];

/**
 * 书源书籍详情。
 *
 * 从搜索结果进入，先展示详情，打开目录、点击章节时分别按需获取目录与正文，
 * 用于验证 ruleBookInfo / ruleToc / ruleContent 的配置。
 */
export default function SourcePreviewScreen() {
  const params = useLocalSearchParams<{
    sourceId?: string;
    bookUrl?: string;
    title?: string;
    bookType?: string;
  }>();
  const bookType = validateLegadoBookType(Number(params.bookType));
  const sourceId = typeof params.sourceId === 'string' ? params.sourceId : '';
  const bookUrl = typeof params.bookUrl === 'string' ? params.bookUrl : '';
  const initialTitle = typeof params.title === 'string' ? params.title : '';

  return (
    <BookDetailTheme>
      <SourcePreviewPage
        key={JSON.stringify([sourceId, bookUrl, bookType])}
        sourceId={sourceId}
        bookUrl={bookUrl}
        bookType={bookType}
        initialTitle={initialTitle}
      />
    </BookDetailTheme>
  );
}

function SourcePreviewPage({
  sourceId,
  bookUrl,
  bookType: routeBookType,
  initialTitle,
}: {
  sourceId: string;
  bookUrl: string;
  bookType: number | null;
  initialTitle: string;
}) {
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const missingParams = !sourceId || !bookUrl;
  const [initialBook] = useState(() => getPreviewBook(sourceId, bookUrl, routeBookType));
  const [bookType] = useState(() =>
    resolveOnlineBookType(routeBookType ?? initialBook?.type, bookUrl),
  );
  const {
    resolvedType,
    summary: detail,
    preview,
    catalog: data,
    partial,
    catalogTask,
    notice,
    error,
    loadCatalog,
    retry,
    stop,
  } = useSourcePreview(sourceId, bookUrl, bookType);
  const bookKind = sourceBookKind(resolvedType, preview?.bookKind);
  const audio = bookKind === 'audio';

  // 暂存用户选中的章节本身，去重或反转后不能沿用临时序号。
  const [destination, setDestination] = useState<
    'catalog' | 'latest' | 'first' | SourceChapter | null
  >(null);
  const tocOpen = destination === 'catalog';
  const chapterDelay = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusedRef = useRef(false);
  const trialBookId = useRef<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      focusedRef.current = true;
      return () => {
        focusedRef.current = false;
        if (chapterDelay.current) clearTimeout(chapterDelay.current);
        setDestination(null);
      };
    }, []),
  );
  const [tocTab, setTocTab] = useState<TocTab>('catalog');
  const [tocKeyword, setTocKeyword] = useState('');
  const [pendingAction, setPendingAction] = useState<BookAction | null>(null);
  const adding = pendingAction !== null;
  const openingTrial = pendingAction === 'read';
  const addingRef = useRef(false);
  const [selectedShelf, setSelectedShelf] = useState<{ id: string; kind: typeof bookKind } | null>(
    null,
  );
  const shelfBookId = useShelfBookId(selectedShelf?.kind === bookKind ? selectedShelf.id : '');
  const shelfUrl = useShelfBookUrl(sourceId, bookUrl, bookKind);
  const shelfRefresh = useBookshelfUpdateStore((state) => state.refreshTick);
  const resolvedBookUrl = data?.finalBookUrl?.trim() || shelfUrl;
  /** 已加入书架的书籍记录；编辑信息与展示同步以本地书籍为准 */
  const [shelfBook, setShelfBook] = useState<Book | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  /** 已在书架的书：按章节地址记录哪些章节本地已有正文缓存 */
  const [cachedChapterUrls, setCachedChapterUrls] = useState<Set<string>>(new Set());
  /** 目录列表的内容与视口高度，用于计算滚动条滑块长度（变化很少，才放进 state） */
  const [tocContentHeight, setTocContentHeight] = useState(0);
  const [tocViewportHeight, setTocViewportHeight] = useState(0);
  /** 列表滚动位置，交给 Animated 原生驱动滚动条，避免逐帧 setState */
  const [tocScrollY] = useState(() => new Animated.Value(0));
  const tocOffsetRef = useRef(0);
  const tocListRef = useRef<FlatList<SourceChapter>>(null);
  /** 拖动滚动条起点的列表偏移与手指位置 */
  const tocDragStartRef = useRef({ offset: 0, pageY: 0 });
  const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null);
  /** 已复制的下载地址，用于给出一行轻量反馈 */
  const [copiedDownloadUrl, setCopiedDownloadUrl] = useState<string | null>(null);

  const refreshShelfBook = useCallback(async (bookId: string) => {
    try {
      const overview = await loadBookOverview(bookId);
      return overview.book;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (!shelfBookId) return;
    let active = true;
    void refreshShelfBook(shelfBookId).then((book) => {
      if (active) setShelfBook(book);
    });
    return () => {
      active = false;
    };
  }, [refreshShelfBook, shelfBookId]);

  useFocusEffect(
    useCallback(() => {
      if (missingParams || shelfBookId) return;
      let active = true;
      // 书架已更新时，丢弃上一轮异步查询返回的旧记录。
      const isCurrent = () =>
        active && shelfRefresh === useBookshelfUpdateStore.getState().refreshTick;

      const checkShelf = async () => {
        // 试读期间可能重新解析了书址。仅在确认加入后发布新地址和书架 ID。
        if (trialBookId.current) {
          const book = await refreshShelfBook(trialBookId.current);
          if (!isCurrent()) return;
          trialBookId.current = null;
          if (book && !book.isTemporary && book.sourceId === sourceId && book.originUrl) {
            const kind = sourceBookKind(book.sourceType);
            recordShelfBookRelocation(sourceId, bookUrl, book.originUrl, book.id, kind);
            setSelectedShelf({ id: book.id, kind });
            return;
          }
        }
        if (!resolvedType && !preview) return;
        const id = await findShelfBookId(sourceId, bookUrl, bookKind, resolvedBookUrl);
        if (isCurrent() && id) setSelectedShelf({ id, kind: bookKind });
      };
      void checkShelf();
      return () => {
        active = false;
      };
    }, [
      bookKind,
      bookUrl,
      missingParams,
      preview,
      refreshShelfBook,
      resolvedBookUrl,
      resolvedType,
      shelfBookId,
      shelfRefresh,
      sourceId,
    ]),
  );

  useEffect(() => {
    if (!shelfBookId || !catalogTask) return;
    let active = true;
    // 已加架的书可直接复用预览请求。取消或失败时保留书籍，下次阅读可重试。
    void ensureOnlineBookCatalog(shelfBookId, catalogTask).catch((reason: unknown) => {
      if (active && reason instanceof AppError && reason.code === 'VALIDATION_FAILED') {
        Alert.alert('未合并书籍', reason.message);
      }
    });
    return () => {
      active = false;
    };
  }, [catalogTask, shelfBookId]);

  /** 目录抽屉：打开时刷新书架缓存状态；滚动位置由 Animated 监听回写，供拖动使用 */
  useEffect(() => {
    const id = tocScrollY.addListener(({ value }) => {
      tocOffsetRef.current = value;
    });

    return () => {
      tocScrollY.removeListener(id);
    };
  }, [tocScrollY]);

  /**
   * 打开目录时读取书架里这本书的缓存状态：
   * 章节地址一致的章节如果已有正文缓存，列表右侧显示下载图标。
   */
  useEffect(() => {
    // 音频正文缓存只保存播放地址，不能据此标记为已下载。
    if (audio || !tocOpen || !data || !shelfBookId) {
      return;
    }

    let active = true;

    loadBookDetail(shelfBookId)
      .then((session) => {
        if (!active) {
          return;
        }

        const urls = new Set<string>();

        session.chapters.forEach((chapter) => {
          if (chapter.isCached && chapter.url) {
            urls.add(chapter.url);
          }
        });

        setCachedChapterUrls(urls);
      })
      .catch(() => {
        if (active) {
          setCachedChapterUrls(new Set());
        }
      });

    return () => {
      active = false;
    };
  }, [audio, data, shelfBookId, tocOpen]);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace('/(tabs)/sources');
  };

  // 抽屉的原生关闭回调可能晚于章节弹层的打开。
  const closeToc = () => setDestination((current) => (current === 'catalog' ? null : current));

  /** 文件书源没有章节目录，复制下载地址是 App 内唯一可用的操作 */
  const handleCopyDownloadUrl = useCallback((url: string) => {
    void Clipboard.setStringAsync(url)
      .then(() => {
        setCopiedDownloadUrl(url);
        // 只做短暂反馈：多条地址常驻对勾会让用户分不清哪条刚复制过
        setTimeout(() => {
          setCopiedDownloadUrl((current) => (current === url ? null : current));
        }, 1600);
      })
      .catch(() => undefined);
  }, []);

  const currentCatalog = data ?? partial;
  const parsing = !!notice && !!catalogTask && !data;
  const chapters = useMemo(() => currentCatalog?.chapters ?? [], [currentCatalog]);
  const readable = useMemo(() => chapters.filter((chapter) => !chapter.isVolume), [chapters]);
  const chapterCount = readable.length;
  const lastChapter = data ? readable[chapterCount - 1] : null;
  const selectedIndex = useMemo(() => {
    if (!destination || destination === 'catalog') return null;
    if (destination === 'latest') return data ? chapterCount - 1 : null;
    if (destination === 'first') return data || (partial && !partial.reverse) ? 0 : null;
    return findPreviewChapterIndex(readable, destination);
  }, [chapterCount, data, destination, partial, readable]);
  const relatedBook = useMemo(
    () =>
      preview &&
      createLegadoBookContext({
        ...preview.detail,
        type: resolvedType ?? undefined,
        bookUrl: resolvedBookUrl,
        latestChapterTitle: preview.detail.lastChapter,
        totalChapterNum: data ? chapterCount : undefined,
      }),
    [resolvedBookUrl, data, preview, chapterCount, resolvedType],
  );
  /** 文件书源只有下载链接、没有章节目录，加入书架必然失败，入口要禁用并说明原因 */
  const isFileSource = preview?.bookKind === 'file';
  const isMedia = preview && !isFileSource && bookKind !== 'text';
  const canPreviewChapter = bookKind === 'text' || audio;
  const boundShelfBook =
    shelfBook?.id === shelfBookId &&
    shelfBook.sourceId === sourceId &&
    (shelfBook.originUrl === bookUrl || shelfBook.originUrl === resolvedBookUrl)
      ? shelfBook
      : null;
  const displayTitle = boundShelfBook
    ? boundShelfBook.title
    : detail?.name || initialTitle || '未命名书籍';
  const displayAuthor = boundShelfBook
    ? boundShelfBook.author
    : (detail?.author ?? initialBook?.author ?? null);
  const coverUrl = boundShelfBook
    ? boundShelfBook.coverUrl
    : (detail?.coverUrl ?? initialBook?.coverUrl ?? null);
  const {
    intro: displayIntro,
    sourceSummary,
    introEdited,
  } = boundShelfBook
    ? resolveOnlineIntro(boundShelfBook, detail)
    : {
        intro: detail?.intro ?? initialBook?.intro ?? null,
        sourceSummary: detail?.sourceSummary,
        introEdited: false,
      };
  const serialStatus = detail?.serialStatus ?? boundShelfBook?.serialStatus;
  const sourceTime =
    detail?.updateTime?.trim() ||
    initialBook?.updateTime?.trim() ||
    boundShelfBook?.sourceUpdateTime;
  const kind = detail?.kind?.trim() || initialBook?.kind?.trim() || boundShelfBook?.kind;
  const displayKind = displayBookKind(kind, serialStatus, sourceTime, audio);
  const wordCount = detail?.wordCount?.trim() || initialBook?.wordCount?.trim() || null;
  const sourceChapter = detail?.lastChapter?.trim() || initialBook?.latestChapter?.trim() || null;
  /** 文件书源的下载地址：解析阶段已去重并绝对化，直接原样展示 */
  const downloadUrls = isFileSource ? preview.detail.downloadUrls : [];

  const handleBookAction = async (action: BookAction = 'add') => {
    if (addingRef.current || shelfBookId || !preview || isFileSource) {
      return;
    }

    addingRef.current = true;
    setPendingAction(action);
    // 解析过程中改点加架，不要在入架提示或正式阅读器上方再弹出正文。
    if (destination !== 'catalog') setDestination(null);

    try {
      const shelfDetail = {
        ...(data ?? preview).detail,
        type: resolvedType ?? undefined,
        author: displayAuthor,
        coverUrl,
        intro: displayIntro,
        sourceSummary,
        kind: kind ?? null,
        updateTime: sourceTime ?? null,
        wordCount,
        lastChapter: sourceChapter,
      };
      const result = await addOnlineBook({
        sourceId,
        bookUrl,
        title: displayTitle,
        temporary: action === 'read',
        ...(data ? { catalog: { ...data, detail: shelfDetail } } : { summary: shelfDetail }),
      });

      if (action === 'read' && !result.existed) {
        if (!focusedRef.current) {
          await discardTemporaryBooks({ bookId: result.bookId });
          return;
        }
        trialBookId.current = result.bookId;
        if (!data && catalogTask) {
          // 在导航前交给阅读器复用，加载失败由阅读器提供重试入口。
          void ensureOnlineBookCatalog(result.bookId, catalogTask).catch(() => undefined);
        }
        try {
          router.push({ pathname: '/reader/[id]', params: { id: result.bookId, temporary: '1' } });
        } catch (error) {
          trialBookId.current = null;
          await discardTemporaryBooks({ bookId: result.bookId });
          throw error;
        }
        return;
      }

      setSelectedShelf({ id: result.bookId, kind: bookKind });
      if (action !== 'add') {
        router.push({ pathname: '/reader/[id]', params: { id: result.bookId } });
        return;
      }

      Alert.alert(
        result.existed ? '已在书架' : '已加入书架',
        result.existed
          ? '这本书已经在书架中。'
          : result.chapterCount > 0
            ? `已保存 ${result.chapterCount} 章目录，打开后按需加载${audio ? '音频' : '正文'}。`
            : catalogTask
              ? '已保存书籍信息，正在加载目录。'
              : '已保存书籍信息，首次打开时会加载章节列表。',
        [
          { text: '留在本页', style: 'cancel' },
          {
            text: bookActionLabel(audio, false),
            onPress: () => {
              closeToc();
              router.push({ pathname: '/reader/[id]', params: { id: result.bookId } });
            },
          },
        ],
      );
    } catch (addError) {
      if (focusedRef.current) {
        Alert.alert(
          action === 'read' ? '打开阅读器失败' : '加入书架失败',
          getErrorMessage(addError),
        );
      }
    } finally {
      addingRef.current = false;
      setPendingAction(null);
    }
  };

  const handleSwitchSource = () => {
    if (shelfBookId) {
      router.push({
        pathname: '/book/switch-source',
        params: { bookId: shelfBookId, from: 'preview' },
      });
      return;
    }

    router.push({
      pathname: '/source/switch',
      params: {
        sourceId,
        bookUrl,
        title: displayTitle,
        author: displayAuthor ?? '',
        bookKind: preview || resolvedType ? bookKind : undefined,
      },
    });
  };

  const handleEditInfo = () => {
    if (!shelfBookId) {
      Alert.alert('先加入书架', '编辑书籍信息需要先把这本书加入书架。', [
        { text: '取消', style: 'cancel' },
        {
          text: '加入书架',
          onPress: () => {
            void handleBookAction();
          },
        },
      ]);
      return;
    }

    if (!boundShelfBook) {
      Alert.alert('正在读取书籍信息', '请稍候再试。');
      return;
    }

    setEditOpen(true);
  };

  /** 目录抽屉内按章节名过滤；分卷标题不参与搜索，避免干扰匹配。 */
  const chapterKeyword = tocKeyword.trim().toLowerCase();
  const tocChapters = useMemo(
    () =>
      chapterKeyword
        ? chapters.filter(
            (chapter) => !chapter.isVolume && chapter.name.toLowerCase().includes(chapterKeyword),
          )
        : chapters,
    [chapters, chapterKeyword],
  );

  const chapterOrdinals = useMemo(
    () => new Map(readable.map((chapter, index) => [chapter, index + 1])),
    [readable],
  );

  /** iOS 先收起目录抽屉再弹出正文。 */
  const handleChapterPress = (chapter: SourceChapter) => {
    if (!chapterOrdinals.has(chapter)) return;
    closeToc();
    if (chapterDelay.current) clearTimeout(chapterDelay.current);
    chapterDelay.current = setTimeout(() => setDestination(chapter), 260);
  };

  /** 右侧滚动条：滑块长度按内容比例换算，位置由 Animated 原生驱动 */
  const tocRuler = computeTocScrollRuler(tocContentHeight, tocViewportHeight);
  const showTocScrollbar = tocRuler.range > 2 && tocRuler.thumb > 0;
  const tocThumbTranslate = tocScrollY.interpolate({
    inputRange: [0, Math.max(tocRuler.range, 1)],
    outputRange: [0, tocRuler.maxTop],
    extrapolate: 'clamp',
  });

  /** 拖动滚动条：手指位移按轨道比例换算成列表偏移 */
  const dragTocThumb = (pageY: number) => {
    const { range, maxTop } = tocRuler;

    if (range <= 0 || maxTop <= 0) {
      return;
    }

    const dy = pageY - tocDragStartRef.current.pageY;
    const nextOffset = Math.min(
      Math.max(tocDragStartRef.current.offset + (dy / maxTop) * range, 0),
      range,
    );

    tocListRef.current?.scrollToOffset({ offset: nextOffset, animated: false });
  };

  const canBrowse = !!preview && (!notice || parsing) && !isFileSource && !adding;
  const browse = (target: 'catalog' | 'latest' | 'first') => {
    if (!canBrowse) return;
    setDestination(target);
    if (!data && !parsing) loadCatalog();
  };
  const openToc = () => {
    setTocKeyword('');
    setTocTab('catalog');
    browse('catalog');
  };
  const read = () => {
    if (addingRef.current) return;
    if (shelfBookId) {
      setDestination(null);
      router.push({ pathname: '/reader/[id]', params: { id: shelfBookId } });
    } else if (isMedia) {
      // 媒体书籍的「加入并阅读」仍进入正式阅读器，目录中的试听独立于加架。
      void handleBookAction('addAndRead');
    } else {
      // 普通文本也进入正式阅读器，返回时再让用户决定是否保留到书架。
      void handleBookAction('read');
    }
  };
  const count = data ? chapterCount : boundShelfBook?.totalChapters || null;
  const loadingChapter = !!notice && (destination === 'first' || destination === 'latest');
  const actions =
    !missingParams && (!isFileSource || shelfBookId) ? (
      <BookDetailActionBar
        audio={audio}
        label={
          shelfBookId
            ? bookActionLabel(audio, !audio || !!boundShelfBook?.lastReadAt)
            : loadingChapter
              ? '正在加载目录'
              : audio
                ? '加入并听书'
                : isMedia
                  ? '加入并阅读'
                  : '开始阅读'
        }
        onRead={read}
        disabled={adding || (!shelfBookId && !canBrowse)}
        busy={shelfBookId ? adding : loadingChapter || openingTrial}
        secondary={
          isFileSource
            ? undefined
            : shelfBookId
              ? {
                  kind: 'catalog',
                  label: '目录',
                  onPress: openToc,
                  disabled: !canBrowse,
                }
              : {
                  kind: 'shelf',
                  label: adding && !openingTrial ? '正在加架' : '加入书架',
                  onPress: () => void handleBookAction(),
                  busy: adding && !openingTrial,
                  disabled: !preview || adding,
                }
        }
      />
    ) : null;

  return (
    <>
      <BookDetailLayout
        actions={actions}
        onBack={goBack}
        right={
          !missingParams ? (
            <PreviewHeaderActions
              onOpenToc={canBrowse ? openToc : undefined}
              onSwitchSource={handleSwitchSource}
              onEditInfo={shelfBookId || (preview && !isFileSource) ? handleEditInfo : undefined}
            />
          ) : null
        }
      >
        {missingParams ? (
          <SourceEmptyState
            symbol="exclamationmark.triangle"
            title="缺少参数"
            description="请从书源测试的搜索结果进入预览"
          />
        ) : (
          <>
            <BookDetailHero
              category={preview || resolvedType ? bookKind : undefined}
              title={displayTitle}
              author={displayAuthor}
              coverUrl={coverUrl}
              toneKey={bookUrl}
              kind={displayKind}
              serialStatus={serialStatus}
              chapterCount={isFileSource ? null : count}
              wordCount={wordCount ?? boundShelfBook?.wordCount}
            />
            <BookSourceRow
              sourceId={sourceId}
              bookUrl={resolvedBookUrl}
              originalUrl={bookUrl}
              onSwitch={handleSwitchSource}
            />

            {error || notice ? (
              <View style={styles.request}>
                {notice ? <ActivityIndicator color={theme.colors.accent} /> : null}
                <AppText variant="footnote" color="secondaryLabel" style={{ flex: 1 }}>
                  {error ?? notice}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  onPress={error ? retry : stop}
                  style={({ pressed }) => ({
                    minHeight: 44,
                    justifyContent: 'center',
                    opacity: pressed ? 0.55 : 1,
                  })}
                >
                  <AppText variant="subheadline" color="accent">
                    {error ? '重新加载' : '停止加载'}
                  </AppText>
                </Pressable>
              </View>
            ) : null}

            {isFileSource && !shelfBookId ? (
              <View style={{ marginTop: theme.spacing.sm }}>
                <AppText
                  variant="footnote"
                  color="secondaryLabel"
                  style={{ marginLeft: theme.spacing.xs }}
                >
                  文件书源只提供下载链接，当前版本尚未支持下载到书架
                </AppText>

                {downloadUrls.length > 0 ? (
                  <Card padded={false} style={{ marginTop: theme.spacing.md }}>
                    <View
                      style={[
                        styles.downloadHeader,
                        {
                          paddingHorizontal: theme.layout.cardPadding,
                          paddingTop: theme.spacing.md,
                        },
                      ]}
                    >
                      <AppText variant="headline">下载地址</AppText>
                      <AppText variant="footnote" color="tertiaryLabel">
                        长按地址可复制
                      </AppText>
                    </View>

                    {downloadUrls.map((url, index) => (
                      <View
                        key={`${index}-${url}`}
                        style={[
                          styles.downloadRow,
                          {
                            paddingHorizontal: theme.layout.cardPadding,
                            borderTopColor: theme.colors.separator,
                            borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                          },
                        ]}
                      >
                        <AppText
                          variant="footnote"
                          color="secondaryLabel"
                          numberOfLines={1}
                          ellipsizeMode="middle"
                          style={styles.downloadUrl}
                          selectable
                          onLongPress={() => handleCopyDownloadUrl(url)}
                        >
                          {url}
                        </AppText>

                        <SourceIconButton
                          symbol={copiedDownloadUrl === url ? 'checkmark' : 'doc.on.doc'}
                          label={copiedDownloadUrl === url ? '已复制下载地址' : '复制下载地址'}
                          size={15}
                          tintColor={theme.colors.accent}
                          boxSize={36}
                          onPress={() => handleCopyDownloadUrl(url)}
                        />
                      </View>
                    ))}
                  </Card>
                ) : null}
              </View>
            ) : null}

            {displayIntro || preview ? (
              <BookIntroduction
                sourceId={sourceId}
                intro={displayIntro}
                localIntro={introEdited === true}
                sourceSummary={sourceSummary}
              >
                {preview && !isFileSource ? (
                  <BookCatalog
                    first={audio ? '试听第一章' : undefined}
                    onFirst={canBrowse && audio ? () => browse('first') : undefined}
                    count={count}
                    action={parsing ? `已解析 ${chapterCount} 章` : notice ? '加载中…' : undefined}
                    onOpen={canBrowse ? openToc : undefined}
                    latest={
                      lastChapter?.name.trim() ||
                      sourceChapter ||
                      boundShelfBook?.latestChapterTitle
                    }
                    updateTime={lastChapter?.updateTime?.trim() || sourceTime}
                    onLatest={canBrowse && canPreviewChapter ? () => browse('latest') : undefined}
                  />
                ) : null}
              </BookIntroduction>
            ) : null}
            {relatedBook ? <RelatedBooks sourceId={sourceId} book={relatedBook} /> : null}
          </>
        )}
      </BookDetailLayout>

      <BottomSheet
        isPresented={tocOpen && (!!data || parsing)}
        onDismiss={closeToc}
        containerColor={theme.colors.surface}
        contentPadding={{ top: 16, bottom: 0 }}
      >
        <RNHostView matchContents={{ vertical: true }}>
          <View
            style={{
              height: Math.min(windowHeight * 0.9, 880),
              paddingBottom: insets.bottom,
              backgroundColor: theme.colors.surface,
            }}
          >
            <View style={[styles.sheetHeader, { borderBottomColor: theme.colors.separator }]}>
              <AppText variant="headline">{audio ? '试听目录' : '目录'}</AppText>

              <View style={styles.sheetHeaderSpacer} />

              <View style={[styles.sheetHeaderActions, { gap: theme.spacing.xs }]}>
                <Host matchContents colorScheme={theme.scheme}>
                  <Menu
                    label={
                      <SwiftImage
                        systemName="ellipsis"
                        color={theme.colors.secondaryLabel}
                        modifiers={[
                          font({ size: 16, weight: 'semibold' }),
                          frame({ width: 36, height: 36 }),
                          contentShape(shapes.circle()),
                        ]}
                      />
                    }
                    modifiers={[accessibilityLabel('更多操作')]}
                  >
                    <Button
                      label="重新加载详情与目录"
                      systemImage="arrow.clockwise"
                      onPress={() => {
                        closeToc();
                        retry();
                      }}
                    />
                    <Button
                      label={
                        shelfBookId
                          ? bookActionLabel(audio, audio && !!boundShelfBook?.lastReadAt)
                          : isFileSource
                            ? '文件书源暂不可加入书架'
                            : adding && !openingTrial
                              ? '正在加入书架'
                              : '加入书架'
                      }
                      systemImage={shelfBookId ? (audio ? 'headphones' : 'book') : 'plus'}
                      modifiers={[disabledModifier(adding || (!shelfBookId && isFileSource))]}
                      onPress={() => {
                        if (shelfBookId) {
                          void read();
                          return;
                        }

                        if (isFileSource) {
                          return;
                        }

                        void handleBookAction();
                      }}
                    />
                  </Menu>
                </Host>

                <SourceIconButton
                  symbol="xmark"
                  label="关闭目录"
                  size={14}
                  weight="semibold"
                  tintColor={theme.colors.secondaryLabel}
                  onPress={closeToc}
                  boxSize={36}
                />
              </View>
            </View>

            <View
              style={[
                styles.tocBook,
                {
                  paddingHorizontal: theme.layout.cardPadding,
                  borderBottomColor: theme.colors.separator,
                },
              ]}
            >
              <View style={styles.tocBookRow}>
                {coverUrl && coverUrl !== failedCoverUrl ? (
                  <Image
                    source={{ uri: coverUrl }}
                    style={[styles.tocCover, { borderRadius: theme.radius.xs }]}
                    contentFit="cover"
                    transition={150}
                    onError={() => setFailedCoverUrl(coverUrl)}
                  />
                ) : (
                  <BookCover
                    title={displayTitle}
                    author={displayAuthor ?? undefined}
                    toneIndex={coverToneIndex(bookUrl, theme.coverTones.length)}
                    width={64}
                    height={88}
                    borderRadius={theme.radius.xs}
                  />
                )}

                <View style={styles.tocBookInfo}>
                  <AppText variant="headline" numberOfLines={2}>
                    {displayTitle}
                  </AppText>

                  <AppText
                    variant="footnote"
                    color="secondaryLabel"
                    numberOfLines={1}
                    style={{ marginTop: theme.spacing.xs }}
                  >
                    {[displayAuthor, displayKind].filter((value) => Boolean(value)).join(' · ') ||
                      '未知作者'}
                  </AppText>
                </View>
              </View>
            </View>

            {!audio ? (
              <View
                style={{
                  paddingHorizontal: theme.layout.cardPadding,
                  paddingTop: theme.spacing.md,
                }}
              >
                <SegmentedControl options={TOC_TAB_OPTIONS} value={tocTab} onChange={setTocTab} />
              </View>
            ) : null}

            {audio || tocTab === 'catalog' ? (
              <>
                <View
                  style={{
                    paddingHorizontal: theme.layout.cardPadding,
                    paddingTop: theme.spacing.md,
                    gap: theme.spacing.sm,
                  }}
                >
                  <BookstoreSearchField
                    value={tocKeyword}
                    placeholder="搜索章节名"
                    onChangeText={setTocKeyword}
                    accessibilityLabel="搜索章节名"
                  />

                  <AppText variant="caption1" color="tertiaryLabel">
                    {chapterKeyword ? `匹配 ${tocChapters.length} 章 / ` : ''}
                    {parsing ? `已解析 ${chapterCount} 章，继续加载中…` : `共 ${chapterCount} 章`}
                  </AppText>
                </View>

                {parsing && !chapterCount ? (
                  <ActivityIndicator color={theme.colors.accent} />
                ) : tocChapters.length === 0 ? (
                  <SourceEmptyState
                    symbol="list.bullet"
                    title={chapterKeyword ? '没有匹配的章节' : '没有解析到章节'}
                    description={
                      chapterKeyword ? '换个关键词试试' : '书源目录规则没有返回章节，详情仍可查看'
                    }
                  />
                ) : (
                  <View style={styles.tocListWrap}>
                    <FlatList
                      ref={tocListRef}
                      data={tocChapters}
                      keyboardShouldPersistTaps="handled"
                      keyExtractor={(chapter, index) => `${chapter.url}-${index}`}
                      style={{ flex: 1 }}
                      scrollEventThrottle={16}
                      onScroll={Animated.event(
                        [{ nativeEvent: { contentOffset: { y: tocScrollY } } }],
                        { useNativeDriver: false },
                      )}
                      onContentSizeChange={(_, height) => {
                        setTocContentHeight((previous) =>
                          previous === height ? previous : height,
                        );
                      }}
                      onLayout={(event) => {
                        const { height } = event.nativeEvent.layout;

                        setTocViewportHeight((previous) =>
                          previous === height ? previous : height,
                        );
                      }}
                      contentContainerStyle={{
                        marginHorizontal: theme.layout.cardPadding,
                        marginTop: theme.spacing.md,
                        marginBottom: theme.spacing.md,
                      }}
                      showsVerticalScrollIndicator={false}
                      renderItem={({ item: chapter, index }) => {
                        const last = index === tocChapters.length - 1;

                        if (chapter.isVolume) {
                          return (
                            <View
                              style={[
                                styles.tocVolumeRow,
                                {
                                  borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
                                  borderBottomColor: theme.colors.separator,
                                  backgroundColor: theme.colors.fill,
                                },
                              ]}
                            >
                              <AppText
                                variant="caption1"
                                color="secondaryLabel"
                                style={{ fontWeight: '600' }}
                              >
                                {chapter.name}
                              </AppText>
                            </View>
                          );
                        }

                        return (
                          <Pressable
                            disabled={!canPreviewChapter && parsing}
                            onPress={() => handleChapterPress(chapter)}
                            accessibilityRole="button"
                            accessibilityLabel={`${audio ? '试听' : '预览'}章节 ${chapter.name}`}
                            style={({ pressed }) => [
                              styles.tocRow,
                              {
                                borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
                                borderBottomColor: theme.colors.separator,
                                backgroundColor: pressed ? theme.colors.fill : 'transparent',
                              },
                            ]}
                          >
                            <View style={styles.tocRowText}>
                              <AppText variant="subheadline" numberOfLines={1}>
                                {chapter.name}
                              </AppText>

                              <AppText
                                variant="caption1"
                                color="secondaryLabel"
                                numberOfLines={1}
                                style={{ marginTop: 2 }}
                              >
                                {[
                                  `第 ${chapterOrdinals.get(chapter) ?? 0} 章`,
                                  chapter.volume,
                                  chapter.updateTime,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </AppText>
                            </View>

                            {!audio &&
                            shelfBookId &&
                            chapter.url &&
                            cachedChapterUrls.has(chapter.url) ? (
                              <SymbolView
                                name="checkmark.circle.fill"
                                size={16}
                                tintColor={theme.colors.tertiaryLabel}
                              />
                            ) : null}
                          </Pressable>
                        );
                      }}
                    />

                    {showTocScrollbar ? (
                      <View
                        pointerEvents="box-none"
                        style={[styles.tocScrollbar, { backgroundColor: theme.colors.fill }]}
                      >
                        <Animated.View
                          onStartShouldSetResponder={() => true}
                          onMoveShouldSetResponder={() => true}
                          onResponderTerminationRequest={() => false}
                          onResponderGrant={(event) => {
                            tocDragStartRef.current = {
                              offset: tocOffsetRef.current,
                              pageY: event.nativeEvent.pageY,
                            };
                          }}
                          onResponderMove={(event) => {
                            dragTocThumb(event.nativeEvent.pageY);
                          }}
                          hitSlop={{ top: 10, bottom: 10, left: 14, right: 14 }}
                          style={[
                            styles.tocScrollbarThumb,
                            {
                              height: tocRuler.thumb,
                              transform: [{ translateY: tocThumbTranslate }],
                              backgroundColor: theme.colors.tertiaryLabel,
                            },
                          ]}
                        />
                      </View>
                    ) : null}
                  </View>
                )}
              </>
            ) : tocTab === 'bookmarks' ? (
              <SourceEmptyState
                symbol="bookmark"
                title="还没有书签"
                description="加入书架后，在阅读器里点右上角书签图标即可添加"
              />
            ) : (
              <SourceEmptyState
                symbol="highlighter"
                title="还没有划线"
                description="加入书架后，长按正文选中文字即可划线"
              />
            )}
          </View>
        </RNHostView>
      </BottomSheet>

      {currentCatalog && selectedIndex !== null && selectedIndex >= 0 ? (
        <ChapterPreview
          sourceId={sourceId}
          bookUrl={currentCatalog.finalBookUrl?.trim() || resolvedBookUrl}
          bookType={resolvedType}
          catalog={currentCatalog}
          parsing={parsing}
          onShow={destination === 'first' ? () => setDestination(readable[0]) : undefined}
          onReloadCatalog={
            data
              ? () => {
                  setDestination(readable[selectedIndex]);
                  loadCatalog();
                }
              : undefined
          }
          onAdd={!shelfBookId && !adding ? () => void handleBookAction() : undefined}
          chapters={readable}
          index={selectedIndex}
          onSelect={(index) => setDestination(readable[index])}
          onClose={() => setDestination(null)}
        />
      ) : null}

      {editOpen && shelfBookId && boundShelfBook ? (
        <BookInfoEditModal
          bookId={shelfBookId}
          book={boundShelfBook}
          onClose={() => setEditOpen(false)}
          onSaved={async () => setShelfBook(await refreshShelfBook(shelfBookId))}
        />
      ) : null}
    </>
  );
}

interface PreviewHeaderActionsProps {
  onOpenToc?: () => void;
  onSwitchSource: () => void;
  onEditInfo?: () => void;
}

/** 书籍详情右上角的菜单：目录、换源、编辑信息 */
function PreviewHeaderActions({
  onOpenToc,
  onSwitchSource,
  onEditInfo,
}: PreviewHeaderActionsProps) {
  const theme = useAppTheme();

  return (
    <Host matchContents colorScheme={theme.scheme}>
      <Menu
        label={
          <SwiftImage
            systemName="ellipsis"
            color={theme.colors.label}
            modifiers={[
              font({ size: ICON_POINT_SIZE, weight: 'medium' }),
              frame({ width: CONTROL_SIZE, height: CONTROL_SIZE }),
              contentShape(shapes.rectangle()),
            ]}
          />
        }
        modifiers={[accessibilityLabel('更多操作')]}
      >
        {onOpenToc ? <Button label="目录" systemImage="list.bullet" onPress={onOpenToc} /> : null}
        <Button label="换源" systemImage="arrow.triangle.2.circlepath" onPress={onSwitchSource} />
        {onEditInfo ? <Button label="编辑信息" systemImage="pencil" onPress={onEditInfo} /> : null}
      </Menu>
    </Host>
  );
}

const styles = StyleSheet.create({
  request: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  downloadHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
    gap: 12,
  },
  downloadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    gap: 8,
  },
  downloadUrl: {
    flex: 1,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sheetHeaderSpacer: {
    flex: 1,
  },
  sheetHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tocBook: {
    paddingTop: 12,
    paddingBottom: 12,
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tocBookRow: {
    flexDirection: 'row',
    gap: 12,
  },
  tocCover: {
    width: 64,
    height: 88,
  },
  tocBookInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  tocRow: {
    height: 62,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 8,
  },
  tocRowText: {
    flex: 1,
  },
  tocListWrap: {
    flex: 1,
  },
  tocScrollbar: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    right: 2,
    width: 6,
    borderRadius: 3,
  },
  tocScrollbarThumb: {
    width: 6,
    borderRadius: 3,
  },
  tocVolumeRow: {
    height: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
});
