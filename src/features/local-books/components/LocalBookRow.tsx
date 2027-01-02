import { Button, HStack, RNHostView, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  accessibilityValue,
  buttonStyle,
  contentShape,
  disabled,
  fixedSize,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  listRowBackground,
  listRowSeparatorTint,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { useCallback } from 'react';
import { View } from 'react-native';

import { BookCover } from '@/features/bookshelf/components/BookCover';
import { coverToneIndex } from '@/features/bookshelf/utils/coverTone';
import { useAsyncResource } from '@/hooks/useAsyncResource';
import { readLocalFileStat, type LocalBookListItem } from '@/services/localBooks';
import { useAppTheme } from '@/theme';
import { formatFileSize, formatPercent } from '@/utils/format';

interface LocalBookRowProps {
  item: LocalBookListItem;
  busy: boolean;
  onOpen: () => void;
  onRemove: () => void;
}

function formatWordCount(count: number | null) {
  if (!count) return '字数未知';
  return count >= 10000 ? `${(count / 10000).toFixed(1)} 万字` : `${count} 字`;
}

export function LocalBookRow({ item, busy, onOpen, onRemove }: LocalBookRowProps) {
  const { colors, coverTones, layout, spacing } = useAppTheme();
  const { book, fileName } = item;
  // 列表复用行时丢弃旧结果。回到页面重新取书后，即使路径相同也重新检查副本。
  const loadFile = useCallback(async () => readLocalFileStat(item.book.localPath), [item]);
  const { data: file } = useAsyncResource(loadFile);
  const progress =
    book.lastReadAt !== null || book.percent > 0 ? `已读 ${formatPercent(book.percent)}` : '未读';
  const metadata = [
    book.author?.trim(),
    `${book.totalChapters} 章`,
    formatWordCount(book.wordCount),
  ]
    .filter(Boolean)
    .join(' · ');
  const fileInfo = [book.format.toUpperCase(), file?.size != null && formatFileSize(file.size)]
    .filter(Boolean)
    .join(' · ');
  const unavailable = file && !file.available;
  const sameName = fileName?.toLowerCase() === `${book.title}.${book.format}`.toLowerCase();
  const fileNote = [unavailable && '文件副本不可用', !sameName && fileName]
    .filter(Boolean)
    .join(' · ');
  const secondary = [font({ textStyle: 'caption' }), foregroundStyle(colors.secondaryLabel)];

  return (
    <HStack
      spacing={spacing.sm}
      modifiers={[listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)]}
    >
      <Button
        onPress={onOpen}
        modifiers={[
          buttonStyle('plain'),
          disabled(busy),
          accessibilityLabel(`查看《${book.title}》详情`),
          accessibilityValue([metadata, fileInfo, progress, fileNote].filter(Boolean).join('，')),
        ]}
      >
        <HStack
          spacing={spacing.md}
          modifiers={[
            frame({ minWidth: 0, maxWidth: layout.maxContentWidth, alignment: 'leading' }),
            contentShape(shapes.rectangle()),
          ]}
        >
          <RNHostView matchContents>
            <View collapsable={false} pointerEvents="none" accessibilityElementsHidden>
              <BookCover
                key={book.id}
                title={book.title}
                coverUrl={book.coverUrl}
                toneIndex={coverToneIndex(book.id, coverTones.length)}
                width={60}
                height={85}
                transitionRole="recycled"
              />
            </View>
          </RNHostView>
          <VStack alignment="leading" spacing={spacing.xxs}>
            <Text
              modifiers={[
                font({ textStyle: 'headline' }),
                foregroundStyle(colors.label),
                lineLimit(2),
              ]}
            >
              {book.title}
            </Text>
            <Text modifiers={[...secondary, lineLimit(2)]}>{metadata}</Text>
            <HStack spacing={spacing.sm}>
              <Text modifiers={[...secondary, frame({ maxWidth: Infinity, alignment: 'leading' })]}>
                {fileInfo}
              </Text>
              <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(colors.accent)]}>
                {progress}
              </Text>
            </HStack>
            {fileNote ? (
              <Text
                modifiers={[
                  font({ textStyle: 'caption2' }),
                  foregroundStyle(unavailable ? colors.warning : colors.secondaryLabel),
                  lineLimit(1),
                ]}
              >
                {fileNote}
              </Text>
            ) : null}
          </VStack>
        </HStack>
      </Button>
      <Button
        role="destructive"
        onPress={onRemove}
        modifiers={[
          buttonStyle('plain'),
          disabled(busy),
          accessibilityLabel(`删除《${book.title}》`),
        ]}
      >
        <Text
          modifiers={[
            font({ textStyle: 'subheadline', weight: 'medium' }),
            foregroundStyle(colors.danger),
            fixedSize(),
            frame({ minWidth: layout.minTouchTarget, minHeight: layout.minTouchTarget }),
            contentShape(shapes.rectangle()),
          ]}
        >
          删除
        </Text>
      </Button>
    </HStack>
  );
}
