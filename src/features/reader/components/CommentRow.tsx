import { Image } from 'expo-image';
import { MessageCircle, ThumbsUp } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { reviewDateLabel } from '@/features/reader/utils/chapterReviews';
import {
  loadChapterCommentReplies,
  type ChapterCommentBookInfo,
  type ChapterCommentChapterInfo,
  type ChapterCommentItem,
} from '@/services/chapterComments';
import { useAppTheme } from '@/theme';
import { getErrorMessage } from '@/utils/errors';

import type { ReaderImageViewerImage } from './ReaderImageViewer';

type ReplyStatus = 'idle' | 'loading' | 'error';

/** 加载段评回复所需的请求上下文（reviewQuoteUrl + reviewId + paraIndex 透传） */
export interface ReplyRequestContext {
  sourceId: string;
  book: ChapterCommentBookInfo;
  chapter: ChapterCommentChapterInfo;
  paraIndex: number | string | null;
  paraData: unknown;
}

/** 评论条目 id 取回书源真实段评 ID（`source:` 前缀由 mapReviewItemToComment 统一添加） */
function reviewIdFromCommentId(id: string): string | null {
  const trimmed = id.trim();

  if (!trimmed.startsWith('source:')) {
    return null;
  }

  const value = trimmed.slice('source:'.length).trim();

  return value || null;
}

interface CommentRowProps {
  comment: ChapterCommentItem;
  /** 嵌套层级：0 为顶层评论，内嵌回复与分页加载的回复层级更深 */
  depth?: number;
  /** 顶层条目可用的回复请求上下文；为空时只展示响应内嵌的 replies */
  replyContext?: ReplyRequestContext | null;
  onWebReplies?: (id: string) => void;
  webPending?: string;
  webInlineReplies?: boolean;
  webReplyFailed?: boolean;
  onOpenImage: (image: ReaderImageViewerImage) => void;
}

export function CommentRow({
  comment,
  depth = 0,
  replyContext = null,
  onOpenImage,
  onWebReplies,
  webPending,
  webInlineReplies,
  webReplyFailed,
}: CommentRowProps) {
  const theme = useAppTheme();
  const [avatarFailed, setAvatarFailed] = useState(false);
  const replyCount = comment.replyCount ?? null;
  const reviewId = reviewIdFromCommentId(comment.id);
  const canLoadReplies = Boolean(replyContext && reviewId && depth === 0);
  // 详情响应内嵌的 replies 已包含第一页回复，分页从第二页继续
  const inlinePageCount = (comment.replies?.length ?? 0) > 0 ? 1 : 0;
  const [extraReplies, setExtraReplies] = useState<ChapterCommentItem[]>([]);
  const [loadedPages, setLoadedPages] = useState(0);
  const [reachedEnd, setReachedEnd] = useState(false);
  const [replyStatus, setReplyStatus] = useState<ReplyStatus>('idle');
  const [sourceReplyError, setSourceReplyError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const requestRef = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      requestRef.current?.abort();
    },
    [],
  );

  // 分页加载的回复按 id 去重后追加到内嵌回复之后
  const replies = useMemo(() => {
    const seen = new Set<string>();
    const merged: ChapterCommentItem[] = [];

    for (const item of [...(comment.replies ?? []), ...extraReplies]) {
      if (seen.has(item.id)) {
        continue;
      }

      seen.add(item.id);
      merged.push(item);
    }

    return merged;
  }, [comment.replies, extraReplies]);
  const loadedPage = inlinePageCount + loadedPages;

  // 计数缺失时无法预估剩余条数，改为展示无计数的「查看更多回复」，由本次是否返回新数据决定是否继续
  const remaining = replyCount === null ? null : Math.max(0, replyCount - replies.length);
  // 原地展开时只认网页上可用的按钮，加载中按钮暂时消失也要保留重试入口。
  const canLoadWebReplies = Boolean(
    onWebReplies &&
    (comment.hasMoreReplies ||
      webPending === comment.id ||
      webReplyFailed ||
      (!webInlineReplies && (remaining ?? 0) > 0)),
  );
  const hasMore =
    (canLoadReplies && !reachedEnd && (remaining === null || remaining > 0)) || canLoadWebReplies;

  const loadReplies = async (page: number) => {
    if (onWebReplies) {
      onWebReplies(comment.id);
      return;
    }
    if (!replyContext || !reviewId || requestRef.current) {
      return;
    }

    const controller = new AbortController();
    requestRef.current = controller;
    setReplyStatus('loading');
    setSourceReplyError(null);

    try {
      const items = await loadChapterCommentReplies({
        sourceId: replyContext.sourceId,
        book: replyContext.book,
        chapter: replyContext.chapter,
        paraIndex: replyContext.paraIndex,
        paraData: replyContext.paraData,
        reviewId,
        page,
        signal: controller.signal,
      });

      if (controller.signal.aborted) {
        return;
      }

      const knownIds = new Set<string>([
        ...(comment.replies ?? []).map((item) => item.id),
        ...extraReplies.map((item) => item.id),
      ]);
      // 书源不支持回复时服务层返回 null：按没有更多回复收起入口
      const fresh = (items ?? []).filter((item) => {
        if (knownIds.has(item.id)) {
          return false;
        }

        knownIds.add(item.id);
        return true;
      });

      if (items === null || fresh.length === 0) {
        setReachedEnd(true);
      }

      if (fresh.length > 0) {
        setExtraReplies((current) => [...current, ...fresh]);
      }

      setLoadedPages((value) => value + 1);
      setReplyStatus('idle');
    } catch (error) {
      if (controller.signal.aborted) {
        return;
      }

      setSourceReplyError(getErrorMessage(error));
      setReplyStatus('error');
    } finally {
      requestRef.current = null;
    }
  };

  const nested = depth > 0;
  const avatarUrl = !avatarFailed && comment.avatarUrl;
  const author = comment.author?.trim() || '书友';
  const meta = [reviewDateLabel(comment.postedAt), comment.region].filter(Boolean).join(' · ');
  const loading = replyStatus === 'loading' || webPending === comment.id;
  const waiting = Boolean(webPending) && !loading;
  const replyError = webReplyFailed ? '回复加载失败，可重试或打开原网页查看。' : sourceReplyError;
  const total = Math.max(replyCount ?? 0, replies.length);
  const canExpand = !nested && (hasMore || replies.length > 0);
  const replyLabel = expanded && replies.length ? '收起回复' : total ? `回复 ${total}` : '查看回复';
  const imageUrl = comment.imageUrl;
  const toggleReplies = () => {
    if (expanded && replies.length) {
      setExpanded(false);
      return;
    }
    setExpanded(true);
    if (!replies.length && hasMore) void loadReplies(loadedPage + 1);
  };
  const replyStats = (
    <>
      <MessageCircle size={14} color={theme.colors.secondaryLabel} />
      <AppText variant="caption1" color="secondaryLabel">
        {replyLabel}
      </AppText>
    </>
  );

  return (
    <View style={nested ? styles.nested : styles.row}>
      <View style={styles.identity}>
        {avatarUrl ? (
          <Image
            source={{ uri: avatarUrl }}
            style={[styles.avatar, nested && styles.small, { backgroundColor: theme.colors.fill }]}
            contentFit="cover"
            cachePolicy="memory-disk"
            onError={() => setAvatarFailed(true)}
          />
        ) : (
          <View
            style={[styles.avatar, nested && styles.small, { backgroundColor: theme.colors.fill }]}
          >
            <AppText variant="footnote" color="secondaryLabel">
              {Array.from(author)[0]}
            </AppText>
          </View>
        )}
        <AppText
          variant={nested ? 'footnote' : 'subheadline'}
          style={styles.author}
          numberOfLines={2}
        >
          {author}
        </AppText>
        {comment.badges?.map((badge, i) => (
          <View key={i} style={[styles.badge, { backgroundColor: theme.colors.fill }]}>
            <AppText variant="caption2" color="secondaryLabel" numberOfLines={1}>
              {badge}
            </AppText>
          </View>
        ))}
        {comment.badgeImages?.map(({ url, aspectRatio }, i) => (
          <Image
            key={url + i}
            source={{ uri: url }}
            style={{ height: 17, aspectRatio }}
            contentFit="contain"
            cachePolicy="memory-disk"
          />
        ))}
      </View>

      {comment.content || comment.replyToName ? (
        <AppText
          variant={nested ? 'subheadline' : 'callout'}
          style={nested ? styles.replyText : styles.content}
          selectable
        >
          {comment.replyToName ? (
            <AppText variant="subheadline" color="secondaryLabel">
              回复 {comment.replyToName}：
            </AppText>
          ) : null}
          {comment.content}
        </AppText>
      ) : null}

      {imageUrl ? (
        <Pressable
          onPress={() => onOpenImage({ uri: imageUrl, alt: author + ' 的评论图片' })}
          accessibilityRole="button"
          accessibilityLabel="查看评论图片"
          style={styles.media}
        >
          <Image
            source={{ uri: imageUrl }}
            style={[styles.image, { backgroundColor: theme.colors.fill }]}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
        </Pressable>
      ) : null}

      {comment.audioUrl ? (
        <Pressable
          onPress={() =>
            Alert.alert('语音评论', '暂不支持在应用内播放语音评论，可在评论网页中收听。')
          }
          accessibilityRole="button"
          style={styles.media}
        >
          <AppText variant="footnote" color="accent">
            语音评论
          </AppText>
        </Pressable>
      ) : null}

      {meta || canExpand || total > 0 || comment.likeCount != null ? (
        <View style={styles.footer}>
          <AppText variant="caption1" color="secondaryLabel" style={styles.time} numberOfLines={2}>
            {meta}
          </AppText>
          {canExpand ? (
            <Pressable
              onPress={toggleReplies}
              disabled={loading || (waiting && !replies.length)}
              accessibilityRole="button"
              accessibilityState={{ expanded, busy: loading }}
              accessibilityLabel={replyLabel}
              hitSlop={6}
              style={styles.stat}
            >
              {loading ? (
                <ActivityIndicator size="small" color={theme.colors.accent} />
              ) : (
                replyStats
              )}
            </Pressable>
          ) : total ? (
            <View style={styles.stat}>{replyStats}</View>
          ) : null}
          {comment.likeCount != null ? (
            <View style={styles.stat} accessible accessibilityLabel={comment.likeCount + ' 个赞'}>
              <ThumbsUp size={14} color={theme.colors.secondaryLabel} />
              <AppText variant="caption1" color="secondaryLabel">
                {comment.likeCount}
              </AppText>
            </View>
          ) : null}
        </View>
      ) : null}

      {(expanded || nested) && (replies.length > 0 || replyError) ? (
        <View style={[styles.replies, { backgroundColor: theme.colors.fill }]}>
          {replies.map((reply) => (
            <CommentRow
              key={reply.id}
              comment={reply}
              depth={depth + 1}
              onOpenImage={onOpenImage}
            />
          ))}
          {replyError ? (
            <AppText variant="footnote" color="secondaryLabel">
              {replyError}
            </AppText>
          ) : null}
          {hasMore && !loading && !waiting ? (
            <Pressable
              onPress={() => void loadReplies(loadedPage + 1)}
              accessibilityRole="button"
              style={styles.more}
            >
              <AppText variant="footnote" color="accent">
                {replyError
                  ? '重试加载回复'
                  : remaining
                    ? `再看 ${remaining} 条回复`
                    : '查看更多回复'}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingTop: 16, paddingBottom: 12 },
  nested: { paddingVertical: 6 },
  identity: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  small: { width: 24, height: 24 },
  author: { fontWeight: '600', flexShrink: 1, maxWidth: '83%' },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5, maxWidth: '100%' },
  content: { marginTop: 8, lineHeight: 24 },
  replyText: { marginTop: 5, lineHeight: 22 },
  media: { marginTop: 8, alignSelf: 'flex-start' },
  image: { width: 112, height: 112, borderRadius: 10 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 5, minHeight: 30 },
  time: { flex: 1 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 30 },
  replies: { marginTop: 6, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 },
  more: { minHeight: 40, justifyContent: 'center', alignSelf: 'flex-start' },
});
