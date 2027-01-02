import { Button, ContentUnavailableView, Host, List, Section, Text } from '@expo/ui/swift-ui';
import {
  foregroundStyle,
  listStyle,
  scrollContentBackground,
  scrollDismissesKeyboard,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import type { SearchBarCommands } from 'react-native-screens';

import { AppText } from '@/components/ui/AppText';
import { Screen } from '@/components/ui/Screen';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Spinner } from '@/components/ui/Spinner';
import { LocalBookRow } from '@/features/local-books/components/LocalBookRow';
import { useLocalBookImport } from '@/features/local-books/useLocalBookImport';
import { SourceEmptyState } from '@/features/source/components/SourceEmptyState';
import { deleteBook } from '@/services/bookshelf';
import { loadLocalBookList, type LocalBookListItem } from '@/services/localBooks';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';
import { getErrorMessage } from '@/utils/errors';
import { IOS_MAJOR_VERSION } from '@/utils/iosVersion';

const formats = [
  { value: 'all', label: '全部' },
  { value: 'txt', label: 'TXT' },
  { value: 'epub', label: 'EPUB' },
] as const;
type FormatFilter = (typeof formats)[number]['value'];

function bookKey(item: LocalBookListItem) {
  return item.book.id;
}

export default function LocalBooksScreen() {
  return (
    <MainPageTheme accentOnFill>
      <LocalBooksContent />
    </MainPageTheme>
  );
}

function LocalBooksContent() {
  const theme = useAppTheme();
  const { colors, layout, scheme, spacing } = theme;
  const router = useRouter();
  const searchBar = useRef<SearchBarCommands>(null);
  const request = useRef(0);
  const [books, setBooks] = useState<LocalBookListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [keyword, setKeyword] = useState('');
  const [format, setFormat] = useState<FormatFilter>('all');
  const [removing, setRemoving] = useState(false);

  const clearFilters = useCallback(() => {
    searchBar.current?.clearText();
    searchBar.current?.blur();
    setKeyword('');
    setFormat('all');
  }, []);

  const loadBooks = useCallback(async () => {
    const current = ++request.current;
    setError(null);
    try {
      const data = await loadLocalBookList();
      if (current !== request.current) return;
      setBooks(data);
      if (!data.length) clearFilters();
    } catch (cause) {
      if (current !== request.current) return;
      setBooks(null);
      setError(getErrorMessage(cause));
    }
  }, [clearFilters]);

  // 从书籍详情返回时重新读取分章、封面、进度和文件状态。
  useFocusEffect(
    useCallback(() => {
      void loadBooks();
      return () => {
        request.current++;
      };
    }, [loadBooks]),
  );

  const { importing, handleImport } = useLocalBookImport(async () => {
    clearFilters();
    await loadBooks();
  });
  const busy = importing || removing;
  const hasBooks = !!books?.length;
  const matches = useMemo(() => {
    const term = keyword.toLowerCase();
    if (!term && format === 'all') return books ?? [];
    return (books ?? []).filter(({ book, fileName }) => {
      if (format !== 'all' && book.format !== format) return false;
      if (!term) return true;
      return [book.title, book.author, fileName].some((value) =>
        value?.toLowerCase().includes(term),
      );
    });
  }, [books, format, keyword]);

  const confirmRemove = useCallback(
    ({ book }: LocalBookListItem) => {
      if (busy) return;
      searchBar.current?.blur();
      Alert.alert(
        `删除《${book.title}》？`,
        '将从书架移除本书，并删除应用内的文件副本、目录、正文、阅读进度、历史、书签和划线。此操作无法撤销。',
        [
          { text: '取消', style: 'cancel' },
          {
            text: '删除',
            style: 'destructive',
            onPress: async () => {
              setRemoving(true);
              try {
                await deleteBook(book.id);
                await loadBooks();
              } catch (cause) {
                Alert.alert('删除失败', getErrorMessage(cause));
              } finally {
                setRemoving(false);
              }
            },
          },
        ],
      );
    },
    [busy, loadBooks],
  );

  const renderBook = useCallback(
    ({ item }: { item: LocalBookListItem }) => (
      <LocalBookRow
        item={item}
        busy={busy}
        onOpen={() => {
          searchBar.current?.blur();
          router.push({ pathname: '/book/[id]', params: { id: item.book.id } });
        }}
        onRemove={() => confirmRemove(item)}
      />
    ),
    [busy, confirmRemove, router],
  );

  // 原生列表回传的是当前筛选结果中的位置，只允许确认单本书。
  const handleSwipeDelete = useCallback(
    (indices: number[]) => {
      if (indices.length !== 1) return;
      const item = matches[indices[0]];
      if (item) confirmRemove(item);
    },
    [matches, confirmRemove],
  );

  const empty = error
    ? {
        symbol: 'exclamationmark.triangle' as const,
        title: '无法读取本地书籍',
        description: error,
        action: '重试',
        onPress: loadBooks,
      }
    : hasBooks
      ? {
          symbol: 'magnifyingglass' as const,
          title: '没有匹配的书籍',
          description: '换个关键词或文件格式试试。',
          action: '清除筛选',
          onPress: clearFilters,
        }
      : {
          symbol: 'books.vertical' as const,
          title: '还没有本地书籍',
          description: '选择 TXT 或 EPUB 文件，导入的书也会出现在书架。',
          action: '导入书籍',
          onPress: handleImport,
        };
  const summary =
    keyword || format !== 'all'
      ? `找到 ${matches.length} 本 · 共 ${books?.length ?? 0} 本`
      : `已导入 ${matches.length} 本 · 最近导入优先`;

  return (
    <>
      <Stack.Screen
        options={{
          ...mainPageStackOptions(theme),
          headerShadowVisible: false,
          headerSearchBarOptions:
            hasBooks || keyword
              ? {
                  ref: searchBar,
                  placeholder: '搜索书名、作者或文件名',
                  placement: 'stacked',
                  autoCapitalize: 'none',
                  barTintColor: colors.fill,
                  textColor: colors.label,
                  tintColor: colors.accent,
                  hideWhenScrolling: false,
                  hideNavigationBar: false,
                  obscureBackground: false,
                  onChangeText: (event) => setKeyword(event.nativeEvent.text.trim()),
                  onSearchButtonPress: () => searchBar.current?.blur(),
                  onCancelButtonPress: () => setKeyword(''),
                }
              : undefined,
        }}
      />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon="list.bullet.indent"
          disabled={busy}
          onPress={() => router.push('/txt-toc-rules')}
        >
          TXT 目录规则
        </Stack.Toolbar.Button>
        <Stack.Toolbar.Button icon="plus" disabled={busy || !books} onPress={handleImport}>
          导入书籍
        </Stack.Toolbar.Button>
      </Stack.Toolbar>

      <Screen topInset={false} contentStyle={styles.content}>
        {hasBooks ? (
          <View style={{ paddingHorizontal: layout.screenPadding, paddingTop: spacing.md }}>
            <SegmentedControl<FormatFilter>
              label="书籍格式"
              options={formats}
              value={format}
              disabled={busy}
              onChange={setFormat}
            />
          </View>
        ) : null}
        {busy ? (
          <View style={[styles.progress, { gap: spacing.sm, marginTop: spacing.md }]}>
            <Spinner />
            <AppText variant="footnote" color="secondaryLabel">
              {importing ? '正在导入并解析章节' : '正在删除书籍'}
            </AppText>
          </View>
        ) : null}

        {!books && !error ? (
          <View style={styles.centered}>
            <Spinner />
          </View>
        ) : matches.length ? (
          <Host style={styles.host} colorScheme={scheme} seedColor={colors.accent}>
            <List
              modifiers={[
                listStyle('insetGrouped'),
                scrollContentBackground('hidden'),
                scrollDismissesKeyboard('immediately'),
                tint(colors.accent),
              ]}
            >
              <Section
                header={<Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>{summary}</Text>}
              >
                <List.ForEach
                  data={matches}
                  keyExtractor={bookKey}
                  estimatedItemSize={96}
                  onDelete={busy ? undefined : handleSwipeDelete}
                >
                  {renderBook}
                </List.ForEach>
              </Section>
            </List>
          </Host>
        ) : IOS_MAJOR_VERSION >= 17 ? (
          <Host style={styles.host} colorScheme={scheme} seedColor={colors.accent}>
            <ContentUnavailableView
              systemImage={empty.symbol}
              title={empty.title}
              description={empty.description}
              modifiers={[foregroundStyle(colors.label), tint(colors.accent)]}
              actions={!busy ? <Button label={empty.action} onPress={empty.onPress} /> : undefined}
            />
          </Host>
        ) : (
          <View style={styles.centered}>
            <SourceEmptyState
              symbol={empty.symbol}
              title={empty.title}
              description={empty.description}
              actionLabel={busy ? undefined : empty.action}
              onAction={busy ? undefined : empty.onPress}
            />
          </View>
        )}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 0 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  host: { flex: 1 },
  progress: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
