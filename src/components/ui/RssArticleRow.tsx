import { Pressable, StyleSheet, View } from 'react-native';

import { RssArticleCover } from '@/features/rss/RssArticleCover';
import {
  rssArticleColumns,
  rssArticlePreview,
  type RssArticleRowProps,
} from '@/features/rss/rssArticleRows';
import type { RssArticle } from '@/services/rss';
import { useAppTheme } from '@/theme';
import { AppText } from './AppText';

export function RssArticleRow({ items, source, readLinks, onOpen }: RssArticleRowProps) {
  const theme = useAppTheme();
  const layout = source.articleStyle;
  const columns = rssArticleColumns(items, layout);
  const renderItem = (item: RssArticle) => {
    const { read, summary, image, meta } = rssArticlePreview(item, source, readLinks);
    const cover = image ? <RssArticleCover key={image} source={source} url={image} /> : null;
    return (
      <Pressable
        key={item.link}
        onPress={() => onOpen(item)}
        accessibilityRole="button"
        accessibilityLabel={(read ? '已读，' : '') + item.title}
        style={({ pressed }) => [
          styles.cell,
          layout === 0 && styles.list,
          {
            borderBottomColor: theme.colors.separator,
            borderBottomWidth: columns.length === 1 ? theme.layout.hairline : 0,
            opacity: pressed ? 0.65 : 1,
            paddingVertical: columns.length === 1 ? theme.spacing.md : theme.spacing.sm,
          },
        ]}
      >
        {layout !== 0 && cover}
        <View style={[styles.text, layout === 0 && styles.column]}>
          <AppText
            variant={columns.length === 1 ? 'body' : 'footnote'}
            numberOfLines={2}
            color={read ? 'tertiaryLabel' : 'label'}
          >
            {item.title}
          </AppText>
          {summary ? (
            <AppText variant="caption1" color="secondaryLabel" numberOfLines={2}>
              {summary}
            </AppText>
          ) : null}
          {meta ? (
            <AppText variant="caption2" color="tertiaryLabel" numberOfLines={1}>
              {meta}
            </AppText>
          ) : null}
        </View>
        {layout === 0 && cover}
      </Pressable>
    );
  };
  return (
    <View style={[styles.row, { paddingHorizontal: theme.layout.cardPadding }]}>
      {columns.map((entries, column) => (
        <View key={column} style={styles.column}>
          {entries.map(renderItem)}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  column: { flex: 1, minWidth: 0 },
  cell: { gap: 8 },
  list: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { gap: 4 },
});
