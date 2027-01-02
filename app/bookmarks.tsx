import { Button, ContentUnavailableView, Host } from '@expo/ui/swift-ui';
import { foregroundStyle, tint } from '@expo/ui/swift-ui/modifiers';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import type { SearchBarCommands } from 'react-native-screens';

import { Screen } from '@/components/ui/Screen';
import { Spinner } from '@/components/ui/Spinner';
import type { Bookmark } from '@/domain';
import { BookmarkEditPanel, type BookmarkEditHandle } from '@/features/bookmarks/BookmarkEditPanel';
import { BookmarkList, type BookmarkGroup } from '@/features/bookmarks/BookmarkList';
import { SourceEmptyState } from '@/features/source/components/SourceEmptyState';
import { loadAllBookmarks, type BookmarkWithBook } from '@/services/bookmarks';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';
import { getErrorMessage } from '@/utils/errors';
import { IOS_MAJOR_VERSION } from '@/utils/iosVersion';

/**
 * 跨书书签列表。
 *
 * 按书分组展示全部书籍的书签：显示章节、原文摘录、备注与颜色样式，
 * 支持搜索书名 / 作者 / 章节 / 摘录 / 备注，点按跳转到对应章节，
 * 右侧可编辑备注与样式或删除书签。
 */
export default function BookmarksScreen() {
  return (
    <MainPageTheme>
      <BookmarksContent />
    </MainPageTheme>
  );
}

function BookmarksContent() {
  const theme = useAppTheme();
  const router = useRouter();
  const searchBar = useRef<SearchBarCommands>(null);
  const [entries, setEntries] = useState<BookmarkWithBook[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [keyword, setKeyword] = useState('');
  const [editing, setEditing] = useState<BookmarkWithBook | null>(null);
  const editor = useRef<BookmarkEditHandle>(null);

  const loadBookmarks = useCallback(async () => {
    try {
      const data = await loadAllBookmarks();
      setEntries(data);
      if (data.length === 0) setKeyword('');
      setError(null);
    } catch (loadError) {
      setEntries([]);
      setKeyword('');
      setError(getErrorMessage(loadError));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadBookmarks();
    }, [loadBookmarks]),
  );

  const keywordText = keyword.trim().toLowerCase();

  const groups = useMemo((): BookmarkGroup[] => {
    const list = entries ?? [];
    const filtered = keywordText
      ? list.filter((entry) =>
          [
            entry.bookTitle,
            entry.bookAuthor ?? '',
            entry.chapterTitle ?? '',
            entry.excerpt ?? '',
            entry.note ?? '',
          ].some((text) => text.toLowerCase().includes(keywordText)),
        )
      : list;

    const grouped = new Map<string, BookmarkGroup>();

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
        (left, right) => left.chapterIndex - right.chapterIndex || left.createdAt - right.createdAt,
      ),
    }));
  }, [entries, keywordText]);

  const totalCount = entries?.length ?? 0;
  const matchedCount = useMemo(
    () => groups.reduce((sum, group) => sum + group.items.length, 0),
    [groups],
  );

  const openBookmark = useCallback(
    (entry: BookmarkWithBook) => {
      searchBar.current?.blur();
      router.push({
        pathname: '/reader/[id]',
        params: { id: entry.bookId, chapter: String(entry.chapterIndex) },
      });
    },
    [router],
  );

  const editBookmark = useCallback((entry: BookmarkWithBook) => {
    searchBar.current?.blur();
    setEditing(entry);
  }, []);

  const handleSaved = (updated: Bookmark) => {
    setEntries((previous) =>
      previous
        ? previous.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
        : previous,
    );
    setEditing(null);
  };

  const handleDeleted = (bookmark: Bookmark) => {
    setEntries((previous) => previous?.filter((item) => item.id !== bookmark.id) ?? null);
    if (totalCount === 1) setKeyword('');
    setEditing(null);
  };

  const summary = keywordText
    ? `匹配 ${matchedCount} 条 / 共 ${totalCount} 条`
    : `共 ${totalCount} 条书签 · ${groups.length} 本书`;
  const emptyTitle = error ? '书签加载失败' : totalCount ? '没有匹配的书签' : '还没有书签';
  const emptySymbol = error
    ? 'exclamationmark.triangle'
    : totalCount
      ? 'magnifyingglass'
      : 'bookmark';
  const emptyDescription =
    error ??
    (totalCount
      ? `${summary}，换个关键词试试`
      : '阅读时点右上角的书签图标，可在这里查看全部书籍的书签与备注。');
  const retry = () => {
    setEntries(null);
    void loadBookmarks();
  };

  return (
    <>
      <Stack.Screen
        options={{
          ...mainPageStackOptions(theme),
          headerSearchBarOptions:
            totalCount > 0
              ? {
                  ref: searchBar,
                  placeholder: '搜索书名、作者、章节、摘录或备注',
                  placement: 'stacked',
                  autoCapitalize: 'none',
                  barTintColor: theme.colors.fill,
                  textColor: theme.colors.label,
                  tintColor: theme.colors.accent,
                  hideWhenScrolling: false,
                  obscureBackground: false,
                  onChangeText: (event) => setKeyword(event.nativeEvent.text),
                  onSearchButtonPress: () => searchBar.current?.blur(),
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
          <BookmarkList
            groups={groups}
            summary={summary}
            onOpen={openBookmark}
            onEdit={editBookmark}
          />
        ) : IOS_MAJOR_VERSION >= 17 ? (
          <Host style={styles.host} colorScheme={theme.scheme} seedColor={theme.colors.accent}>
            <ContentUnavailableView
              systemImage={emptySymbol}
              title={emptyTitle}
              description={emptyDescription}
              modifiers={[foregroundStyle(theme.colors.label), tint(theme.colors.accent)]}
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

      {/* 从列表编辑时盖住系统导航栏，阅读器仍在目录内直接复用面板。 */}
      {editing ? (
        <Modal
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={() => editor.current?.requestClose()}
        >
          <BookmarkEditPanel
            key={editing.id}
            ref={editor}
            bookmark={editing}
            bookTitle={editing.bookTitle}
            bookAuthor={editing.bookAuthor}
            chapterTitle={editing.chapterTitle ?? `第 ${editing.chapterIndex + 1} 章`}
            onClose={() => setEditing(null)}
            onSaved={handleSaved}
            onDeleted={handleDeleted}
          />
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    // insetGrouped 列表自带左右边距。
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
