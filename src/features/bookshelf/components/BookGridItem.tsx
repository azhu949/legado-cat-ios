import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type { BookWithProgress } from '@/domain';
import { BOOK_KIND_LABELS, shelfBookKind } from '@/features/book/bookKind';
import { useAppTheme, withReaderColorAlpha } from '@/theme';
import { formatPercent } from '@/utils/format';
import { BoundBookshelfCover } from './BookshelfCover';
import { ShelfBookTitle } from './BookshelfRows';

interface BookGridItemProps {
  book: BookWithProgress;
  width: number;
  classic?: boolean;
  current?: boolean;
  zoomOnOpen?: boolean;
  /**
   * 点按。普通模式下由外层长按菜单的链接注入（打开阅读页），不必再传；
   * 批量选择模式下传入，用于切换选中。
   */
  onPress?: () => void;
  /** 批量选择模式：封面右下角显示勾选标记 */
  selectionMode?: boolean;
  selected?: boolean;
}

export function BookGridItem({
  book,
  width,
  classic = false,
  current = false,
  zoomOnOpen,
  onPress,
  selectionMode = false,
  selected = false,
}: BookGridItemProps) {
  const theme = useAppTheme();
  const kind = shelfBookKind(book);
  const audio = kind === 'audio';
  const coverHeight = Math.round(width * (classic ? 1.42 : 1.48));
  const shadow = withReaderColorAlpha(theme.colors.shadow, 1);
  // 打开过就算开始阅读，哪怕进度四舍五入后还是 0%
  const started = book.lastReadAt !== null || book.percent > 0;
  const percentText = formatPercent(book.percent);
  const updates = book.newChapterCount > 0 ? `，新增 ${book.newChapterCount} 章` : '';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${BOOK_KIND_LABELS[kind]}，${book.title}，${book.author ?? '未知作者'}${started ? `，${audio ? '已听' : '已读'} ${percentText}` : ''}${updates}`}
      accessibilityHint={selectionMode ? '点击选择或取消选择' : '长按显示更多操作'}
      accessibilityState={selectionMode ? { selected } : undefined}
      style={({ pressed }) => ({ width, opacity: pressed ? 0.76 : 1 })}
    >
      <BoundBookshelfCover
        book={book}
        kind={kind}
        width={width}
        height={coverHeight}
        flat={classic}
        showAuthor
        zoomOnOpen={zoomOnOpen}
        selectionMode={selectionMode}
        selected={selected}
      >
        {current && !classic ? (
          <View
            pointerEvents="none"
            style={[styles.ribbon, { backgroundColor: theme.colors.accent, shadowColor: shadow }]}
          />
        ) : null}

        {book.newChapterCount > 0 ? (
          <View
            style={[
              styles.updateBadge,
              { backgroundColor: theme.colors.accent, borderRadius: theme.radius.pill },
            ]}
          >
            <AppText
              variant="caption2"
              color="onAccent"
              maxFontSizeMultiplier={1.2}
              style={styles.badgeLabel}
            >
              {book.newChapterCount > 99 ? '99+' : `+${book.newChapterCount}`}
            </AppText>
          </View>
        ) : null}
      </BoundBookshelfCover>
      {classic ? (
        <>
          <AppText variant="subheadline" numberOfLines={1} style={{ marginTop: theme.spacing.sm }}>
            {book.title}
          </AppText>
          <View style={[styles.meta, { gap: theme.spacing.xs }]}>
            <AppText
              variant="caption1"
              color="secondaryLabel"
              numberOfLines={1}
              style={styles.author}
            >
              {book.author ?? '未知作者'}
            </AppText>
            {started ? (
              <AppText variant="caption1" color="tertiaryLabel" numberOfLines={1}>
                {percentText}
              </AppText>
            ) : null}
          </View>
        </>
      ) : (
        <ShelfBookTitle title={book.title} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  author: { flex: 1 },
  ribbon: {
    position: 'absolute',
    top: -4,
    left: 11,
    width: 9,
    height: 18,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    shadowOpacity: 0.22,
    shadowRadius: 1,
    shadowOffset: { width: 1, height: 1 },
  },
  updateBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 22,
    paddingHorizontal: 6,
    paddingVertical: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeLabel: { fontWeight: '600' },
});
