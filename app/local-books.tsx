import { Button, ContentUnavailableView, Host, List, Section, Text } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  font,
  foregroundStyle,
  listStyle,
  scrollContentBackground,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Platform, StyleSheet, View } from 'react-native';

import { Screen } from '@/components/ui/Screen';
import { Spinner } from '@/components/ui/Spinner';
import type { BookWithProgress } from '@/domain';
import { LocalBookRow } from '@/features/local-books/components/LocalBookRow';
import { SourceEmptyState } from '@/features/source/components/SourceEmptyState';
import { SourceIconButton } from '@/features/source/components/SourceIconButton';
import { SourceNavButton } from '@/features/source/components/SourceNavButton';
import { deleteBook } from '@/services/bookshelf';
import { loadLocalBookList, type LocalBookListItem } from '@/services/localBooks';
import { useAppTheme } from '@/theme';
import { getErrorMessage } from '@/utils/errors';

/**
 * 本地书籍管理。
 *
 * 只列出 TXT / EPUB 导入的书籍，展示文件规模与阅读进度，
 * 支持进入详情与删除（删除会同时清理导入文件、封面与正文缓存）。
 * 页面动作与列表行使用 @expo/ui 的 SwiftUI 原生控件，保持 iOS 的按钮反馈、符号和排版。
 */
export default function LocalBooksScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const [books, setBooks] = useState<LocalBookListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadBooks = useCallback(async () => {
    try {
      const data = await loadLocalBookList();
      setBooks(data);
      setError(null);
    } catch (unknownError) {
      setBooks([]);
      setError(getErrorMessage(unknownError));
    }
  }, []);

  // 每次回到本页都重新读取：详情页的「重新分章」会改变章节数与字数
  useFocusEffect(
    useCallback(() => {
      void loadBooks();
    }, [loadBooks]),
  );

  const handleRemove = (item: LocalBookListItem) => {
    const book = item.book;
    Alert.alert('删除本地书籍', `将删除「${book.title}」的目录、正文缓存与导入文件。`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          void deleteBook(book.id)
            .then(() => loadBooks())
            .catch((unknownError: unknown) => {
              Alert.alert('删除失败', getErrorMessage(unknownError));
            });
        },
      },
    ]);
  };

  const renderEmptyState = (title: string, description: string, retry = false) => (
    <View style={styles.emptyState}>
      {Platform.OS === 'ios' && Number.parseInt(String(Platform.Version), 10) >= 17 ? (
        <Host style={styles.emptyHost} colorScheme={theme.scheme} seedColor={theme.colors.accent}>
          <ContentUnavailableView
            title={title}
            systemImage={retry ? 'exclamationmark.triangle' : 'books.vertical'}
            description={description}
            actions={
              retry ? (
                <Button
                  label="重试"
                  onPress={() => void loadBooks()}
                  modifiers={[buttonStyle('bordered'), accessibilityLabel('重试读取本地书籍')]}
                />
              ) : undefined
            }
          />
        </Host>
      ) : (
        <SourceEmptyState
          symbol={retry ? 'exclamationmark.triangle' : 'books.vertical'}
          title={title}
          description={description}
          actionLabel={retry ? '重试' : undefined}
          onAction={retry ? () => void loadBooks() : undefined}
        />
      )}
    </View>
  );

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: '本地书籍',
          headerBackButtonDisplayMode: 'minimal',
          headerTintColor: theme.colors.label,
          headerStyle: { backgroundColor: theme.colors.background },
          headerShadowVisible: false,
          headerLeft: router.canGoBack()
            ? undefined
            : () => (
                <SourceNavButton
                  symbol="chevron.left"
                  label="返回我的页面"
                  onPress={() => router.replace('/(tabs)/profile')}
                />
              ),
          headerRight: () => (
            <SourceIconButton
              symbol="doc.text"
              label="TXT 目录规则"
              onPress={() => router.push('/txt-toc-rules')}
            />
          ),
        }}
      />

      <Screen topInset={false} contentStyle={styles.content}>
        {books === null ? (
          <View style={styles.centered}>
            <Spinner />
          </View>
        ) : error ? (
          renderEmptyState('无法读取本地书籍', error, true)
        ) : books.length === 0 ? (
          renderEmptyState('还没有本地书籍', '在书架导入 TXT 或 EPUB 后，这里可以统一管理。')
        ) : (
          <Host style={styles.listHost} colorScheme={theme.scheme} seedColor={theme.colors.accent}>
            <List modifiers={[listStyle('insetGrouped'), scrollContentBackground('hidden')]}>
              <Section
                header={
                  <Text
                    modifiers={[
                      font({ size: theme.typography.footnote.fontSize }),
                      foregroundStyle(theme.colors.secondaryLabel),
                    ]}
                  >
                    {`已导入 · ${books.length} 本`}
                  </Text>
                }
              >
                <List.ForEach data={books} keyExtractor={(item) => item.book.id}>
                  {({ item }) => (
                    <LocalBookRow
                      item={item}
                      onOpen={(book: BookWithProgress) => router.push(`/book/${book.id}`)}
                      onRemove={handleRemove}
                    />
                  )}
                </List.ForEach>
              </Section>
            </List>
          </Host>
        )}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 0,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyHost: {
    flex: 1,
    alignSelf: 'stretch',
  },
  listHost: {
    flex: 1,
  },
});
