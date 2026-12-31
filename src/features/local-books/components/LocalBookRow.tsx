import { Button, HStack, Image, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  background,
  buttonStyle,
  clipShape,
  contentShape,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  listRowBackground,
  listRowInsets,
  listRowSeparatorTint,
  padding,
  resizable,
  shapes,
} from '@expo/ui/swift-ui/modifiers';

import type { BookWithProgress } from '@/domain';
import type { LocalBookListItem } from '@/services/localBooks';
import { useAppTheme } from '@/theme';
import { formatFileSize } from '@/utils/format';

interface LocalBookRowProps {
  item: LocalBookListItem;
  onOpen: (book: BookWithProgress) => void;
  onRemove: (item: LocalBookListItem) => void;
}

function formatWordCount(count: number | null): string {
  if (!count || count <= 0) {
    return '字数未知';
  }

  return count >= 10000 ? `${(count / 10000).toFixed(1)} 万字` : `${count} 字`;
}

function formatProgress(book: BookWithProgress): string {
  if (book.percent <= 0) {
    return '未开始';
  }

  return `已读 ${Math.round(book.percent * 100)}%`;
}

function isLocalImageUri(uri: string | null): uri is string {
  return Boolean(uri && /^(file|ph|assets-library):/i.test(uri));
}

function BookCover({ uri, title }: { uri: string | null; title: string }) {
  const theme = useAppTheme();
  const imageModifiers = [
    resizable(),
    frame({ width: 48, height: 68 }),
    clipShape('roundedRectangle', theme.radius.sm),
  ];

  if (isLocalImageUri(uri)) {
    return <Image uiImage={uri} modifiers={imageModifiers} />;
  }

  return (
    <Image
      systemName="book.closed.fill"
      color={theme.colors.tertiaryLabel}
      modifiers={[
        font({ size: 23, weight: 'regular' }),
        frame({ width: 48, height: 68 }),
        background(
          theme.colors.surfaceElevated,
          shapes.roundedRectangle({ cornerRadius: theme.radius.sm }),
        ),
        clipShape('roundedRectangle', theme.radius.sm),
        accessibilityLabel(`${title}封面占位`),
      ]}
    />
  );
}

function LocalBookRowText({ item }: { item: LocalBookListItem }) {
  const theme = useAppTheme();
  const { book } = item;
  const format = book.format === 'epub' ? 'EPUB' : 'TXT';
  const metadata = `${format} · ${book.totalChapters} 章 · ${formatWordCount(book.wordCount)}`;
  const fileLine =
    item.fileName || item.fileSize !== null
      ? [
          item.fileName ?? '原始文件名未知',
          item.fileSize !== null ? formatFileSize(item.fileSize) : '',
        ]
          .filter(Boolean)
          .join(' · ')
      : null;

  return (
    <VStack
      alignment="leading"
      spacing={2}
      modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}
    >
      <Text
        modifiers={[
          font({ size: theme.typography.body.fontSize, weight: 'regular' }),
          foregroundStyle(theme.colors.label),
          lineLimit(1),
        ]}
      >
        {book.title}
      </Text>
      <Text
        modifiers={[
          font({ size: theme.typography.footnote.fontSize, weight: 'regular' }),
          foregroundStyle(theme.colors.secondaryLabel),
          lineLimit(1),
        ]}
      >
        {metadata}
      </Text>
      {fileLine ? (
        <Text
          modifiers={[
            font({ size: theme.typography.caption1.fontSize, weight: 'regular' }),
            foregroundStyle(theme.colors.tertiaryLabel),
            lineLimit(1),
          ]}
        >
          {fileLine}
        </Text>
      ) : null}
      <Text
        modifiers={[
          font({ size: theme.typography.caption1.fontSize, weight: 'regular' }),
          foregroundStyle(theme.colors.secondaryLabel),
          lineLimit(1),
        ]}
      >
        {formatProgress(book)}
      </Text>
    </VStack>
  );
}

/** 系统 List 的本地书籍行，点按阅读与删除分别使用独立的原生按钮。 */
export function LocalBookRow({ item, onOpen, onRemove }: LocalBookRowProps) {
  const theme = useAppTheme();

  return (
    <HStack
      spacing={0}
      modifiers={[
        listRowBackground(theme.colors.fill),
        listRowSeparatorTint(theme.colors.separator),
        listRowInsets({
          top: 0,
          bottom: 0,
          leading: theme.layout.cardPadding,
          trailing: theme.spacing.xs,
        }),
      ]}
    >
      <Button
        onPress={() => onOpen(item.book)}
        modifiers={[buttonStyle('plain'), accessibilityLabel(`打开 ${item.book.title}`)]}
      >
        <HStack
          spacing={theme.spacing.md}
          alignment="center"
          modifiers={[
            padding({ vertical: theme.spacing.md }),
            frame({
              minHeight: theme.layout.minTouchTarget,
              maxWidth: Infinity,
              alignment: 'leading',
            }),
            contentShape(shapes.rectangle()),
          ]}
        >
          <BookCover uri={item.book.coverUrl} title={item.book.title} />
          <LocalBookRowText item={item} />
          <Image
            systemName="chevron.right"
            color={theme.colors.tertiaryLabel}
            modifiers={[font({ size: 13, weight: 'semibold' })]}
          />
        </HStack>
      </Button>

      <Button
        role="destructive"
        onPress={() => onRemove(item)}
        modifiers={[buttonStyle('plain'), accessibilityLabel(`删除 ${item.book.title}`)]}
      >
        <Image
          systemName="trash"
          color={theme.colors.tertiaryLabel}
          modifiers={[
            font({ size: 16, weight: 'medium' }),
            frame({ width: 44, height: 44 }),
            contentShape(shapes.circle()),
          ]}
        />
      </Button>
    </HStack>
  );
}
