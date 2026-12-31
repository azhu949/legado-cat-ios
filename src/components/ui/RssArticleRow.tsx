import { Button, HStack, RNHostView, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  accessibilityValue,
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  listRowBackground,
  listRowSeparator,
  listRowSeparatorTint,
  multilineTextAlignment,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';

import { RssArticleCover } from '@/features/rss/RssArticleCover';
import {
  rssArticleColumns,
  rssArticlePreview,
  type RssArticleRowProps,
} from '@/features/rss/rssArticleRows';
import type { RssArticle } from '@/services/rss';
import { useAppTheme } from '@/theme';

/** 同一行可能容纳多篇文章。每篇独立响应点按，封面沿用订阅源的解码规则。 */
export function RssArticleRow({ items, source, readLinks, onOpen }: RssArticleRowProps) {
  const { colors, spacing, layout } = useAppTheme();
  const columns = rssArticleColumns(items, source.articleStyle);
  const thumbnail = source.articleStyle === 0;
  const grid = columns.length > 1;
  const row = [
    listRowBackground(colors.fill),
    grid ? listRowSeparator('hidden') : listRowSeparatorTint(colors.separator),
  ];
  const renderArticle = (item: RssArticle) => {
    const { read, summary, image, meta } = rssArticlePreview(item, source, readLinks);
    const cover = image ? (
      <RNHostView key={image} matchContents={thumbnail ? true : { vertical: true }}>
        <View collapsable={false} pointerEvents="none" accessibilityElementsHidden>
          <RssArticleCover source={source} url={image} />
        </View>
      </RNHostView>
    ) : null;
    const label = (
      <VStack
        alignment="leading"
        spacing={spacing.xs}
        modifiers={[frame({ minWidth: 0, maxWidth: Infinity, alignment: 'leading' })]}
      >
        {!thumbnail && cover}
        <Text
          modifiers={[
            font({ textStyle: grid ? 'footnote' : 'body' }),
            foregroundStyle(read ? colors.secondaryLabel : colors.label),
            lineLimit(2),
          ]}
        >
          {item.title}
        </Text>
        {summary ? (
          <Text
            modifiers={[
              font({ textStyle: 'caption' }),
              foregroundStyle(colors.secondaryLabel),
              lineLimit(2),
            ]}
          >
            {summary}
          </Text>
        ) : null}
        {meta ? (
          <Text
            modifiers={[
              font({ textStyle: 'caption2' }),
              foregroundStyle(colors.secondaryLabel),
              lineLimit(1),
            ]}
          >
            {meta}
          </Text>
        ) : null}
      </VStack>
    );

    return (
      <Button
        key={item.link}
        onPress={() => onOpen(item)}
        modifiers={[
          ...(grid ? [] : row),
          buttonStyle('plain'),
          accessibilityLabel(item.title),
          accessibilityValue([meta, summary].filter(Boolean).join('，')),
        ]}
      >
        <HStack
          spacing={spacing.md}
          modifiers={[
            frame({
              minWidth: 0,
              maxWidth: Infinity,
              minHeight: layout.minTouchTarget,
              alignment: 'leading',
            }),
            multilineTextAlignment('leading'),
            contentShape(shapes.rectangle()),
          ]}
        >
          {label}
          {thumbnail && cover}
        </HStack>
      </Button>
    );
  };

  if (!grid) return renderArticle(items[0]);

  return (
    <HStack alignment="top" spacing={spacing.md} modifiers={row}>
      {columns.map((entries, column) => (
        <VStack
          key={column}
          spacing={spacing.lg}
          modifiers={[frame({ minWidth: 0, maxWidth: Infinity })]}
        >
          {entries.map(renderArticle)}
        </VStack>
      ))}
    </HStack>
  );
}
