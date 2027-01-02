import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type { BookWithProgress } from '@/domain';
import { BOOK_KIND_LABELS, shelfBookKind } from '@/features/book/bookKind';
import { useAppTheme } from '@/theme';
import { formatPercent, formatRelativeTime } from '@/utils/format';
import { BoundBookshelfCover } from './BookshelfCover';
import { BOOK_SELECTION_MARK_SIZE, BookSelectionMark } from './BookSelectionMark';
import { LIST_LEDGE_HEIGHT, ShelfLedge } from './BookshelfRows';

const COVER_HEIGHT = 142;
const LINE_PROPS = { numberOfLines: 1, ellipsizeMode: 'tail', maxFontSizeMultiplier: 1.2 } as const;
const FORMAT_NAMES = { txt: '本地 TXT', epub: '本地 EPUB', rss: 'RSS 订阅' };

interface BookListItemProps {
  book: BookWithProgress;
  index: number;
  classic?: boolean;
  showDivider?: boolean;
  /** 扣除页面左右留白后的可用宽度，与网格共用。 */
  contentWidth: number;
  zoomOnOpen?: boolean;
  /** 普通模式由长按菜单的链接注入，批量选择时切换选中。 */
  onPress?: () => void;
  selectionMode?: boolean;
  selected?: boolean;
}

export function BookListItem({
  book,
  index,
  classic = false,
  showDivider = false,
  contentWidth,
  zoomOnOpen,
  onPress,
  selectionMode = false,
  selected = false,
}: BookListItemProps) {
  const { colors, layout, radius, spacing } = useAppTheme();
  const narrow = contentWidth < 320;
  const coverWidth = Math.min(112, Math.round(contentWidth * 0.32));
  const author = book.author?.trim() || '未知作者';
  const chapterLabel =
    book.format === 'online' && book.totalChapters === 0
      ? '目录未加载'
      : `共 ${book.totalChapters} 章`;
  const sourceName =
    book.format === 'online' ? book.sourceName?.trim() || '未知来源' : FORMAT_NAMES[book.format];
  const latestChapter = book.latestChapterTitle?.trim();
  const updateTime =
    book.format === 'online' && latestChapter
      ? formatRelativeTime(book.latestChapterUpdatedAt ?? book.updatedAt)
      : null;
  const updates = book.format === 'online' || book.format === 'rss' ? book.newChapterCount : 0;
  // 打开过就算开始阅读，哪怕进度四舍五入后还是 0%。
  const started = book.lastReadAt !== null || book.percent > 0;
  const kind = shelfBookKind(book);
  const audio = kind === 'audio';
  const progress = started
    ? `${audio ? '已听' : '已读'} ${formatPercent(book.percent)}`
    : audio
      ? '未听'
      : '未读';
  const label = [
    BOOK_KIND_LABELS[kind],
    book.title,
    author,
    chapterLabel,
    updates > 0 && `新增 ${updates} 章`,
    latestChapter,
    updateTime && `${updateTime}更新`,
    sourceName,
    progress,
  ]
    .filter(Boolean)
    .join('，');

  const action = {
    onPress,
    accessibilityRole: 'button',
    accessibilityLabel: label,
    accessibilityHint: selectionMode ? '点击选择或取消选择' : '长按显示更多操作',
    accessibilityState: selectionMode ? { selected } : undefined,
  } as const;
  const badge =
    !selectionMode && updates > 0 ? (
      <View
        style={[styles.updateBadge, { borderRadius: radius.pill, backgroundColor: colors.accent }]}
      >
        <AppText {...LINE_PROPS} variant="caption2" color="onAccent" style={styles.badgeLabel}>
          {updates > 99 ? '99+' : String(updates)}
        </AppText>
      </View>
    ) : null;
  const authorLine = (
    <View style={styles.line}>
      <AppText {...LINE_PROPS} variant="footnote" color="secondaryLabel" style={styles.author}>
        {author}
      </AppText>
      <AppText {...LINE_PROPS} variant="footnote" color="secondaryLabel">
        · {chapterLabel}
      </AppText>
    </View>
  );

  if (classic) {
    const classicCoverWidth = narrow ? 72 : 80;
    const markInset = selectionMode ? BOOK_SELECTION_MARK_SIZE + spacing.md : 0;
    const online = book.format === 'online';
    return (
      <Pressable
        {...action}
        style={({ pressed }) => [
          styles.classicRow,
          {
            paddingHorizontal: layout.cardPadding,
            paddingVertical: spacing.sm,
            gap: spacing.md,
            backgroundColor: pressed ? colors.accentSoft : colors.fill,
          },
        ]}
      >
        {selectionMode ? <BookSelectionMark selected={selected} /> : null}
        <BoundBookshelfCover
          flat
          book={book}
          kind={selectionMode ? undefined : kind}
          width={classicCoverWidth}
          height={Math.round(classicCoverWidth * 1.42)}
          zoomOnOpen={zoomOnOpen}
        />
        <View style={styles.flex}>
          <View style={styles.line}>
            <AppText {...LINE_PROPS} variant="headline" style={styles.flex}>
              {book.title}
            </AppText>
            {badge}
          </View>
          <View style={{ marginTop: spacing.xxs }}>{authorLine}</View>
          <View style={{ marginTop: spacing.xs, gap: spacing.xs }}>
            <AppText {...LINE_PROPS} variant="footnote" color="secondaryLabel">
              {!online && latestChapter ? `${progress} · ${latestChapter}` : progress}
            </AppText>
            {online ? (
              <AppText {...LINE_PROPS} variant="footnote" color="secondaryLabel">
                来源：{sourceName}
              </AppText>
            ) : null}
            {online && latestChapter && updateTime ? (
              <AppText {...LINE_PROPS} variant="footnote" color="secondaryLabel">
                {`${updateTime.replace(/\s+/g, '')}：${latestChapter}`}
              </AppText>
            ) : null}
          </View>
        </View>
        {showDivider ? (
          <View
            pointerEvents="none"
            style={[
              styles.divider,
              {
                left: layout.cardPadding + markInset + classicCoverWidth + spacing.md,
                height: layout.hairline,
                backgroundColor: colors.separator,
              },
            ]}
          />
        ) : null}
      </Pressable>
    );
  }

  return (
    <Pressable
      {...action}
      style={({ pressed }) => [
        styles.container,
        {
          paddingTop: spacing.md,
          paddingLeft: layout.screenPadding + (narrow ? 0 : spacing.sm),
          paddingRight: layout.screenPadding,
          gap: narrow ? spacing.lg : spacing.xxl,
          backgroundColor: pressed ? colors.fill : 'transparent',
        },
      ]}
    >
      <ShelfLedge index={index} compact />
      <BoundBookshelfCover
        book={book}
        kind={kind}
        width={coverWidth}
        height={COVER_HEIGHT}
        zoomOnOpen={zoomOnOpen}
        selectionMode={selectionMode}
        selected={selected}
      />

      <View style={styles.content}>
        <View style={styles.line}>
          <AppText {...LINE_PROPS} variant="title2" style={styles.title}>
            {book.title}
          </AppText>
          {badge}
        </View>

        <View style={styles.details}>
          {authorLine}
          {latestChapter ? (
            <View style={styles.line}>
              <SymbolView name="bookmark.fill" size={13} tintColor={colors.accent} />
              <AppText
                {...LINE_PROPS}
                variant="footnote"
                color="secondaryLabel"
                style={styles.flex}
              >
                {latestChapter}
              </AppText>
            </View>
          ) : null}
        </View>

        <View style={styles.line}>
          <AppText {...LINE_PROPS} variant="footnote" color="secondaryLabel" style={styles.flex}>
            {sourceName}
          </AppText>
          <AppText {...LINE_PROPS} variant="footnote" color="accent" style={styles.progress}>
            {progress}
          </AppText>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  classicRow: { flexDirection: 'row', alignItems: 'center' },
  divider: { position: 'absolute', right: 0, bottom: 0 },
  container: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    // 书底压住台面 2pt，字号放大撑高文字区时仍贴着层板。
    paddingBottom: LIST_LEDGE_HEIGHT - 2,
  },
  content: {
    flex: 1,
    minHeight: COVER_HEIGHT,
    paddingTop: 8,
    paddingBottom: 12,
    justifyContent: 'space-between',
    gap: 4,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontFamily: 'Songti SC',
    flexShrink: 1,
  },
  updateBadge: {
    minWidth: 18,
    minHeight: 18,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeLabel: { fontWeight: '600' },
  details: { gap: 8 },
  author: { flexShrink: 1 },
  flex: { flex: 1 },
  progress: { fontWeight: '500' },
});
