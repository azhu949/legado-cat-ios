import { Button, HStack, Image, SwipeActions, Text, VStack } from '@expo/ui/swift-ui';
import {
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
  busy: boolean;
  onOpen: () => void;
  onRemove: () => void;
}

/** 续读和删除使用独立的 plain 按钮，避免 List 把同一行的两个操作一起触发。 */
export function ReadingHistoryRow({ entry, meta, busy, onOpen, onRemove }: ReadingHistoryRowProps) {
  const { colors, layout, spacing, typography } = useAppTheme();
  const author = entry.bookAuthor ?? '未知作者';
  const chapter = entry.chapterTitle ? `上次读到：${entry.chapterTitle}` : null;
  const removeLabel = `删除 ${entry.bookTitle} 的阅读记录`;
  const detailStyle = [
    font({ textStyle: 'caption' }),
    foregroundStyle(colors.secondaryLabel),
    lineLimit(1),
  ];

  return (
    <SwipeActions
      modifiers={[listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)]}
    >
      <HStack spacing={spacing.xs}>
        <Button
          onPress={onOpen}
          modifiers={[
            buttonStyle('plain'),
            accessibilityLabel(`继续阅读 ${entry.bookTitle}`),
            accessibilityValue([author, chapter, meta].filter(Boolean).join('，')),
          ]}
        >
          <HStack
            spacing={spacing.md}
            modifiers={[
              frame({ maxWidth: layout.maxContentWidth, alignment: 'leading' }),
              contentShape(shapes.rectangle()),
            ]}
          >
            <ReadingHistoryCover entry={entry} width={44} height={62} />
            <VStack alignment="leading" spacing={spacing.xxs}>
              <Text
                modifiers={[
                  font({ textStyle: 'body' }),
                  foregroundStyle(colors.label),
                  lineLimit(1),
                ]}
              >
                {entry.bookTitle}
              </Text>
              <Text modifiers={detailStyle}>{author}</Text>
              {chapter ? <Text modifiers={detailStyle}>{chapter}</Text> : null}
              <Text
                modifiers={[
                  font({ textStyle: 'caption2' }),
                  foregroundStyle(colors.secondaryLabel),
                ]}
              >
                {meta}
              </Text>
            </VStack>
          </HStack>
        </Button>

        <Button
          role="destructive"
          onPress={onRemove}
          modifiers={[buttonStyle('plain'), disabled(busy), accessibilityLabel(removeLabel)]}
        >
          <Image
            systemName="trash"
            color={colors.secondaryLabel}
            modifiers={[
              font({ size: typography.body.fontSize }),
              frame({ width: layout.minTouchTarget, height: layout.minTouchTarget }),
              contentShape(shapes.rectangle()),
            ]}
          />
        </Button>
      </HStack>
      <SwipeActions.Actions allowsFullSwipe={false}>
        <Button
          label="删除"
          systemImage="trash"
          role="destructive"
          onPress={onRemove}
          modifiers={[disabled(busy), accessibilityLabel(removeLabel)]}
        />
      </SwipeActions.Actions>
    </SwipeActions>
  );
}
