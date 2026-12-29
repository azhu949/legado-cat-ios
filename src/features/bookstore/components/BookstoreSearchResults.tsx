import {
  Button,
  Host,
  HStack,
  List,
  Menu,
  ProgressView,
  RNHostView,
  Text,
  VStack,
} from '@expo/ui/swift-ui';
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
  listRowInsets,
  listStyle,
  scrollContentBackground,
  scrollDismissesKeyboard,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { useCallback } from 'react';
import { View } from 'react-native';

import { hasRuleBookUrl, type SourceSearchBook } from '@/engine/source/legadoSearch';
import { BookCover } from '@/features/bookshelf/components/BookCover';
import { coverToneIndex } from '@/features/bookshelf/utils/coverTone';
import type { SourceSearchGroup } from '@/services/sourceSearch';
import { useAppTheme } from '@/theme';

export interface BookstoreSearchItem {
  key: string;
  sourceId: string;
  sourceName: string;
  book: SourceSearchBook;
}

interface NextPage {
  group: SourceSearchGroup;
  page: number;
  loading: boolean;
  error?: string;
}

interface BookstoreSearchResultsProps {
  items: readonly BookstoreSearchItem[];
  onOpen: (item: BookstoreSearchItem) => void;
  /** 多书源搜索进行中时不展示翻页操作。 */
  nextPages: readonly NextPage[] | null;
  onLoadMore: (group: SourceSearchGroup) => void;
}

function resultKey(item: BookstoreSearchItem) {
  return item.key;
}

export function BookstoreSearchResults({
  items,
  onOpen,
  nextPages,
  onLoadMore,
}: BookstoreSearchResultsProps) {
  const theme = useAppTheme();
  const renderRow = useCallback(
    ({ item }: { item: BookstoreSearchItem }) => <ResultRow item={item} onOpen={onOpen} />,
    [onOpen],
  );

  return (
    <Host
      style={{
        flex: 1,
        marginHorizontal: -theme.layout.screenPadding,
        marginTop: theme.spacing.sm,
      }}
      colorScheme={theme.scheme}
      seedColor={theme.colors.accent}
    >
      <List
        modifiers={[
          listStyle('plain'),
          scrollContentBackground('hidden'),
          scrollDismissesKeyboard('immediately'),
        ]}
      >
        <List.ForEach data={items} keyExtractor={resultKey}>
          {renderRow}
        </List.ForEach>
        {nextPages ? <Pagination pages={nextPages} onLoadMore={onLoadMore} /> : null}
      </List>
    </Host>
  );
}

function ResultRow({
  item,
  onOpen,
}: {
  item: BookstoreSearchItem;
  onOpen: BookstoreSearchResultsProps['onOpen'];
}) {
  const theme = useAppTheme();
  const { colors, layout, spacing } = theme;
  const { book, sourceName } = item;
  const author = `作者：${book.author?.trim() || '未知作者'}`;
  const source = `来源：${sourceName.trim() || '未知来源'}`;
  const latest = `最新：${book.latestChapter?.trim() || '暂无章节信息'}`;
  const detailStyle = [
    font({ textStyle: 'footnote' }),
    foregroundStyle(colors.secondaryLabel),
    lineLimit(1),
  ];

  return (
    <Button
      onPress={() => onOpen(item)}
      modifiers={[
        buttonStyle('plain'),
        disabled(!hasRuleBookUrl(book)),
        listRowBackground(colors.background),
        listRowInsets({
          top: spacing.md,
          bottom: spacing.md,
          leading: layout.screenPadding,
          trailing: layout.screenPadding,
        }),
        accessibilityLabel(book.name),
        accessibilityValue(`${author}，${source}，${latest}`),
      ]}
    >
      <HStack
        spacing={spacing.md}
        modifiers={[
          frame({ maxWidth: Infinity, alignment: 'leading' }),
          contentShape(shapes.rectangle()),
        ]}
      >
        <RNHostView matchContents>
          <View collapsable={false} pointerEvents="none" accessibilityElementsHidden>
            <BookCover
              key={item.key}
              title={book.name}
              author={book.author ?? undefined}
              coverUrl={book.coverUrl}
              toneIndex={coverToneIndex(book.bookUrl ?? book.name, theme.coverTones.length)}
              width={60}
              height={84}
              borderRadius={theme.radius.xs}
            />
          </View>
        </RNHostView>
        <VStack alignment="leading" spacing={spacing.xs}>
          <Text
            modifiers={[
              font({ textStyle: 'headline' }),
              foregroundStyle(colors.label),
              lineLimit(2),
            ]}
          >
            {book.name}
          </Text>
          <Text modifiers={detailStyle}>{author}</Text>
          <Text modifiers={detailStyle}>{source}</Text>
          <Text modifiers={detailStyle}>{latest}</Text>
        </VStack>
      </HStack>
    </Button>
  );
}

/** 书源不再分组，翻页统一放在列表末尾。只有一个书源时可直接加载。 */
function Pagination({
  pages,
  onLoadMore,
}: {
  pages: readonly NextPage[];
  onLoadMore: BookstoreSearchResultsProps['onLoadMore'];
}) {
  const { colors, spacing } = useAppTheme();
  const loading = pages.find((entry) => entry.loading);
  const failed = pages.find((entry) => entry.error);
  const first = pages[0];

  if (!first) {
    return (
      <Text modifiers={[font({ textStyle: 'footnote' }), foregroundStyle(colors.secondaryLabel)]}>
        已加载全部结果
      </Text>
    );
  }

  if (loading) {
    return (
      <HStack spacing={spacing.sm}>
        <ProgressView />
        <Text>{`正在加载 ${loading.group.sourceName} 第 ${loading.page} 页`}</Text>
      </HStack>
    );
  }

  return (
    <VStack alignment="leading" spacing={spacing.xs}>
      {failed ? (
        <Text
          modifiers={[
            font({ textStyle: 'footnote' }),
            foregroundStyle(colors.danger),
            lineLimit(2),
          ]}
        >
          {`${failed.group.sourceName} 加载失败 · ${failed.error}`}
        </Text>
      ) : null}
      {pages.length === 1 ? (
        <Button
          label={`${first.error ? '重试' : '加载更多'}（第 ${first.page} 页）`}
          onPress={() => onLoadMore(first.group)}
        />
      ) : (
        <Menu label="加载更多" systemImage="chevron.down">
          {pages.map(({ group, page, error }) => (
            <Button
              key={group.sourceId}
              label={`${group.sourceName} · ${error ? '重试' : ''}第 ${page} 页`}
              onPress={() => onLoadMore(group)}
            />
          ))}
        </Menu>
      )}
    </VStack>
  );
}
