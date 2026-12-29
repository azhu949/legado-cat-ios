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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { SegmentedControl, type SegmentOption } from '@/components/ui/SegmentedControl';
import type { Book } from '@/domain';
import { createLegadoBookContext, type SourceChapter } from '@/engine/source/legadoBook';
import { validateLegadoBookType } from '@/engine/source/legadoConfig';
import { BookInfoEditModal } from '@/features/book/components/BookInfoEditModal';
import { BookDetailActionBar } from '@/features/book/components/BookDetailActionBar';
import { BookDetailHeader } from '@/features/book/components/BookDetailHeader';
import { BookDetailHero } from '@/features/book/components/BookDetailHero';
import { BookIntroduction } from '@/features/book/components/BookIntroduction';
import { RelatedBooks } from '@/features/book/components/RelatedBooks';
import { BookCover } from '@/features/bookshelf/components/BookCover';
import { SourceEmptyState } from '@/features/source/components/SourceEmptyState';
import { BookshelfGlass } from '@/features/bookshelf/components/BookshelfGlass';
import { coverToneIndex } from '@/features/bookshelf/utils/coverTone';
import { BookstoreSearchField } from '@/features/bookstore/components/BookstoreSearchField';
import { computeTocScrollRuler } from '@/features/reader/utils/tocScrollRuler';
import { SourceIconButton } from '@/features/source/components/SourceIconButton';
import { getPreviewBook } from '@/features/source/previewBook';
import { useSourcePreview } from '@/features/source/useSourcePreview';
import { addOnlineBook, ensureOnlineBookCatalog, findShelfBookId } from '@/services/onlineBook';
import { loadBookDetail } from '@/services/reader';
import { loadSourceContent } from '@/services/sourcePreview';
import { loadBookOverview } from '@/services/bookshelf';
import { useShelfBookId, useShelfBookUrl } from '@/stores/bookshelfUpdateStore';
import { useAppTheme } from '@/theme';
import { AppError, getErrorMessage } from '@/utils/errors';

/** 玻璃胶囊里按钮的点击区域边长，即 iOS 要求的 44pt 最小触控尺寸 */
const CONTROL_SIZE = 44;
/** 图标字号，与系统导航栏按钮一致 */
const ICON_POINT_SIZE = 17;

type TocTab = 'catalog' | 'bookmarks' | 'highlights';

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
    <SourcePreviewPage
      key={JSON.stringify([sourceId, bookUrl, bookType])}
      sourceId={sourceId}
      bookUrl={bookUrl}
      bookType={bookType}
      initialTitle={initialTitle}
    />
  );
}

function SourcePreviewPage({
  sourceId,
  bookUrl,
  bookType,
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
  const [initialBook] = useState(() => getPreviewBook(sourceId, bookUrl));
  const {
    summary: detail,
    preview,
    catalog: data,
    catalogTask,
    notice,
    error,
    loadCatalog,
    retry,
    stop,
  } = useSourcePreview(sourceId, bookUrl, bookType);

  const [contentOpen, setContentOpen] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);
  const [tocTab, setTocTab] = useState<TocTab>('catalog');
  const [tocKeyword, setTocKeyword] = useState('');
  const [contentLoading, setContentLoading] = useState(false);
  const [contentError, setContentError] = useState<string | null>(null);
  const [contentText, setContentText] = useState('');
  const [contentNotice, setContentNotice] = useState<string | null>(null);
  const [contentTitle, setContentTitle] = useState('');
  const [adding, setAdding] = useState(false);
  const addingRef = useRef(false);
  const [selectedShelfId, setShelfBookId] = useState('');
  const shelfBookId = useShelfBookId(selectedShelfId);
  const shelfUrl = useShelfBookUrl(sourceId, bookUrl);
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

  useEffect(() => {
    if (missingParams || shelfBookId) {
      return;
    }

    let active = true;

    void findShelfBookId(sourceId, bookUrl, resolvedBookUrl).then((bookId) => {
      if (!active || !bookId) return;
      setShelfBookId(bookId);
    });

    return () => {
      active = false;
    };
  }, [bookUrl, missingParams, resolvedBookUrl, shelfBookId, sourceId]);

  useEffect(() => {
    if (!shelfBookId || !catalogTask) return;
    let active = true;
    // 已加架的书可直接复用预览请求。取消或失败时保留书籍，下次阅读可重试。
    void ensureOnlineBookCatalog(shelfBookId, { sourceId, bookUrl, catalog: catalogTask }).catch(
      (reason: unknown) => {
        if (active && reason instanceof AppError && reason.code === 'VALIDATION_FAILED') {
          Alert.alert('未合并书籍', reason.message);
        }
      },
    );
    return () => {
      active = false;
    };
  }, [bookUrl, catalogTask, shelfBookId, sourceId]);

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
    if (!tocOpen || !data || !shelfBookId) {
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
  }, [data, shelfBookId, tocOpen]);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace('/(tabs)/sources');
  };

  const openChapter = useCallback(
    async (chapter: SourceChapter) => {
      setContentOpen(true);
      setContentLoading(true);
      setContentError(null);
      setContentText('');
      setContentNotice(null);
      setContentTitle(chapter.name);

      try {
        const result = await loadSourceContent(sourceId, chapter.url, {
          book: {
            bookUrl: resolvedBookUrl,
            type: data?.detail.type ?? bookType,
            tocUrl: data?.detail.tocUrl,
          },
          chapter: { ...chapter, title: chapter.name, bookUrl: resolvedBookUrl },
        });
        setContentText(result.text);
        setContentNotice(result.contentFallback ? '书源未配置正文规则，以下为章节地址' : null);
      } catch (loadError) {
        setContentError(getErrorMessage(loadError));
      } finally {
        setContentLoading(false);
      }
    },
    [bookType, resolvedBookUrl, data, sourceId],
  );

  /** 关闭目录抽屉 */
  const closeToc = useCallback(() => {
    setTocOpen(false);
  }, []);

  /** 目录抽屉与正文预览都是全屏 Modal，先收起抽屉再弹正文，避免 iOS 上叠加呈现失败。 */
  const handleChapterPress = useCallback(
    (chapter: SourceChapter) => {
      closeToc();
      setTimeout(() => {
        void openChapter(chapter);
      }, 260);
    },
    [closeToc, openChapter],
  );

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

  const relatedBook = useMemo(
    () =>
      preview &&
      createLegadoBookContext({
        ...preview.detail,
        bookUrl: resolvedBookUrl,
        latestChapterTitle: preview.detail.lastChapter,
        totalChapterNum: data?.chapters.length,
      }),
    [resolvedBookUrl, data, preview],
  );
  const chapters = useMemo(() => data?.chapters ?? [], [data]);
  const chapterCount = useMemo(
    () => chapters.filter((chapter) => !chapter.isVolume).length,
    [chapters],
  );
  /** 文件书源只有下载链接、没有章节目录，加入书架必然失败，入口要禁用并说明原因 */
  const isFileSource = preview?.bookKind === 'file';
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
  const displayIntro = boundShelfBook
    ? boundShelfBook.intro
    : (detail?.intro ?? initialBook?.intro ?? null);
  /** 文件书源的下载地址：解析阶段已去重并绝对化，直接原样展示 */
  const downloadUrls = isFileSource ? preview.detail.downloadUrls : [];

  const handleAddToShelf = async () => {
    if (addingRef.current || shelfBookId || !preview || isFileSource) {
      return;
    }

    addingRef.current = true;
    setAdding(true);

    try {
      const shelfDetail = {
        ...(data ?? preview).detail,
        author: displayAuthor,
        coverUrl,
        intro: displayIntro,
      };
      const result = await addOnlineBook({
        sourceId,
        bookUrl,
        title: displayTitle,
        ...(data ? { catalog: { ...data, detail: shelfDetail } } : { summary: shelfDetail }),
      });

      setShelfBookId(result.bookId);

      Alert.alert(
        result.existed ? '已在书架' : '已加入书架',
        result.existed
          ? '这本书已经在书架中。'
          : result.chapterCount > 0
            ? `已保存 ${result.chapterCount} 章目录，打开后按需加载正文。`
            : '已保存书籍信息，查看目录或首次阅读时会加载章节列表。',
        [
          { text: '留在本页', style: 'cancel' },
          {
            text: '开始阅读',
            onPress: () => {
              setTocOpen(false);
              router.push({ pathname: '/reader/[id]', params: { id: result.bookId } });
            },
          },
        ],
      );
    } catch (addError) {
      Alert.alert('加入书架失败', getErrorMessage(addError));
    } finally {
      addingRef.current = false;
      setAdding(false);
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
            void handleAddToShelf();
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

  /** 章节序号：分卷条目不占序号，与阅读器目录的「第 N 章」保持一致 */
  const chapterOrdinals = useMemo(() => {
    const ordinals = new Map<SourceChapter, number>();
    let ordinal = 0;

    chapters.forEach((chapter) => {
      if (chapter.isVolume) {
        return;
      }

      ordinal += 1;
      ordinals.set(chapter, ordinal);
    });

    return ordinals;
  }, [chapters]);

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

  const openToc = () => {
    if (notice || isFileSource) return;
    setTocKeyword('');
    setTocTab('catalog');
    setTocOpen(true);
    if (!data) loadCatalog();
  };

  return (
    <>
      <Screen scroll>
        <BookDetailHeader
          onBack={goBack}
          right={
            !missingParams ? (
              <PreviewHeaderActions
                onOpenToc={detail && !notice && !isFileSource ? openToc : undefined}
                onSwitchSource={handleSwitchSource}
                onEditInfo={shelfBookId || (preview && !isFileSource) ? handleEditInfo : undefined}
              />
            ) : null
          }
        />

        {missingParams ? (
          <SourceEmptyState
            symbol="exclamationmark.triangle"
            title="缺少参数"
            description="请从书源测试的搜索结果进入预览"
          />
        ) : (
          <>
            <BookDetailHero
              title={displayTitle}
              author={displayAuthor}
              coverUrl={coverUrl}
              toneKey={bookUrl}
              kind={detail?.kind ?? initialBook?.kind}
              chapterCount={data ? chapterCount : boundShelfBook?.totalChapters || null}
              wordCount={detail?.wordCount ?? initialBook?.wordCount}
              latestChapter={detail?.lastChapter ?? initialBook?.latestChapter}
              updateTime={detail?.updateTime ?? initialBook?.updateTime}
              notice={error ? null : notice}
            />

            <BookDetailActionBar
              primaryLabel={
                shelfBookId
                  ? '继续阅读'
                  : isFileSource
                    ? '暂不支持加入书架'
                    : adding
                      ? '正在加入书架'
                      : '加入书架'
              }
              primarySymbol={shelfBookId ? 'book.fill' : 'plus'}
              primaryBusy={adding && !shelfBookId}
              primaryDisabled={!shelfBookId && (adding || isFileSource || !preview)}
              onPrimary={() => {
                if (shelfBookId) {
                  setTocOpen(false);
                  router.push({ pathname: '/reader/[id]', params: { id: shelfBookId } });
                  return;
                }

                if (!isFileSource) {
                  void handleAddToShelf();
                }
              }}
              secondaryLabel={error ? '重新加载' : notice ? '停止加载' : '目录'}
              secondarySymbol={error ? 'arrow.clockwise' : notice ? 'stop' : 'list.bullet'}
              onSecondary={isFileSource ? undefined : error ? retry : notice ? stop : openToc}
            />

            {error ? (
              <AppText
                variant="footnote"
                color="secondaryLabel"
                style={{ marginTop: theme.spacing.md }}
              >
                {error}
              </AppText>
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

            {displayIntro ? <BookIntroduction sourceId={sourceId} intro={displayIntro} /> : null}
            {relatedBook ? <RelatedBooks sourceId={sourceId} book={relatedBook} /> : null}
          </>
        )}
      </Screen>

      <BottomSheet
        isPresented={tocOpen && !!data}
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
              <AppText variant="headline">目录</AppText>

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
                          ? '开始阅读'
                          : isFileSource
                            ? '文件书源暂不可加入书架'
                            : adding
                              ? '正在加入书架'
                              : '加入书架'
                      }
                      systemImage={shelfBookId ? 'book' : 'plus'}
                      modifiers={[disabledModifier(!shelfBookId && (adding || isFileSource))]}
                      onPress={() => {
                        if (shelfBookId) {
                          closeToc();
                          router.push({ pathname: '/reader/[id]', params: { id: shelfBookId } });
                          return;
                        }

                        if (isFileSource) {
                          return;
                        }

                        void handleAddToShelf();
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
                    {[displayAuthor, detail?.kind].filter((value) => Boolean(value)).join(' · ') ||
                      '未知作者'}
                  </AppText>
                </View>
              </View>
            </View>

            <View
              style={{
                paddingHorizontal: theme.layout.cardPadding,
                paddingTop: theme.spacing.md,
              }}
            >
              <SegmentedControl options={TOC_TAB_OPTIONS} value={tocTab} onChange={setTocTab} />
            </View>

            {tocTab === 'catalog' ? (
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
                    {chapterKeyword
                      ? `匹配 ${tocChapters.length} 章 / 共 ${chapterCount} 章`
                      : `共 ${chapterCount} 章`}
                  </AppText>
                </View>

                {tocChapters.length === 0 ? (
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
                            onPress={() => handleChapterPress(chapter)}
                            accessibilityRole="button"
                            accessibilityLabel={`预览章节 ${chapter.name}`}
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

                            {shelfBookId && chapter.url && cachedChapterUrls.has(chapter.url) ? (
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

      <Modal
        visible={contentOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setContentOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
          <View
            style={[
              styles.modalHeader,
              {
                borderBottomColor: theme.colors.separator,
                paddingHorizontal: theme.spacing.xl,
              },
            ]}
          >
            <AppText variant="headline" numberOfLines={1} style={styles.modalTitle}>
              {contentTitle}
            </AppText>

            <SourceIconButton
              symbol="xmark"
              label="关闭正文"
              size={14}
              weight="semibold"
              tintColor={theme.colors.label}
              onPress={() => setContentOpen(false)}
              boxSize={36}
            />
          </View>

          {contentLoading ? (
            <View style={[styles.loading, { paddingVertical: theme.spacing.huge }]}>
              <ActivityIndicator color={theme.colors.accent} />
              <AppText variant="footnote" color="secondaryLabel">
                正在请求正文
              </AppText>
            </View>
          ) : contentError ? (
            <View style={{ padding: theme.spacing.xl }}>
              <AppText variant="subheadline" color="danger">
                正文解析失败
              </AppText>
              <AppText variant="footnote" color="secondaryLabel" style={{ marginTop: 6 }}>
                {contentError}
              </AppText>
            </View>
          ) : (
            <ScrollView contentContainerStyle={{ padding: theme.spacing.xl }}>
              {contentNotice ? (
                <AppText
                  variant="footnote"
                  color="warning"
                  style={{ marginBottom: theme.spacing.md }}
                >
                  {contentNotice}
                </AppText>
              ) : null}
              <AppText style={{ fontSize: 17, lineHeight: 30, color: theme.colors.label }}>
                {contentText}
              </AppText>
            </ScrollView>
          )}
        </View>
      </Modal>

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

/** 书籍详情右上角的玻璃菜单：目录、换源、编辑信息 */
function PreviewHeaderActions({
  onOpenToc,
  onSwitchSource,
  onEditInfo,
}: PreviewHeaderActionsProps) {
  const theme = useAppTheme();

  return (
    <BookshelfGlass style={styles.actionCapsule}>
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
          {onEditInfo ? (
            <Button label="编辑信息" systemImage="pencil" onPress={onEditInfo} />
          ) : null}
        </Menu>
      </Host>
    </BookshelfGlass>
  );
}

const styles = StyleSheet.create({
  actionCapsule: {
    borderRadius: CONTROL_SIZE / 2,
  },
  loading: {
    alignItems: 'center',
    gap: 8,
  },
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
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalTitle: {
    flex: 1,
    marginRight: 12,
  },
});
