import { BottomSheet, Group, Host, RNHostView } from '@expo/ui/swift-ui';
import {
  onAppear,
  preferredColorScheme,
  presentationBackground,
  presentationDetents,
  presentationDragIndicator,
} from '@expo/ui/swift-ui/modifiers';
import { ChevronDown, ChevronUp, CircleAlert, Globe, List, RotateCw, X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { MessageDialog } from '@/components/ui/MessageDialog';
import { ReviewWebView } from '@/components/ui/ReviewWebView';
import { PageNotice } from '@/components/ui/SourceWebPage';
import { useWebReviews } from '@/features/reader/useWebReviews';
import {
  reviewTime,
  sortReviews,
  type ReviewPage,
  type ReviewPageLoader,
  type ReviewSort,
} from '@/features/reader/utils/chapterReviews';
import { reviewPageScript } from '@/features/reader/web/reviewPage';
import {
  loadChapterCommentBootstrap,
  loadChapterCommentPage,
  type ChapterCommentBootstrapInput,
  type ChapterCommentItem,
  type ChapterCommentKind,
  type ChapterCommentSummary,
} from '@/services/chapterComments';
import { useReaderPageTheme } from '@/theme/ReaderPageTheme';
import { AppThemeScope } from '@/theme/ThemeProvider';
import { getErrorMessage } from '@/utils/errors';

import { CommentRow, type ReplyRequestContext } from './CommentRow';
import { ReaderImageViewer, type ReaderImageViewerImage } from './ReaderImageViewer';

export interface ChapterCommentsPanelProps {
  /** 正文段评/本章说气泡给出的评论地址 */
  uri: string;
  kind: ChapterCommentKind;
  sourceId: string | null;
  bookTitle: string | null;
  bookAuthor: string | null;
  bookUrl: string | null;
  chapterTitle: string | null;
  chapterUrl: string | null;
  chapterIndex: number | null;
  /** 段评所在正文段落序号（新版段评协议 paraIndex），缺省时尝试从气泡地址解析 */
  paraIndex?: number | string | null;
  /** 段评所在段落文本（新版段评协议 paraData），缺省时回落段落序号 */
  paraData?: unknown;
  loadSourcePage?: ReviewPageLoader;
  bubbleCount?: number;
  summary?: ChapterCommentSummary | null;
  onClose: () => void;
}

/** 从气泡地址的查询参数里解析段落序号与段落数据，供新版段评详情协议使用 */
function parseReviewUriParagraph(uri: string): {
  paraIndex: string | null;
  paraData: string | null;
} {
  const queryStart = uri.indexOf('?');

  if (queryStart < 0) {
    return { paraIndex: null, paraData: null };
  }

  const query = uri.slice(queryStart + 1).split('#')[0] ?? '';
  const params = new Map<string, string>();

  query.split('&').forEach((pair) => {
    const separator = pair.indexOf('=');

    if (separator <= 0) {
      return;
    }

    const rawKey = pair.slice(0, separator);
    const rawValue = pair.slice(separator + 1);
    let key = rawKey;
    let value = rawValue;

    try {
      key = decodeURIComponent(rawKey);
    } catch {
      key = rawKey;
    }

    try {
      value = decodeURIComponent(rawValue.replace(/\+/g, ' '));
    } catch {
      value = rawValue;
    }

    const normalizedKey = key.trim().toLowerCase();
    const normalizedValue = value.trim();

    if (normalizedKey && normalizedValue && !params.has(normalizedKey)) {
      params.set(normalizedKey, normalizedValue);
    }
  });

  const read = (...keys: string[]): string | null => {
    for (const key of keys) {
      const value = params.get(key);

      if (value) {
        return value;
      }
    }

    return null;
  };

  return {
    paraIndex: read('paraindex', 'para_index', 'para', 'paragraphindex', 'paragraph'),
    paraData: read('paradata', 'para_data'),
  };
}

type PanelMode = 'loading' | 'list' | 'web' | 'error';
type MoreStatus = 'idle' | 'loading' | 'error';

const compactDetent = { fraction: 0.68 };

const sorts = [
  { key: 'default', label: '默认', title: '推荐排序' },
  { key: 'hot', label: '最热', title: '最热排序' },
  { key: 'latest', label: '最新', title: '最新排序' },
] as const;

export function ChapterCommentsPanel({
  uri,
  kind,
  sourceId,
  bookTitle,
  bookAuthor,
  bookUrl,
  chapterTitle,
  chapterUrl,
  chapterIndex,
  paraIndex,
  paraData,
  loadSourcePage,
  bubbleCount,
  summary,
  onClose,
}: ChapterCommentsPanelProps) {
  const theme = useReaderPageTheme(undefined, true);
  const [visible, setVisible] = useState(true);
  const [appeared, setAppeared] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [sort, setSort] = useState<ReviewSort>('default');
  const [mode, setMode] = useState<PanelMode>('loading');
  const web = useWebReviews();
  const list = useRef<FlatList<ChapterCommentItem>>(null);
  const lastAutoLoadCount = useRef<number | null>(null);
  const [comments, setComments] = useState<ChapterCommentItem[]>([]);
  const [nextPageUrl, setNextPageUrl] = useState<string | null>(null);
  const [sourcePage, setSourcePage] = useState<ReviewPage | null>(null);
  const [bootstrapUrl, setBootstrapUrl] = useState<string | null>(null);
  const pageUrl = sourcePage?.uri ?? bootstrapUrl;
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [moreStatus, setMoreStatus] = useState<MoreStatus>('idle');
  const [moreError, setMoreError] = useState<string | null>(null);
  const [loadedPage, setLoadedPage] = useState(0);
  /** 书源是否支持加载回复（规则源的 reply 规则或 JS 源的 getReviewReplies）；不支持时不渲染展开入口 */
  const [repliesSupported, setRepliesSupported] = useState(false);
  const [viewerImage, setViewerImage] = useState<ReaderImageViewerImage | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const dismiss = () => {
    requestRef.current?.abort();
    setVisible(false);
  };
  const fallbackUri = /^https?:\/\//i.test(uri.trim()) ? uri.trim() : null;
  const uriParagraph = parseReviewUriParagraph(uri);
  const resolvedParaIndex = uriParagraph.paraIndex ?? paraIndex ?? null;
  const resolvedParaData = uriParagraph.paraData ?? paraData ?? null;
  const reviewKind = sourcePage?.kind ?? kind;
  const title = reviewKind === 'chapter' ? '本章说' : '段评';

  // 图片动作已绑定点击时的章节。阅读器补全书名、章名等信息时不要重跑脚本。
  const initialRequest = useMemo<ReviewPageLoader | ChapterCommentBootstrapInput>(
    () =>
      loadSourcePage ?? {
        sourceId,
        uri,
        paraIndex: resolvedParaIndex,
        paraData: resolvedParaData,
        book: sourceId ? { title: bookTitle, author: bookAuthor, url: bookUrl } : null,
        chapter: sourceId ? { title: chapterTitle, url: chapterUrl, index: chapterIndex } : null,
      },
    [
      loadSourcePage,
      bookAuthor,
      bookTitle,
      bookUrl,
      chapterIndex,
      chapterTitle,
      chapterUrl,
      sourceId,
      uri,
      resolvedParaIndex,
      resolvedParaData,
    ],
  );

  useEffect(() => {
    if (!appeared || !visible) return;
    const controller = new AbortController();
    requestRef.current = controller;

    const load = async () => {
      try {
        if (typeof initialRequest === 'function') {
          const page = await initialRequest(controller);
          if (controller.signal.aborted) return;
          if (!page) throw new Error('书源没有返回评论页面');
          setSourcePage(page);
          setMode('web');
          return;
        }

        const bootstrap = await loadChapterCommentBootstrap({
          ...initialRequest,
          signal: controller.signal,
        });

        if (controller.signal.aborted) {
          return;
        }

        if (bootstrap.mode === 'list' && bootstrap.page) {
          setComments(bootstrap.page.comments);
          setNextPageUrl(bootstrap.page.nextPageUrl);
          setBootstrapUrl(bootstrap.pageUrl);
          setMode('list');
          setLoadedPage(1);
          setRepliesSupported(bootstrap.supportsReplies);
          return;
        }

        setLoadedPage(0);
        setRepliesSupported(false);

        if (!bootstrap.pageUrl) {
          setErrorMessage('没有可用的评论地址');
          setMode('error');
          return;
        }

        setBootstrapUrl(bootstrap.pageUrl);
        setMode('web');
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }

        setErrorMessage(getErrorMessage(error));
        setMode('error');
        setLoadedPage(0);
        setRepliesSupported(false);
      }
    };

    void load();

    return () => {
      controller.abort();
    };
  }, [appeared, visible, attempt, initialRequest]);

  const handleRetry = () => {
    lastAutoLoadCount.current = null;
    setMode('loading');
    setComments([]);
    setNextPageUrl(null);
    setSourcePage(null);
    setBootstrapUrl(null);
    setErrorMessage(null);
    setMoreStatus('idle');
    setMoreError(null);
    setLoadedPage(0);
    setRepliesSupported(false);
    setAttempt((value) => value + 1);
  };

  const handleLoadMore = () => {
    if (!sourceId || !nextPageUrl || moreStatus === 'loading') {
      return;
    }

    const signal = requestRef.current?.signal;
    setMoreStatus('loading');
    setMoreError(null);

    void loadChapterCommentPage({
      sourceId,
      book: { title: bookTitle, author: bookAuthor, url: bookUrl },
      chapter: { title: chapterTitle, url: chapterUrl, index: chapterIndex },
      paraIndex: resolvedParaIndex,
      paraData: resolvedParaData,
      pageUrl: nextPageUrl,
      page: loadedPage + 1,
      signal,
    })
      .then((page) => {
        if (signal?.aborted) {
          return;
        }

        // 以本次实际新增条数判定是否还有下一页：源忽略 page 或末页重复返回同一批数据时收敛为终态
        const knownIds = new Set(comments.map((item) => item.id));
        const additions = page.comments.filter((item) => {
          if (knownIds.has(item.id)) return false;
          knownIds.add(item.id);
          return true;
        });

        if (additions.length === 0) {
          setNextPageUrl(null);
          setMoreStatus('idle');
          return;
        }

        setComments((current) => [...current, ...additions]);
        setNextPageUrl(page.nextPageUrl);
        setLoadedPage((value) => value + 1);
        setMoreStatus('idle');
      })
      .catch((error: unknown) => {
        if (signal?.aborted) {
          return;
        }

        setMoreError(getErrorMessage(error));
        setMoreStatus('error');
      });
  };

  // 只有确认书源支持回复时才提供回复请求上下文，否则每条顶层评论都会出现点击后即消失的「查看更多回复」
  const replyContext: ReplyRequestContext | null =
    sourceId && repliesSupported
      ? {
          sourceId,
          book: { title: bookTitle, author: bookAuthor, url: bookUrl },
          chapter: { title: chapterTitle, url: chapterUrl, index: chapterIndex },
          paraIndex: resolvedParaIndex,
          paraData: resolvedParaData,
        }
      : null;

  const fromWeb = mode === 'web';
  const items = web.snapshot?.comments ?? comments;
  const available = mode === 'list' || web.snapshot !== null;
  const showOriginal = web.original && Boolean(pageUrl);
  const pagination = fromWeb ? web.snapshot?.pagination : nextPageUrl ? 'more' : 'end';
  const loadingMore = moreStatus === 'loading' || web.pending === 'more';
  const retryMore = moreStatus === 'error' || pagination === 'retry';
  const index = reviewKind === 'chapter' ? -1 : Number(resolvedParaIndex ?? Number.NaN);
  // 网页计数可能只包含当前页或顶层评论，不能覆盖正文气泡的总数。
  const webTotal = web.snapshot?.total;
  const count =
    bubbleCount ??
    summary?.counts[index] ??
    (webTotal != null && webTotal >= items.length ? webTotal : null);
  const belowCount = count != null && items.length > 0 && items.length < count;
  // 气泡总数有时包括回复。没有明确翻页标记时允许尝试滚动，但尊重书源的结束标记。
  const tryMore = pagination === 'unknown' && belowCount;
  const hasMore = pagination === 'more' || retryMore || loadingMore || tryMore;
  const canAutoLoad =
    visible &&
    !showOriginal &&
    !viewerImage &&
    hasMore &&
    !retryMore &&
    !loadingMore &&
    !web.pending;
  const loadMore = fromWeb ? web.more : handleLoadMore;
  const handleEndReached = () => {
    // 惯性滚动和页脚高度变化都可能重复触发，列表新增评论后再请求下一页。
    if (lastAutoLoadCount.current === items.length) return;
    lastAutoLoadCount.current = items.length;
    loadMore();
  };
  const caption =
    count != null
      ? String(count)
      : available && (items.length || !hasMore)
        ? (pagination === 'end' ? '' : '已加载 ') + items.length
        : '';
  const sorted = useMemo(() => sortReviews(items, sort), [items, sort]);
  const hasHeat = items.some(
    (item) => item.likeCount != null || item.replyCount != null || item.replies?.length,
  );
  const hasTime = items.some((item) => reviewTime(item.postedAt, 0) !== null);
  const showSort = available && items.length > 0 && !showOriginal;
  const ExpandIcon = expanded ? ChevronDown : ChevronUp;
  const PageIcon = showOriginal ? List : Globe;
  const togglePage = () => {
    if (showOriginal) web.setOriginal(false);
    else if (pageUrl) web.setOriginal(true);
  };

  const footer = (
    <View style={styles.listFooter}>
      {loadingMore ? (
        <View style={styles.loadingMore} accessibilityState={{ busy: true }}>
          <ActivityIndicator color={theme.colors.accent} />
          <AppText variant="footnote" color="secondaryLabel">
            正在加载更多评论
          </AppText>
        </View>
      ) : hasMore ? (
        <>
          {belowCount ? (
            <AppText variant="footnote" color="secondaryLabel">
              已显示 {items.length} / {count} 条
            </AppText>
          ) : null}
          {moreError ? (
            <AppText variant="footnote" color="secondaryLabel" style={styles.stateMessage}>
              {moreError}
            </AppText>
          ) : null}
          {retryMore ? (
            <View>
              <AppButton
                label="重试加载更多"
                variant="secondary"
                icon={RotateCw}
                disabled={Boolean(web.pending)}
                onPress={loadMore}
              />
            </View>
          ) : null}
        </>
      ) : items.length > 0 ? (
        <AppText variant="footnote" color="secondaryLabel" style={styles.stateMessage}>
          {pagination === 'end'
            ? fromWeb && belowCount
              ? `已显示 ${items.length} 条主评论，已经到底了`
              : '没有更多评论'
            : pagination === 'limited'
              ? `已达显示上限（${items.length} 条），可在右上角打开原网页`
              : `已显示 ${items.length} 条，无法确认是否还有更多评论`}
        </AppText>
      ) : null}
    </View>
  );

  const content = (
    <View
      style={[styles.sheet, { maxWidth: theme.layout.maxContentWidth }]}
      accessibilityViewIsModal
      onAccessibilityEscape={dismiss}
    >
      <View style={styles.header}>
        <Pressable
          onPress={() => setExpanded(!expanded)}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={expanded ? '收起评论面板' : '展开评论面板'}
          style={styles.iconButton}
        >
          <ExpandIcon size={20} color={theme.colors.label} />
        </Pressable>
        <AppText
          variant="headline"
          accessibilityRole="header"
          onLongPress={fromWeb && showOriginal ? web.inspect : undefined}
          accessibilityHint={fromWeb && showOriginal ? '长按查看脱敏的评论页面结构' : undefined}
          style={styles.title}
          numberOfLines={1}
        >
          {title + (caption ? ' · ' + caption : '')}
        </AppText>
        {pageUrl && (!showOriginal || available) ? (
          <Pressable
            onPress={togglePage}
            accessibilityRole="button"
            accessibilityLabel={showOriginal ? '返回评论列表' : '打开原网页'}
            style={styles.pageButton}
          >
            <PageIcon size={14} color={theme.colors.secondaryLabel} />
            <AppText variant="caption1" color="secondaryLabel">
              {showOriginal ? '返回列表' : '原网页'}
            </AppText>
          </Pressable>
        ) : null}
        <Pressable
          onPress={dismiss}
          accessibilityRole="button"
          accessibilityLabel="关闭评论"
          style={styles.iconButton}
        >
          <X size={19} color={theme.colors.label} />
        </Pressable>
      </View>

      {showSort ? (
        <View style={[styles.sortBar, { borderBottomColor: theme.colors.separator }]}>
          <AppText
            variant="subheadline"
            color="secondaryLabel"
            numberOfLines={1}
            style={styles.sortTitle}
          >
            {sorts.find((item) => item.key === sort)?.title}
            {hasMore && sort !== 'default' ? ' · 已加载' : ''}
          </AppText>
          {sorts.map(({ key, label }) => {
            const selected = key === sort;
            const disabled = (key === 'hot' && !hasHeat) || (key === 'latest' && !hasTime);
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityState={{ selected, disabled }}
                accessibilityLabel={label + '排序'}
                accessibilityHint="对已加载的评论排序"
                disabled={disabled}
                onPress={() => {
                  setSort(key);
                  list.current?.scrollToOffset({ offset: 0, animated: false });
                }}
                style={[styles.sortButton, disabled && styles.disabled]}
              >
                <AppText
                  variant="footnote"
                  color={selected ? 'label' : disabled ? 'tertiaryLabel' : 'secondaryLabel'}
                  style={selected && styles.selected}
                >
                  {label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={styles.body}>
        {pageUrl && (fromWeb || showOriginal) ? (
          <View
            style={[StyleSheet.absoluteFill, !showOriginal && styles.hidden]}
            pointerEvents={showOriginal ? 'auto' : 'none'}
            onTouchStart={showOriginal && !available ? () => web.setOriginal(true) : undefined}
            accessibilityElementsHidden={!showOriginal}
            importantForAccessibility={showOriginal ? 'auto' : 'no-hide-descendants'}
          >
            <ReviewWebView
              uri={pageUrl}
              html={sourcePage?.html}
              preloadJs={sourcePage?.preloadJs}
              webRef={web.webRef}
              script={fromWeb ? reviewPageScript : undefined}
              onMessage={fromWeb ? web.onMessage : undefined}
              onReady={fromWeb ? web.onReady : undefined}
              onFailure={fromWeb ? web.onFailure : undefined}
              onClose={dismiss}
            />
          </View>
        ) : null}

        {!showOriginal && !available && mode !== 'error' ? (
          <View style={styles.center} accessibilityState={{ busy: true }}>
            <ActivityIndicator color={theme.colors.accent} />
            <AppText variant="footnote" color="secondaryLabel">
              正在加载评论
            </AppText>
          </View>
        ) : null}
        {mode === 'error' && !showOriginal ? (
          <View style={styles.center}>
            <CircleAlert size={30} color={theme.colors.secondaryLabel} strokeWidth={1.8} />
            <AppText variant="subheadline" color="secondaryLabel" style={styles.stateMessage}>
              {errorMessage ?? '加载评论失败'}
            </AppText>
            {fallbackUri ? (
              <AppButton
                label="打开评论网页"
                variant="plain"
                icon={Globe}
                onPress={() => {
                  setBootstrapUrl(fallbackUri);
                  setMode('web');
                }}
              />
            ) : null}
            <AppButton label="重试" variant="secondary" icon={RotateCw} onPress={handleRetry} />
          </View>
        ) : null}

        {available ? (
          <View
            style={[styles.body, showOriginal && styles.hidden]}
            pointerEvents={showOriginal ? 'none' : 'auto'}
            accessibilityElementsHidden={showOriginal}
            importantForAccessibility={showOriginal ? 'no-hide-descendants' : 'auto'}
          >
            <FlatList
              ref={list}
              data={sorted}
              onEndReached={canAutoLoad ? handleEndReached : undefined}
              onEndReachedThreshold={0.4}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <CommentRow
                  comment={item}
                  replyContext={replyContext}
                  onWebReplies={fromWeb ? web.replies : undefined}
                  webPending={web.pending}
                  webInlineReplies={web.snapshot?.inlineReplies}
                  webReplyFailed={web.failedReplies.some((request) => request.id === item.id)}
                  onOpenImage={setViewerImage}
                />
              )}
              ItemSeparatorComponent={() => (
                <View style={[styles.separator, { backgroundColor: theme.colors.separator }]} />
              )}
              contentContainerStyle={styles.list}
              ListEmptyComponent={
                hasMore ? undefined : (
                  <View style={styles.center}>
                    <AppText variant="subheadline" color="secondaryLabel">
                      {reviewKind === 'chapter' ? '本章暂无评论' : '本段暂无评论'}
                    </AppText>
                  </View>
                )
              }
              ListFooterComponent={footer}
            />
          </View>
        ) : null}
        {sourcePage?.notice ? <PageNotice text={sourcePage.notice} /> : null}
      </View>
      {viewerImage ? (
        <ReaderImageViewer image={viewerImage} onClose={() => setViewerImage(null)} />
      ) : null}
      {web.structure ? (
        <MessageDialog
          visible
          title="评论页面结构（已脱敏）"
          message={web.structure}
          onClose={web.closeStructure}
        />
      ) : null}
    </View>
  );

  return (
    <Host
      style={styles.host}
      pointerEvents="none"
      colorScheme={theme.scheme}
      seedColor={theme.colors.accent}
    >
      <BottomSheet
        isPresented={visible}
        onIsPresentedChange={(open) => {
          if (!open) dismiss();
        }}
        onDismiss={onClose}
      >
        <Group
          modifiers={[
            onAppear(() => setAppeared(true)),
            preferredColorScheme(theme.scheme),
            presentationBackground(theme.colors.surface),
            presentationDetents([compactDetent, 'large'], {
              selection: expanded ? 'large' : compactDetent,
              onSelectionChange: (detent) => setExpanded(detent === 'large'),
            }),
            presentationDragIndicator('visible'),
          ]}
        >
          <RNHostView>
            <AppThemeScope value={theme}>{content}</AppThemeScope>
          </RNHostView>
        </Group>
      </BottomSheet>
    </Host>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute' },
  sheet: { flex: 1, width: '100%', alignSelf: 'center', paddingTop: 16 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', paddingHorizontal: 4 },
  pageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    paddingHorizontal: 6,
  },
  sortBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sortTitle: { flex: 1 },
  sortButton: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { fontWeight: '700' },
  disabled: { opacity: 0.5 },
  body: { flex: 1 },
  hidden: { opacity: 0 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  stateMessage: { textAlign: 'center' },
  list: { paddingHorizontal: 16, paddingBottom: 24, flexGrow: 1 },
  separator: { height: StyleSheet.hairlineWidth },
  listFooter: { alignItems: 'center', paddingTop: 12, gap: 10 },
  loadingMore: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
});
