import { Button, ContentUnavailableView, Host, List, Section, Text } from '@expo/ui/swift-ui';
import {
  foregroundStyle,
  listStyle,
  scrollContentBackground,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { Screen } from '@/components/ui/Screen';
import { Spinner } from '@/components/ui/Spinner';
import { ReadingHistoryRow } from '@/features/profile/components/ReadingHistoryRow';
import { SourceEmptyState } from '@/features/source/components/SourceEmptyState';
import { SourceNavButton } from '@/features/source/components/SourceNavButton';
import {
  clearReadingHistory,
  loadReadingHistory,
  removeBookReadingHistory,
  type ReadingHistoryEntry,
} from '@/services/readingHistory';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';
import { getErrorMessage } from '@/utils/errors';
import { formatRelativeTime } from '@/utils/format';
import { IOS_MAJOR_VERSION } from '@/utils/iosVersion';

/**
 * 阅读历史。
 *
 * 每本书保留一条最近阅读记录：展示封面、书名、作者、上次读到章节、
 * 最近阅读时间与累计前台阅读时长，点按继续阅读。
 */

const READING_HISTORY_LIMIT = 200;

function historyKey(entry: ReadingHistoryEntry) {
  return entry.id;
}

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));

  if (total <= 0) {
    return '未记录时长';
  }

  if (total < 60) {
    return '不足 1 分钟';
  }

  const minutes = Math.floor(total / 60);

  if (minutes < 60) {
    return `${minutes} 分钟`;
  }

  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;

  return restMinutes > 0 ? `${hours} 小时 ${restMinutes} 分钟` : `${hours} 小时`;
}

export default function ReadingHistoryScreen() {
  return (
    <MainPageTheme>
      <ReadingHistoryContent />
    </MainPageTheme>
  );
}

function ReadingHistoryContent() {
  const theme = useAppTheme();
  const { colors, scheme } = theme;
  const router = useRouter();
  const [entries, setEntries] = useState<ReadingHistoryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadHistory = useCallback(async () => {
    try {
      const data = await loadReadingHistory(READING_HISTORY_LIMIT);
      setEntries(data);
      setError(null);
    } catch (loadError) {
      setEntries([]);
      setError(getErrorMessage(loadError));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadHistory();
    }, [loadHistory]),
  );

  const handleRemove = useCallback(
    (entry: ReadingHistoryEntry) => {
      if (busy) {
        return;
      }

      Alert.alert(
        '删除阅读记录',
        `将删除《${entry.bookTitle}》的阅读历史，不会删除书籍与阅读进度。`,
        [
          { text: '取消', style: 'cancel' },
          {
            text: '删除',
            style: 'destructive',
            onPress: () => {
              setBusy(true);
              void removeBookReadingHistory(entry.bookId)
                .then(() => loadHistory())
                .catch((deleteError: unknown) => {
                  Alert.alert('删除失败', getErrorMessage(deleteError));
                })
                .finally(() => setBusy(false));
            },
          },
        ],
      );
    },
    [busy, loadHistory],
  );

  const handleClear = () => {
    if (busy || !entries || entries.length === 0) {
      return;
    }

    Alert.alert('清空阅读历史', '将清空全部阅读历史，不会删除书籍与阅读进度。', [
      { text: '取消', style: 'cancel' },
      {
        text: '清空',
        style: 'destructive',
        onPress: () => {
          setBusy(true);
          void clearReadingHistory()
            .then(() => loadHistory())
            .catch((clearError: unknown) => {
              Alert.alert('清空失败', getErrorMessage(clearError));
            })
            .finally(() => setBusy(false));
        },
      },
    ]);
  };

  const renderEntry = useCallback(
    ({ item }: { item: ReadingHistoryEntry }) => (
      <ReadingHistoryRow
        entry={item}
        meta={`${formatRelativeTime(item.readAt)} · 累计 ${formatDuration(item.durationSeconds)}`}
        busy={busy}
        onOpen={() => router.push({ pathname: '/reader/[id]', params: { id: item.bookId } })}
        onRemove={() => handleRemove(item)}
      />
    ),
    [busy, handleRemove, router],
  );

  const totalDuration = entries?.reduce((sum, entry) => sum + entry.durationSeconds, 0) ?? 0;
  const hasEntries = entries !== null && entries.length > 0;
  const emptyTitle = error ? '阅读历史加载失败' : '还没有阅读记录';
  const emptyDescription =
    error ?? '开始阅读后，这里会按最近阅读时间列出每本书的阅读进度与累计时长。';
  const emptySymbol = error ? 'exclamationmark.triangle' : 'clock.arrow.circlepath';
  const retry = () => {
    setEntries(null);
    void loadHistory();
  };

  return (
    <>
      <Stack.Screen
        options={{
          ...mainPageStackOptions(theme),
          headerRight: hasEntries
            ? () => (
                <SourceNavButton
                  symbol="trash"
                  label="清空阅读历史"
                  tintColor={colors.accent}
                  disabled={busy}
                  onPress={handleClear}
                />
              )
            : undefined,
        }}
      />

      <Screen topInset={false} contentStyle={styles.content}>
        {entries === null ? (
          <View style={styles.centered}>
            <Spinner />
          </View>
        ) : hasEntries ? (
          <Host style={styles.host} colorScheme={scheme} seedColor={colors.accent}>
            <List
              modifiers={[
                listStyle('insetGrouped'),
                scrollContentBackground('hidden'),
                tint(colors.accent),
              ]}
            >
              <Section
                header={
                  <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>
                    {`共 ${entries.length} 本 · 累计阅读 ${formatDuration(totalDuration)}`}
                  </Text>
                }
                footer={
                  <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>
                    每本书保留一条最近阅读记录，阅读时长只统计停留在阅读页前台的时间。删除书籍时会一并清理对应记录。
                  </Text>
                }
              >
                <List.ForEach data={entries} keyExtractor={historyKey}>
                  {renderEntry}
                </List.ForEach>
              </Section>
            </List>
          </Host>
        ) : IOS_MAJOR_VERSION >= 17 ? (
          <Host style={styles.host} colorScheme={scheme} seedColor={colors.accent}>
            <ContentUnavailableView
              systemImage={emptySymbol}
              title={emptyTitle}
              description={emptyDescription}
              modifiers={[foregroundStyle(colors.label), tint(colors.accent)]}
              actions={error ? <Button label="重试" onPress={retry} /> : undefined}
            />
          </Host>
        ) : (
          <SourceEmptyState
            symbol={emptySymbol}
            title={emptyTitle}
            description={emptyDescription}
            actionLabel={error ? '重试' : undefined}
            onAction={error ? retry : undefined}
          />
        )}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    // insetGrouped 自带左右边距。
    paddingHorizontal: 0,
  },
  host: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
