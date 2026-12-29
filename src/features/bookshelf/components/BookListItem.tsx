import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type { BookWithProgress } from '@/domain';
import { useAppTheme } from '@/theme';
import { formatPercent, formatRelativeTime } from '@/utils/format';
import { BookshelfCover } from './BookshelfCover';
import { BOOK_SELECTION_MARK_SIZE, BookSelectionMark } from './BookSelectionMark';

// 列表封面稍微加宽，并减少行内上下留白，让封面在信息密集的列表里更醒目。
const COVER_WIDTH = 60;
const COVER_HEIGHT = 82;

interface BookListItemProps {
  book: BookWithProgress;
  /** 行底分隔线，从书名起始处开始；分组里最后一行不显示 */
  showDivider?: boolean;
  zoomOnOpen?: boolean;
  /**
   * 点按。普通模式下由外层长按菜单的链接注入（打开阅读页），不必再传；
   * 批量选择模式下传入，用于切换选中。
   */
  onPress?: () => void;
  /** 批量选择模式：行首显示勾选标记 */
  selectionMode?: boolean;
  selected?: boolean;
}

export function BookListItem({
  book,
  showDivider = false,
  zoomOnOpen,
  onPress,
  selectionMode = false,
  selected = false,
}: BookListItemProps) {
  const theme = useAppTheme();
  const isOnlineBook = book.format === 'online';
  const chapterLabel =
    isOnlineBook && book.totalChapters === 0 ? '目录未加载' : `共 ${book.totalChapters} 章`;
  // 打开过就算开始阅读，哪怕进度四舍五入后还是 0%
  const started = book.lastReadAt !== null || book.percent > 0;
  const progressText = started ? `已读 ${formatPercent(book.percent)}` : '未读';
  const detailText =
    !isOnlineBook && book.latestChapterTitle
      ? `${progressText} · ${book.latestChapterTitle}`
      : progressText;
  const unreadChapterCount = Math.max(0, book.newChapterCount);
  const unreadChapterLabel = unreadChapterCount > 99 ? '99+' : `${unreadChapterCount}`;
  const latestChapterText = book.latestChapterTitle
    ? `${formatRelativeTime(book.latestChapterUpdatedAt ?? book.updatedAt).replace(/\s+/g, '')}：${book.latestChapterTitle}`
    : null;
  const contentPaddingRight = !selectionMode && isOnlineBook && unreadChapterCount > 0 ? 42 : 0;
  // 分隔线与 iOS 列表一样从书名起始处开始，选择模式下行首多出勾选标记
  const markInset = selectionMode ? BOOK_SELECTION_MARK_SIZE + theme.spacing.md : 0;
  const dividerInset = theme.layout.cardPadding + markInset + COVER_WIDTH + theme.spacing.md;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${book.title}，${book.author ?? '未知作者'}，${chapterLabel}，${progressText}`}
      accessibilityHint={selectionMode ? '点击选择或取消选择' : '长按显示更多操作'}
      accessibilityState={selectionMode ? { selected } : undefined}
      style={({ pressed }) => [
        styles.container,
        {
          paddingHorizontal: theme.layout.cardPadding,
          paddingVertical: theme.spacing.sm,
          // 与所在卡片同色，按下时换成填充色；长按弹出菜单时被抬起的整行也带着这层底色
          backgroundColor: pressed ? theme.colors.fill : theme.colors.surface,
        },
      ]}
    >
      {selectionMode ? (
        <View style={{ marginRight: theme.spacing.md }}>
          <BookSelectionMark selected={selected} />
        </View>
      ) : null}

      <BookshelfCover
        book={book}
        width={COVER_WIDTH}
        height={COVER_HEIGHT}
        zoomOnOpen={zoomOnOpen}
      />

      <View
        style={[
          styles.content,
          {
            marginLeft: theme.spacing.md,
            paddingRight: contentPaddingRight,
          },
        ]}
      >
        <AppText variant="headline" numberOfLines={1}>
          {book.title}
        </AppText>

        <View style={styles.authorRow}>
          <AppText variant="footnote" color="tertiaryLabel" numberOfLines={1} style={styles.author}>
            {book.author ?? '未知作者'}
          </AppText>

          <AppText variant="footnote" color="tertiaryLabel" style={styles.authorSeparator}>
            ·
          </AppText>
          <AppText variant="footnote" color="tertiaryLabel" numberOfLines={1}>
            {chapterLabel}
          </AppText>
        </View>

        <AppText
          variant="footnote"
          color="tertiaryLabel"
          numberOfLines={1}
          style={{ marginTop: theme.spacing.xs }}
        >
          {detailText}
        </AppText>

        {isOnlineBook ? (
          <>
            <AppText
              variant="footnote"
              color="tertiaryLabel"
              numberOfLines={1}
              style={{ marginTop: theme.spacing.xs }}
            >
              来源：{book.sourceName ?? '未知来源'}
            </AppText>

            {latestChapterText ? (
              <AppText
                variant="footnote"
                color="tertiaryLabel"
                numberOfLines={1}
                style={{ marginTop: theme.spacing.xs }}
              >
                {latestChapterText}
              </AppText>
            ) : null}
          </>
        ) : null}
      </View>

      {!selectionMode && isOnlineBook && unreadChapterCount > 0 ? (
        <View
          style={[
            styles.updateBadge,
            {
              top: theme.spacing.sm,
              right: theme.layout.cardPadding,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.accent,
            },
          ]}
        >
          <AppText variant="caption2" color="onAccent" style={styles.badgeLabel}>
            {unreadChapterLabel}
          </AppText>
        </View>
      ) : null}

      {showDivider ? (
        <View
          pointerEvents="none"
          style={[
            styles.divider,
            {
              left: dividerInset,
              height: theme.layout.hairline,
              backgroundColor: theme.colors.separator,
            },
          ]}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  content: {
    flex: 1,
  },
  author: {
    flexShrink: 1,
  },
  authorSeparator: {
    marginHorizontal: 6,
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  updateBadge: {
    position: 'absolute',
    minWidth: 22,
    paddingHorizontal: 6,
    paddingVertical: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeLabel: {
    fontWeight: '600',
  },
  divider: {
    position: 'absolute',
    right: 0,
    bottom: 0,
  },
});
