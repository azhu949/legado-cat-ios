import { Button, HStack, SwipeActions, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityElement,
  accessibilityLabel,
  accessibilityValue,
  buttonStyle,
  contentShape,
  disabled,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  listRowBackground,
  listRowSeparatorTint,
  shapes,
} from '@expo/ui/swift-ui/modifiers';

import type { ReadingHistoryEntry } from '@/services/readingHistory';
import { useAppTheme } from '@/theme';
import { ReadingHistoryCover } from './ReadingHistoryCover';

interface ReadingHistoryRowProps {
  entry: ReadingHistoryEntry;
  meta: string;
  editing: boolean;
  busy: boolean;
  onOpen: () => void;
  onRemove: () => void;
}

export function ReadingHistoryRow({
  entry,
  meta,
  editing,
  busy,
  onOpen,
  onRemove,
}: ReadingHistoryRowProps) {
  const { colors, layout, spacing } = useAppTheme();
  const author = entry.bookAuthor || '未知作者';
  const chapter = entry.chapterTitle ? `上次读到：${entry.chapterTitle}` : null;
  const detailStyle = [
    font({ textStyle: 'caption' }),
    foregroundStyle(colors.secondaryLabel),
    lineLimit(1),
  ];
  const rowStyle = [listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)];
  const detail = [author, chapter, meta].filter(Boolean).join('，');
  const content = (
    <HStack
      spacing={spacing.md}
      modifiers={[
        frame({ maxWidth: layout.maxContentWidth, alignment: 'leading' }),
        contentShape(shapes.rectangle()),
        ...(editing
          ? [
              ...rowStyle,
              accessibilityElement('ignore'),
              accessibilityLabel(entry.bookTitle),
              accessibilityValue(detail),
            ]
          : []),
      ]}
    >
      <ReadingHistoryCover entry={entry} width={44} height={62} recycled />
      <VStack alignment="leading" spacing={spacing.xxs}>
        <Text
          modifiers={[font({ textStyle: 'body' }), foregroundStyle(colors.label), lineLimit(1)]}
        >
          {entry.bookTitle}
        </Text>
        <Text modifiers={detailStyle}>{author}</Text>
        {chapter ? <Text modifiers={detailStyle}>{chapter}</Text> : null}
        <Text modifiers={[font({ textStyle: 'caption2' }), foregroundStyle(colors.secondaryLabel)]}>
          {meta}
        </Text>
      </VStack>
    </HStack>
  );

  // 多选由 List 处理整行点击，不能同时响应续读和左滑删除。
  if (editing) return content;

  return (
    <SwipeActions modifiers={rowStyle}>
      <Button
        onPress={onOpen}
        modifiers={[
          buttonStyle('plain'),
          disabled(busy),
          accessibilityLabel(`继续阅读 ${entry.bookTitle}`),
          accessibilityValue(detail),
        ]}
      >
        {content}
      </Button>
      <SwipeActions.Actions allowsFullSwipe={false}>
        <Button
          label="删除"
          systemImage="trash"
          role="destructive"
          onPress={onRemove}
          modifiers={[disabled(busy), accessibilityLabel(`删除 ${entry.bookTitle} 的阅读记录`)]}
        />
      </SwipeActions.Actions>
    </SwipeActions>
  );
}
