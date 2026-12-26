import { Button, ContentUnavailableView, Host } from '@expo/ui/swift-ui';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';

import { Screen } from '@/components/ui/Screen';
import { Spinner } from '@/components/ui/Spinner';
import type { ChapterHighlight } from '@/domain';
import { HighlightEditPanel } from '@/features/highlights/HighlightEditPanel';
import { HighlightList, type HighlightGroup } from '@/features/highlights/HighlightList';
import { SourceEmptyState } from '@/features/source/components/SourceEmptyState';
import { SourceNavButton } from '@/features/source/components/SourceNavButton';
import {
  loadAllHighlights,
  removeHighlight,
  updateHighlight,
  type ChapterHighlightWithBook,
} from '@/services/readerHighlights';
import { useAppTheme } from '@/theme';
import { getErrorMessage } from '@/utils/errors';

/**
 * 跨书划线汇总列表。
 *
 * 按书分组展示全部书籍的划线，交互使用 iOS 原生 Stack、SearchBar 和 insetGrouped List。
 */
export default function HighlightsScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const [entries, setEntries] = useState<ChapterHighlightWithBook[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [keyword, setKeyword] = useState('');
  const [editing, setEditing] = useState<ChapterHighlightWithBook | null>(null);

  const loadHighlights = useCallback(async () => {
    try {
      const data = await loadAllHighlights();
      setEntries(data);
      if (data.length === 0) {
        setKeyword('');
      }
      setError(null);
    } catch (loadError) {
      setEntries([]);
      setKeyword('');
      setError(getErrorMessage(loadError));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadHighlights();
    }, [loadHighlights]),
  );

  const keywordText = keyword.trim().toLowerCase();

  const groups = useMemo((): HighlightGroup[] => {
    const list = entries ?? [];
    const filtered = keywordText
      ? list.filter((entry) =>
          [
            entry.bookTitle,
            entry.bookAuthor ?? '',
            entry.chapterTitle ?? '',
            entry.text,
            entry.note ?? '',
          ].some((text) => text.toLowerCase().includes(keywordText)),
        )
      : list;

    const grouped = new Map<string, HighlightGroup>();

    filtered.forEach((entry) => {
      const existing = grouped.get(entry.bookId);

      if (existing) {
        existing.items.push(entry);
        return;
      }

      grouped.set(entry.bookId, {
        bookId: entry.bookId,
        bookTitle: entry.bookTitle,
        bookAuthor: entry.bookAuthor,
        bookCoverUrl: entry.bookCoverUrl,
        items: [entry],
      });
    });

    return [...grouped.values()].map((group) => ({
      ...group,
      items: [...group.items].sort(
        (left, right) =>
          left.chapterIndex - right.chapterIndex ||
          left.blockIndex - right.blockIndex ||
          left.startOffset - right.startOffset,
      ),
    }));
  }, [entries, keywordText]);

  const totalCount = entries?.length ?? 0;
  const matchedCount = useMemo(
    () => groups.reduce((sum, group) => sum + group.items.length, 0),
    [groups],
  );

  const openHighlight = useCallback(
    (entry: ChapterHighlightWithBook) => {
      router.push({
        pathname: '/reader/[id]',
        params: { id: entry.bookId, chapter: String(entry.chapterIndex) },
      });
    },
    [router],
  );

  const handleSaved = (updated: ChapterHighlight) => {
    setEntries((previous) =>
      previous
        ? previous.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
        : previous,
    );
    setEditing(null);
  };

  const handleDeleted = (highlight: ChapterHighlight) => {
    setEntries((previous) => previous?.filter((item) => item.id !== highlight.id) ?? null);
    if (totalCount === 1) {
      setKeyword('');
    }
    setEditing(null);
  };

  const summary = keywordText
    ? `匹配 ${matchedCount} 条 / 共 ${totalCount} 条`
    : `共 ${totalCount} 条划线 · ${groups.length} 本书`;
  const emptyTitle = error ? '划线加载失败' : totalCount ? '没有匹配的划线' : '还没有划线';
  const emptySymbol = error
    ? 'exclamationmark.triangle'
    : totalCount
      ? 'magnifyingglass'
      : 'highlighter';
  const emptyDescription =
    error ??
    (totalCount
      ? `${summary}，换个关键词试试`
      : '阅读时长按选中文字，选择颜色、样式并填写备注，可在这里汇总全部书籍的划线。');
  const retry = () => {
    setEntries(null);
    void loadHighlights();
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: '划线',
          headerBackButtonDisplayMode: 'minimal',
          headerTintColor: theme.colors.label,
          headerStyle: { backgroundColor: theme.colors.background },
          headerShadowVisible: false,
          headerTransparent: false,
          headerLeft: router.canGoBack()
            ? undefined
            : () => (
                <SourceNavButton
                  symbol="chevron.left"
                  label="返回"
                  onPress={() => router.replace('/(tabs)/profile')}
                />
              ),
          headerSearchBarOptions:
            totalCount > 0
              ? {
                  placeholder: '搜索书名、作者、章节、划线内容或备注',
                  placement: 'stacked',
                  hideWhenScrolling: false,
                  obscureBackground: false,
                  onChangeText: (event) => setKeyword(event.nativeEvent.text),
                  onCancelButtonPress: () => setKeyword(''),
                }
              : undefined,
        }}
      />

      <Screen topInset={false} contentStyle={styles.content}>
        {entries === null ? (
          <View style={styles.centered}>
            <Spinner color={theme.colors.secondaryLabel} />
          </View>
        ) : groups.length > 0 ? (
          <HighlightList
            groups={groups}
            summary={summary}
            onOpen={openHighlight}
            onEdit={setEditing}
          />
        ) : Platform.OS === 'ios' && Number.parseInt(Platform.Version, 10) >= 17 ? (
          <Host style={styles.host} colorScheme={theme.scheme} seedColor={theme.colors.accent}>
            <ContentUnavailableView
              systemImage={emptySymbol}
              title={emptyTitle}
              description={emptyDescription}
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

      {/* 从列表编辑时使用系统全屏 Modal，阅读器内仍可直接嵌入同一面板。 */}
      {editing ? (
        <Modal
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={() => setEditing(null)}
        >
          <HighlightEditPanel
            key={editing.id}
            title="编辑划线"
            chapterTitle={editing.chapterTitle ?? `第 ${editing.chapterIndex + 1} 章`}
            excerpt={editing.text}
            initialColor={editing.color}
            initialStyle={editing.style}
            initialNote={editing.note}
            onClose={() => setEditing(null)}
            onSave={async (input) => {
              const updated = await updateHighlight(editing, input);
              handleSaved(updated);
            }}
            onDelete={async () => {
              await removeHighlight(editing.id);
              handleDeleted(editing);
            }}
          />
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  content: {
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
