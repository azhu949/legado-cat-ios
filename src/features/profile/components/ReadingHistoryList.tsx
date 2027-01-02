import {
  Button,
  HStack,
  Host,
  List,
  Picker,
  ProgressView,
  Section,
  Text,
  VStack,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  disabled,
  environment,
  font,
  foregroundStyle,
  frame,
  labelsHidden,
  listRowBackground,
  listStyle,
  onAppear,
  pickerStyle,
  scrollContentBackground,
  scrollDismissesKeyboard,
  tag,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { useCallback, useMemo } from 'react';

import type { ReadingHistoryEntry } from '@/services/readingHistory';
import { useAppTheme } from '@/theme';
import { formatRelativeTime } from '@/utils/format';
import { formatHistoryDuration, groupReadingHistory, type HistorySort } from '../readingHistory';
import type { HistoryPage } from '../useReadingHistory';
import { ReadingHistoryRow } from './ReadingHistoryRow';

interface ReadingHistoryListProps {
  page: HistoryPage;
  selectedSort: HistorySort;
  selection: string[] | null;
  busy: boolean;
  moreState: 'idle' | 'loading' | 'failed';
  onLoadMore: () => void;
  onSort: (sort: HistorySort) => void;
  onSelect: (bookIds: string[]) => void;
  onOpen: (entry: ReadingHistoryEntry) => void;
  onRemove: (entry: ReadingHistoryEntry) => void;
}

function historyKey(entry: ReadingHistoryEntry) {
  return entry.bookId;
}

export function ReadingHistoryList({
  page,
  selectedSort,
  selection,
  busy,
  moreState,
  onLoadMore,
  onSort,
  onSelect,
  onOpen,
  onRemove,
}: ReadingHistoryListProps) {
  const { colors, scheme, layout, spacing } = useAppTheme();
  const { entries, summary, query, now } = page;
  const { sort, keyword } = query;
  const editing = selection !== null;
  const hasMore = entries.length < summary.matchedCount;
  const sections = useMemo(() => groupReadingHistory(entries, sort, now), [entries, sort, now]);
  const renderEntry = useCallback(
    ({ item }: { item: ReadingHistoryEntry }) => {
      const time = formatRelativeTime(item.readAt, now);
      const duration = formatHistoryDuration(item.durationSeconds);
      return (
        <ReadingHistoryRow
          entry={item}
          meta={sort === 'duration' ? `${duration} · ${time}` : `${time} · ${duration}`}
          editing={editing}
          busy={busy}
          onOpen={() => onOpen(item)}
          onRemove={() => onRemove(item)}
        />
      );
    },
    [busy, editing, now, onOpen, onRemove, sort],
  );

  const metric = (title: string, value: string) => (
    <VStack
      alignment="leading"
      spacing={spacing.xxs}
      modifiers={[frame({ maxWidth: layout.maxContentWidth, alignment: 'leading' })]}
    >
      <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(colors.secondaryLabel)]}>
        {title}
      </Text>
      <Text modifiers={[font({ textStyle: 'headline' }), foregroundStyle(colors.label)]}>
        {value}
      </Text>
    </VStack>
  );
  const centered = frame({ maxWidth: layout.maxContentWidth, alignment: 'center' });
  const caption = (text: string) => (
    <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>{text}</Text>
  );

  return (
    <Host style={{ flex: 1 }} colorScheme={scheme} seedColor={colors.accent}>
      <List
        selection={selection ?? undefined}
        onSelectionChange={(keys) => {
          if (editing && !busy) onSelect(keys.map(String));
        }}
        modifiers={[
          listStyle('insetGrouped'),
          scrollContentBackground('hidden'),
          scrollDismissesKeyboard('immediately'),
          tint(colors.accent),
          environment('editMode', editing ? 'active' : 'inactive'),
          disabled(busy),
        ]}
      >
        <Section footer={keyword ? caption(`搜索结果 · ${summary.matchedCount} 本`) : undefined}>
          <VStack spacing={spacing.md} modifiers={[listRowBackground(colors.fill)]}>
            <HStack spacing={spacing.sm}>
              {metric('全部记录', `${summary.bookCount} 本`)}
              {metric('累计阅读', formatHistoryDuration(summary.durationSeconds))}
            </HStack>
            <Picker
              label="排序方式"
              selection={selectedSort}
              onSelectionChange={onSort}
              modifiers={[pickerStyle('segmented'), labelsHidden(), disabled(editing)]}
            >
              <Text modifiers={[tag('recent')]}>最近阅读</Text>
              <Text modifiers={[tag('duration')]}>累计时长</Text>
            </Picker>
          </VStack>
        </Section>

        {sections.map((section, index) => (
          <Section
            key={index === 0 ? 'primary' : section.title}
            header={caption(section.title)}
            footer={
              index === sections.length - 1 && !hasMore
                ? caption('每本书保留一条记录，时长只统计阅读页在前台的时间。')
                : undefined
            }
          >
            <List.ForEach data={section.entries} keyExtractor={historyKey}>
              {renderEntry}
            </List.ForEach>
            {index === sections.length - 1 && hasMore ? (
              moreState === 'loading' ? (
                <ProgressView
                  modifiers={[
                    centered,
                    listRowBackground(colors.fill),
                    accessibilityLabel('正在加载更多记录'),
                  ]}
                />
              ) : (
                <Button
                  onPress={onLoadMore}
                  modifiers={[
                    listRowBackground(colors.fill),
                    buttonStyle('borderless'),
                    ...(moreState === 'idle' && !busy ? [onAppear(onLoadMore)] : []),
                  ]}
                >
                  <Text modifiers={[centered]}>
                    {moreState === 'failed' ? '加载失败，点按重试' : '加载更多'}
                  </Text>
                </Button>
              )
            ) : null}
          </Section>
        ))}
      </List>
    </Host>
  );
}
