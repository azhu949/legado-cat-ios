import {
  Button,
  Host,
  HStack,
  List,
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
  onAppear,
  onDisappear,
  onScrollPhaseChange,
  scrollContentBackground,
  scrollDismissesKeyboard,
  shapes,
  useScrollGeometryChange,
} from '@expo/ui/swift-ui/modifiers';
import { useCallback, useRef } from 'react';
import { View } from 'react-native';

import { hasRuleBookUrl, type SourceSearchBook } from '@/engine/source/legadoSearch';
import { BOOK_KIND_LABELS, sourceBookKind } from '@/features/book/bookKind';
import { BookCover } from '@/features/bookshelf/components/BookCover';
import { BookKindBadge } from '@/features/bookshelf/components/BookKindBadge';
import { coverToneIndex } from '@/features/bookshelf/utils/coverTone';
import { useAppTheme } from '@/theme';
import { IOS_MAJOR_VERSION } from '@/utils/iosVersion';

const COVER_WIDTH = 60;

export interface BookstoreSearchItem {
  key: string;
  sourceId: string;
  sourceName: string;
  book: SourceSearchBook;
}

interface BookstoreSearchResultsProps {
  items: readonly BookstoreSearchItem[];
  onOpen: (item: BookstoreSearchItem) => void;
  loadingMore: boolean;
  pageFailed: boolean;
  onEndReached?: () => void;
}

function resultKey(item: BookstoreSearchItem) {
  return item.key;
}

function useScrollPagination(onEndReached?: () => void) {
  // 阶段和位置事件可能在同一批到达，需同步记录和清除起点，每次上滑只加载一批。
  const startOffset = useRef<number | null>(null);
  const geometry = useScrollGeometryChange(({ contentOffsetY, contentHeight, containerHeight }) => {
    const start = startOffset.current;
    if (start === null || contentOffsetY <= start + 8) return;
    if (contentHeight - contentOffsetY - containerHeight <= containerHeight * 0.5) {
      startOffset.current = null;
      onEndReached?.();
    }
  });

  const handleScrollPhaseChange = useCallback<Parameters<typeof onScrollPhaseChange>[0]>(
    (phase, { contentOffsetY }) => {
      if (phase === 'interacting') startOffset.current = onEndReached ? contentOffsetY : null;
      if (phase === 'idle' || phase === 'tracking') startOffset.current = null;
    },
    [onEndReached],
  );

  return { geometry, handleScrollPhaseChange };
}

export function BookstoreSearchResults({
  items,
  onOpen,
  loadingMore,
  pageFailed,
  onEndReached,
}: BookstoreSearchResultsProps) {
  const theme = useAppTheme();
  const { geometry, handleScrollPhaseChange } = useScrollPagination(onEndReached);

  // iOS 18 以前没有滚动几何回调，将上滑手势与最后一行进入屏幕配对。
  const legacyLoad = IOS_MAJOR_VERSION < 18 ? onEndReached : undefined;
  const lastKey = IOS_MAJOR_VERSION < 18 ? items[items.length - 1]?.key : undefined;
  const touchStart = useRef<number | null>(null);
  const swipedUp = useRef(false);
  const visibleKey = useRef<string | null>(null);
  const checkEnd = useCallback(() => {
    if (swipedUp.current && visibleKey.current === lastKey) {
      swipedUp.current = false;
      legacyLoad?.();
    }
  }, [lastKey, legacyLoad]);
  const onLastRowVisibility = useCallback(
    (visible: boolean) => {
      if (!lastKey) return;
      if (visible) {
        visibleKey.current = lastKey;
        checkEnd();
      } else if (visibleKey.current === lastKey) {
        visibleKey.current = null;
      }
    },
    [checkEnd, lastKey],
  );
  const renderRow = useCallback(
    ({ item }: { item: BookstoreSearchItem }) => (
      <ResultRow
        item={item}
        onOpen={onOpen}
        onVisibilityChange={item.key === lastKey ? onLastRowVisibility : undefined}
      />
    ),
    [lastKey, onLastRowVisibility, onOpen],
  );

  return (
    <View
      style={{
        flex: 1,
        marginHorizontal: -theme.layout.screenPadding,
        marginTop: theme.spacing.sm,
      }}
      onTouchStart={
        legacyLoad
          ? (event) => {
              touchStart.current = event.nativeEvent.pageY;
              swipedUp.current = false;
            }
          : undefined
      }
      onTouchMove={
        legacyLoad
          ? (event) => {
              const start = touchStart.current;
              if (start === null || start - event.nativeEvent.pageY < 8) return;
              touchStart.current = null;
              swipedUp.current = true;
              checkEnd();
            }
          : undefined
      }
    >
      <Host style={{ flex: 1 }} colorScheme={theme.scheme} seedColor={theme.colors.accent}>
        <List
          modifiers={[
            listStyle('plain'),
            scrollContentBackground('hidden'),
            scrollDismissesKeyboard('immediately'),
            onScrollPhaseChange(handleScrollPhaseChange),
            ...(geometry ? [geometry] : []),
          ]}
        >
          <List.ForEach data={items} keyExtractor={resultKey}>
            {renderRow}
          </List.ForEach>
          {loadingMore ? (
            <ProgressView
              modifiers={[
                frame({ maxWidth: Infinity }),
                listRowBackground(theme.colors.background),
                accessibilityLabel('正在加载更多搜索结果'),
              ]}
            />
          ) : pageFailed ? (
            <Text
              modifiers={[
                font({ textStyle: 'footnote' }),
                foregroundStyle(theme.colors.secondaryLabel),
                listRowBackground(theme.colors.background),
              ]}
            >
              部分书源加载失败，继续上滑可重试
            </Text>
          ) : null}
        </List>
      </Host>
    </View>
  );
}

function ResultRow({
  item,
  onOpen,
  onVisibilityChange,
}: {
  item: BookstoreSearchItem;
  onOpen: BookstoreSearchResultsProps['onOpen'];
  onVisibilityChange?: (visible: boolean) => void;
}) {
  const theme = useAppTheme();
  const { colors, layout, spacing } = theme;
  const { book, sourceName } = item;
  const kind = sourceBookKind(book.type);
  const author = book.author?.trim() || '未知作者';
  const showBadge = kind === 'text' || kind === 'audio';
  const source = `来源：${sourceName.trim() || '未知来源'}`;
  const latest = `最新：${book.latestChapter?.trim() || '暂无章节信息'}`;
  const detailStyle = [
    font({ textStyle: 'footnote' }),
    foregroundStyle(colors.secondaryLabel),
    lineLimit(1),
  ];

  return (
    <Button
      key={onVisibilityChange ? item.key : undefined}
      onPress={() => onOpen(item)}
      modifiers={[
        ...(onVisibilityChange
          ? [onAppear(() => onVisibilityChange(true)), onDisappear(() => onVisibilityChange(false))]
          : []),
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
        accessibilityValue(`${BOOK_KIND_LABELS[kind]}，${author}，${source}，${latest}`),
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
              width={COVER_WIDTH}
              height={84}
              borderRadius={theme.radius.xs}
            />
            {showBadge ? <BookKindBadge kind={kind} coverWidth={COVER_WIDTH} /> : null}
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
          <Text modifiers={detailStyle}>
            {showBadge ? author : `${BOOK_KIND_LABELS[kind]} · ${author}`}
          </Text>
          <Text modifiers={detailStyle}>{source}</Text>
          <Text modifiers={detailStyle}>{latest}</Text>
        </VStack>
      </HStack>
    </Button>
  );
}
