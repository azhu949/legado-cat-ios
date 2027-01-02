import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { ProgressBar } from '@/components/ui/ProgressBar';
import type { BookWithProgress } from '@/domain';
import { bookActionLabel, shelfBookKind } from '@/features/book/bookKind';
import { useAppTheme } from '@/theme';
import { formatPercent } from '@/utils/format';
import { BookshelfCover } from './BookshelfCover';

export const CONTINUE_READING_HEIGHT = 84;
const COVER_WIDTH = 42;
const COVER_HEIGHT = 60;
const CLASSIC_COVER_WIDTH = 104;
const CLASSIC_COVER_HEIGHT = Math.round(CLASSIC_COVER_WIDTH * 1.42);

interface ContinueReadingCardProps {
  book: BookWithProgress;
  classic?: boolean;
  zoomOnOpen?: boolean;
  /**
   * 点按打开阅读页。
   * 外层包了长按菜单时由菜单的链接注入，不必再传。
   */
  onPress?: () => void;
}

/** 顶部续读卡与底部续读栏共用点按跳转和长按菜单。 */
export function ContinueReadingCard({
  book,
  classic = false,
  zoomOnOpen,
  onPress,
}: ContinueReadingCardProps) {
  const theme = useAppTheme();
  const audio = shelfBookKind(book) === 'audio';
  const actionLabel = bookActionLabel(audio, true);
  const progressLabel = audio ? '已听' : '已读';
  const percentText = formatPercent(book.percent);
  const chapter = Math.min(book.progressChapterIndex + 1, book.totalChapters);
  const chapterText =
    book.totalChapters > 0 ? `，第 ${chapter} 章，共 ${book.totalChapters} 章` : '';
  const action = {
    onPress,
    accessibilityRole: 'button',
    accessibilityLabel: `${actionLabel}《${book.title}》${chapterText}，${progressLabel} ${percentText}`,
    accessibilityHint: '长按显示更多操作',
  } as const;

  if (classic) {
    const { colors, layout, radius, spacing } = theme;
    return (
      <Pressable
        {...action}
        style={({ pressed }) => ({
          flexDirection: 'row',
          gap: spacing.lg,
          padding: layout.cardPadding,
          borderRadius: radius.card,
          backgroundColor: colors.fill,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <View style={[styles.classicCover, { shadowColor: colors.shadow }]}>
          <BookshelfCover
            book={book}
            width={CLASSIC_COVER_WIDTH}
            height={CLASSIC_COVER_HEIGHT}
            showAuthor
            zoomOnOpen={zoomOnOpen}
          />
        </View>
        <View style={styles.classicInfo}>
          <View style={{ gap: spacing.xxs }}>
            <AppText variant="footnote" color="secondaryLabel">
              {audio ? '最近听书' : '最近阅读'}
            </AppText>
            <AppText variant="title3" numberOfLines={2}>
              {book.title}
            </AppText>
            <AppText variant="subheadline" color="secondaryLabel" numberOfLines={1}>
              {book.author ?? '未知作者'}
            </AppText>
          </View>
          <View style={{ marginTop: spacing.md }}>
            <View style={[styles.meta, { gap: spacing.sm }]}>
              <View style={{ flex: 1 }}>
                <ProgressBar ratio={book.percent} height={4} />
              </View>
              <AppText variant="caption1" color="secondaryLabel">
                {percentText}
              </AppText>
            </View>
            {book.totalChapters > 0 ? (
              <AppText variant="caption1" color="tertiaryLabel" style={{ marginTop: spacing.xxs }}>
                第 {chapter} / {book.totalChapters} 章
              </AppText>
            ) : null}
            <View
              style={[
                styles.classicButton,
                {
                  marginTop: spacing.md,
                  paddingHorizontal: spacing.lg,
                  backgroundColor: colors.accent,
                  borderRadius: radius.pill,
                },
              ]}
            >
              <AppText variant="subheadline" color="onAccent" style={{ fontWeight: '600' }}>
                {actionLabel}
              </AppText>
            </View>
          </View>
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable
      {...action}
      style={({ pressed }) => [
        styles.card,
        {
          paddingHorizontal: theme.layout.screenPadding,
          backgroundColor: pressed ? theme.colors.fill : theme.colors.surface,
          gap: theme.spacing.md,
        },
      ]}
    >
      <View style={[styles.cover, { shadowColor: theme.colors.shadow }]}>
        <BookshelfCover
          book={book}
          width={COVER_WIDTH}
          height={COVER_HEIGHT}
          zoomOnOpen={zoomOnOpen}
        />
      </View>
      <View style={styles.info}>
        <AppText variant="headline" numberOfLines={1} maxFontSizeMultiplier={1.25}>
          {book.title}
        </AppText>
        <View style={styles.meta}>
          {book.author ? (
            <AppText
              variant="footnote"
              color="secondaryLabel"
              maxFontSizeMultiplier={1.2}
              numberOfLines={1}
              style={styles.author}
            >
              {book.author}
            </AppText>
          ) : null}
          <AppText
            variant="footnote"
            color="secondaryLabel"
            maxFontSizeMultiplier={1.2}
            numberOfLines={1}
          >
            {book.author ? ' · ' : ''}
            {progressLabel} {percentText}
          </AppText>
        </View>
        <View style={{ marginTop: theme.spacing.xs }}>
          <ProgressBar ratio={book.percent} height={3} />
        </View>
      </View>
      <View
        style={[
          styles.button,
          { backgroundColor: theme.colors.label, borderRadius: theme.radius.pill },
        ]}
      >
        <AppText
          variant="subheadline"
          numberOfLines={1}
          maxFontSizeMultiplier={1.15}
          style={{ fontWeight: '600', color: theme.colors.background }}
        >
          {actionLabel}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  classicCover: {
    width: CLASSIC_COVER_WIDTH,
    height: CLASSIC_COVER_HEIGHT,
    shadowOpacity: 1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  classicInfo: { flex: 1, justifyContent: 'space-between' },
  classicButton: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
  card: {
    height: CONTINUE_READING_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
  },
  cover: {
    width: COVER_WIDTH,
    height: COVER_HEIGHT,
    shadowOpacity: 1,
    shadowRadius: 3,
    shadowOffset: { width: 1, height: 2 },
  },
  info: { flex: 1, gap: 3 },
  meta: { flexDirection: 'row', alignItems: 'center' },
  author: { flexShrink: 1 },
  button: { paddingHorizontal: 15, height: 38, justifyContent: 'center' },
});
