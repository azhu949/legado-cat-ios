import {
  Button,
  HStack,
  Host,
  Image,
  List,
  RNHostView,
  Section,
  Text,
  VStack,
} from '@expo/ui/swift-ui';
import {
  accessibilityElement,
  accessibilityLabel,
  accessibilityValue,
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  listRowBackground,
  listRowInsets,
  listRowSeparatorTint,
  listStyle,
  padding,
  scrollContentBackground,
  scrollDismissesKeyboard,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { useCallback } from 'react';

import { BookCover } from '@/features/bookshelf/components/BookCover';
import { coverToneIndex } from '@/features/bookshelf/utils/coverTone';
import { getBookmarkStyle } from '@/features/bookmarks/bookmarkStyles';
import type { BookmarkWithBook } from '@/services/bookmarks';
import { useAppTheme } from '@/theme';
import { formatRelativeTime } from '@/utils/format';

export interface BookmarkGroup {
  bookId: string;
  bookTitle: string;
  bookAuthor: string | null;
  bookCoverUrl: string | null;
  items: BookmarkWithBook[];
}

interface BookmarkListProps {
  groups: readonly BookmarkGroup[];
  summary: string;
  onOpen: (entry: BookmarkWithBook) => void;
  onEdit: (entry: BookmarkWithBook) => void;
}

/** 每本书一个系统分区，列表独占页面的纵向滚动。 */
export function BookmarkList({ groups, summary, onOpen, onEdit }: BookmarkListProps) {
  const theme = useAppTheme();
  const caption = (text: string) => (
    <Text modifiers={[foregroundStyle(theme.colors.secondaryLabel)]}>{text}</Text>
  );
  const renderRow = useCallback(
    ({ item }: { item: BookmarkWithBook }) => (
      <BookmarkRow entry={item} onOpen={onOpen} onEdit={onEdit} />
    ),
    [onOpen, onEdit],
  );

  return (
    <Host style={{ flex: 1 }} colorScheme={theme.scheme} seedColor={theme.colors.accent}>
      <List
        modifiers={[
          listStyle('insetGrouped'),
          scrollContentBackground('hidden'),
          scrollDismissesKeyboard('immediately'),
        ]}
      >
        {groups.map((group, index) => (
          <Section
            key={group.bookId}
            header={index === 0 ? caption(summary) : undefined}
            footer={
              index === groups.length - 1
                ? caption('点按书签跳转到对应章节，点按铅笔编辑备注和样式。')
                : undefined
            }
          >
            <HStack
              spacing={theme.spacing.md}
              modifiers={[
                listRowBackground(theme.colors.fill),
                listRowSeparatorTint(theme.colors.separator),
                accessibilityElement('ignore'),
                accessibilityLabel(
                  `${group.bookTitle}，${group.bookAuthor ?? '未知作者'}，${group.items.length} 条书签`,
                ),
              ]}
            >
              <RNHostView matchContents>
                <BookCover
                  title={group.bookTitle}
                  author={group.bookAuthor ?? undefined}
                  coverUrl={group.bookCoverUrl}
                  toneIndex={coverToneIndex(group.bookId, theme.coverTones.length)}
                  width={32}
                  height={44}
                  borderRadius={theme.radius.sm}
                />
              </RNHostView>
              <VStack
                alignment="leading"
                spacing={theme.spacing.xxs}
                modifiers={[
                  frame({ maxWidth: theme.layout.maxContentWidth, alignment: 'leading' }),
                ]}
              >
                <Text
                  modifiers={[
                    font({ textStyle: 'headline' }),
                    foregroundStyle(theme.colors.label),
                    lineLimit(1),
                  ]}
                >
                  {group.bookTitle}
                </Text>
                <Text
                  modifiers={[
                    font({ textStyle: 'caption' }),
                    foregroundStyle(theme.colors.secondaryLabel),
                    lineLimit(1),
                  ]}
                >
                  {group.bookAuthor ?? '未知作者'}
                </Text>
              </VStack>
              <Text
                modifiers={[
                  font({ textStyle: 'footnote' }),
                  foregroundStyle(theme.colors.secondaryLabel),
                ]}
              >
                {`${group.items.length} 条`}
              </Text>
            </HStack>
            <List.ForEach data={group.items} keyExtractor={bookmarkKey}>
              {renderRow}
            </List.ForEach>
          </Section>
        ))}
      </List>
    </Host>
  );
}

function bookmarkKey(entry: BookmarkWithBook) {
  return entry.id;
}

function BookmarkRow({
  entry,
  onOpen,
  onEdit,
}: Pick<BookmarkListProps, 'onOpen' | 'onEdit'> & { entry: BookmarkWithBook }) {
  const theme = useAppTheme();
  const title = entry.chapterTitle ?? `第 ${entry.chapterIndex + 1} 章`;
  const style = getBookmarkStyle(entry.style);
  const note = entry.note ? `备注：${entry.note}` : null;
  const time = formatRelativeTime(entry.createdAt);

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
      {/* 两个独立的 plain 按钮，避免 List 的默认整行点击同时触发阅读与编辑。 */}
      <Button
        onPress={() => onOpen(entry)}
        modifiers={[
          buttonStyle('plain'),
          accessibilityLabel(`阅读 ${entry.bookTitle} ${title}`),
          accessibilityValue([style.label, entry.excerpt, note, time].filter(Boolean).join('，')),
        ]}
      >
        <HStack
          alignment="top"
          spacing={theme.spacing.md}
          modifiers={[
            padding({ vertical: theme.spacing.md }),
            frame({
              minHeight: theme.layout.minTouchTarget,
              maxWidth: theme.layout.maxContentWidth,
              alignment: 'leading',
            }),
            contentShape(shapes.rectangle()),
          ]}
        >
          <Image
            systemName="bookmark.fill"
            color={style.color}
            modifiers={[font({ textStyle: 'subheadline' })]}
          />
          <VStack alignment="leading" spacing={theme.spacing.xxs}>
            <Text
              modifiers={[
                font({ textStyle: 'subheadline' }),
                foregroundStyle(theme.colors.label),
                lineLimit(1),
              ]}
            >
              {title}
            </Text>
            {entry.excerpt ? (
              <Text
                modifiers={[
                  font({ textStyle: 'caption' }),
                  foregroundStyle(theme.colors.secondaryLabel),
                  lineLimit(2),
                ]}
              >
                {entry.excerpt}
              </Text>
            ) : null}
            {note ? (
              <Text
                modifiers={[
                  font({ textStyle: 'caption' }),
                  foregroundStyle(theme.colors.label),
                  lineLimit(2),
                ]}
              >
                {note}
              </Text>
            ) : null}
            <Text
              modifiers={[
                font({ textStyle: 'caption2' }),
                foregroundStyle(theme.colors.secondaryLabel),
              ]}
            >
              {time}
            </Text>
          </VStack>
        </HStack>
      </Button>
      <Button
        onPress={() => onEdit(entry)}
        modifiers={[buttonStyle('plain'), accessibilityLabel(`编辑 ${title} 的书签`)]}
      >
        <Image
          systemName="pencil"
          color={theme.colors.secondaryLabel}
          modifiers={[
            font({ textStyle: 'body', weight: 'medium' }),
            frame({ width: theme.layout.minTouchTarget, height: theme.layout.minTouchTarget }),
            contentShape(shapes.rectangle()),
          ]}
        />
      </Button>
    </HStack>
  );
}
