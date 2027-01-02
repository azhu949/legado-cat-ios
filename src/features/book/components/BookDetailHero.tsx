import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { BOOK_KIND_LABELS } from '@/features/book/bookKind';
import { BookCover } from '@/features/bookshelf/components/BookCover';
import { coverToneIndex } from '@/features/bookshelf/utils/coverTone';
import { useAppTheme, withReaderColorAlpha } from '@/theme';

import { BookDetailScroll } from './BookDetailScroll';

export interface BookDetailTag {
  label: string;
  onPress?: () => void;
  onLongPress?: () => void;
}

function formatWordCountLabel(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  const text = String(value).trim();

  if (text.length === 0) {
    return null;
  }

  return text.endsWith('字') ? text : `${text} 字`;
}

interface BookDetailHeroProps {
  category?: keyof typeof BOOK_KIND_LABELS;
  title: string;
  author?: string | null;
  coverUrl?: string | null;
  /** 用于没有封面时稳定选择占位配色。 */
  toneKey: string;
  tags?: readonly BookDetailTag[];
  kind?: string | null;
  status?: string;
  serialStatus?: string | null;
  chapterCount?: number | null;
  wordCount?: string | number | null;
  notice?: string | null;
  onTitlePress?: () => void;
  onTitleLongPress?: () => void;
  onAuthorPress?: () => void;
  onAuthorLongPress?: () => void;
}

export function BookDetailHero({
  category,
  title,
  author,
  coverUrl,
  toneKey,
  tags = [],
  kind,
  status,
  serialStatus,
  chapterCount,
  wordCount,
  notice,
  onTitlePress,
  onTitleLongPress,
  onAuthorPress,
  onAuthorLongPress,
}: BookDetailHeroProps) {
  const { colors, layout, spacing, coverTones } = useAppTheme();
  const { width } = useWindowDimensions();
  const page = Math.min(width, layout.maxContentWidth);
  const coverWidth = Math.min(138, Math.round(page * 0.31));
  const coverHeight = Math.round(coverWidth * 1.44);
  const summary = [
    category && BOOK_KIND_LABELS[category],
    serialStatus,
    category === 'audio' ? null : formatWordCountLabel(wordCount),
    typeof chapterCount === 'number' ? `${chapterCount} 章` : null,
  ]
    .filter(Boolean)
    .join('  ·  ');
  const titleText = (
    <AppText
      variant="title1"
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.65}
      maxFontSizeMultiplier={1.3}
      style={styles.title}
    >
      {title}
    </AppText>
  );
  const byline = (
    <AppText variant="callout" numberOfLines={1}>
      {author?.trim()
        ? author.trim() + (category === 'audio' || author.trim().endsWith('著') ? '' : '  著')
        : '未知作者'}
    </AppText>
  );

  return (
    <View style={styles.hero}>
      <View pointerEvents="none" style={[styles.scroll, { left: -spacing.xxl }]}>
        <BookDetailScroll width={page} />
      </View>
      <View
        style={[
          styles.cover,
          {
            width: coverWidth,
            height: coverHeight,
            backgroundColor: colors.background,
            shadowColor: colors.shadow,
          },
        ]}
      >
        <View
          style={[
            styles.pages,
            { backgroundColor: colors.background, borderColor: colors.separator },
          ]}
        />
        <BookCover
          title={title}
          author={author ?? undefined}
          coverUrl={coverUrl}
          width={coverWidth}
          height={coverHeight}
          borderRadius={4}
          toneIndex={coverToneIndex(toneKey, coverTones.length)}
        />
        <View
          style={[
            styles.spine,
            {
              backgroundColor: colors.shadow,
              borderColor: withReaderColorAlpha(colors.background, 0.3),
            },
          ]}
        />
      </View>
      <View style={[styles.info, { paddingBottom: page * 0.215 }]}>
        {onTitlePress || onTitleLongPress ? (
          <Pressable
            onPress={onTitlePress}
            onLongPress={onTitleLongPress}
            accessibilityRole="button"
            accessibilityLabel={`书名 ${title}`}
          >
            {titleText}
          </Pressable>
        ) : (
          titleText
        )}
        {tags.length ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tags}
          >
            {tags.map((tag) => (
              <Pressable
                key={tag.label}
                accessibilityRole="button"
                onPress={tag.onPress}
                onLongPress={tag.onLongPress}
                style={({ pressed }) => [styles.tag, { opacity: pressed ? 0.55 : 1 }]}
              >
                <AppText variant="footnote" color="accent" style={styles.kind}>
                  {tag.label}
                </AppText>
              </Pressable>
            ))}
          </ScrollView>
        ) : kind ? (
          <AppText variant="footnote" color="accent" style={styles.kind} numberOfLines={1}>
            {kind}
          </AppText>
        ) : null}
        {onAuthorPress || onAuthorLongPress ? (
          <Pressable
            onPress={onAuthorPress}
            onLongPress={onAuthorLongPress}
            accessibilityRole="button"
            accessibilityLabel={`作者 ${author ?? '未知作者'}`}
          >
            {byline}
          </Pressable>
        ) : (
          byline
        )}
        {summary ? (
          <AppText variant="footnote" color="secondaryLabel">
            {summary}
          </AppText>
        ) : null}
        {status ? (
          <AppText variant="caption1" color="secondaryLabel">
            {status}
          </AppText>
        ) : null}
        {notice ? (
          <AppText variant="caption1" color="accent">
            {notice}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'flex-start', paddingTop: 22, gap: 24 },
  scroll: { position: 'absolute', bottom: 0 },
  cover: {
    alignSelf: 'center',
    marginLeft: 5,
    marginBottom: 34,
    borderRadius: 4,
    transform: [{ rotate: '-4deg' }],
    shadowOpacity: 1,
    shadowRadius: 8,
    shadowOffset: { width: 4, height: 7 },
  },
  pages: {
    position: 'absolute',
    top: 4,
    bottom: -4,
    left: 3,
    right: -3,
    borderRadius: 4,
    borderWidth: 1,
  },
  spine: {
    position: 'absolute',
    left: 3,
    width: 5,
    top: 0,
    bottom: 0,
    borderRightWidth: 1,
  },
  info: { flex: 1, gap: 9, paddingTop: 5 },
  kind: { fontWeight: '600', letterSpacing: 1 },
  tags: { gap: 15 },
  tag: { minHeight: 34, justifyContent: 'center' },
  title: {
    fontFamily: 'Songti SC',
    fontWeight: '700',
    fontSize: 32,
    lineHeight: 40,
    letterSpacing: 0.8,
  },
});
