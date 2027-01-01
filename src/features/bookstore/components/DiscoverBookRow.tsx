import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type { SourceSearchBook } from '@/engine/source/legadoSearch';
import { BookCover } from '@/features/bookshelf/components/BookCover';
import { coverToneIndex } from '@/features/bookshelf/utils/coverTone';
import { useAppTheme } from '@/theme';

interface Props {
  book: SourceSearchBook;
  canOpen: boolean;
  onPress: () => void;
  rank?: number;
  sources?: string;
}

export function DiscoverBookRow({ book, canOpen, onPress, rank, sources }: Props) {
  const theme = useAppTheme();
  const description = book.intro?.trim() || book.latestChapter || book.updateTime;
  const byline = [book.author, book.kind, book.wordCount].filter(Boolean).join(' · ');
  const label = [rank && '第 ' + rank + ' 名', book.name, byline, sources]
    .filter(Boolean)
    .join('，');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !canOpen }}
      disabled={!canOpen}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          paddingVertical: theme.spacing.md,
          gap: theme.spacing.md,
          borderBottomWidth: theme.layout.hairline,
          borderBottomColor: theme.colors.separator,
          opacity: !canOpen ? 0.6 : pressed ? 0.7 : 1,
        },
      ]}
    >
      <BookCover
        title={book.name}
        author={book.author ?? undefined}
        coverUrl={book.coverUrl}
        toneIndex={coverToneIndex(book.bookUrl ?? book.name, theme.coverTones.length)}
        width={65}
        height={91}
        borderRadius={theme.radius.xs}
      />
      <View style={{ flex: 1, minWidth: 0, gap: theme.spacing.xs }}>
        <AppText variant="callout" numberOfLines={2} style={{ fontWeight: '600' }}>
          {rank ? rank + '. ' : ''}
          {book.name}
        </AppText>
        {description ? (
          <AppText variant="footnote" color="secondaryLabel" numberOfLines={2}>
            {description}
          </AppText>
        ) : null}
        {byline ? (
          <AppText variant="caption1" color="secondaryLabel" numberOfLines={1}>
            {byline}
          </AppText>
        ) : null}
        {sources ? (
          <AppText variant="caption1" color="accent" numberOfLines={1}>
            {sources}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
});
