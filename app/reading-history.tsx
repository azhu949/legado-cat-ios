import { Button, ContentUnavailableView, Host, Image, Menu } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  contentShape,
  disabled,
  font,
  foregroundStyle,
  frame,
  shapes,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SearchBarCommands } from 'react-native-screens';

import { AppText } from '@/components/ui/AppText';
import { Screen } from '@/components/ui/Screen';
import { Spinner } from '@/components/ui/Spinner';
import { TextButton } from '@/components/ui/TextButton';
import { ReadingHistoryList } from '@/features/profile/components/ReadingHistoryList';
import type { HistorySort } from '@/features/profile/readingHistory';
import { useReadingHistory } from '@/features/profile/useReadingHistory';
import { SourceEmptyState } from '@/features/source/components/SourceEmptyState';
import {
  clearReadingHistory,
  removeReadingHistory,
  type ReadingHistoryEntry,
} from '@/services/readingHistory';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';
import { getErrorMessage } from '@/utils/errors';
import { IOS_MAJOR_VERSION } from '@/utils/iosVersion';

export default function ReadingHistoryScreen() {
  return (
    <MainPageTheme accentOnFill>
      <ReadingHistoryContent />
    </MainPageTheme>
  );
}

function ReadingHistoryContent() {
  const theme = useAppTheme();
  const { colors, scheme, layout } = theme;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const searchBar = useRef<SearchBarCommands>(null);
  const [keyword, setKeyword] = useState('');
  const [sort, setSort] = useState<HistorySort>('recent');
  const [selection, setSelection] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const history = useReadingHistory(keyword, sort);
  const { page, error, reload } = history;
  const entries = page?.entries ?? [];
  const allLoadedSelected = selection?.length === entries.length;

  const changeSearch = (text: string) => {
    const term = text.trim();
    if (term !== keyword) {
      setSelection(null);
      setKeyword(term);
    }
  };

  const openBook = useCallback(
    (entry: ReadingHistoryEntry) => {
      searchBar.current?.blur();
      router.push({ pathname: '/reader/[id]', params: { id: entry.bookId } });
    },
    [router],
  );

  const confirmRemoval = useCallback(
    (target: 'all' | string[], bookTitle?: string) => {
      const clear = target === 'all';
      if (busy || (!clear && !target.length)) return;
      const scope = clear
        ? '全部阅读历史'
        : bookTitle
          ? `《${bookTitle}》的阅读记录`
          : `选中的 ${target.length} 本书的阅读记录`;
      Alert.alert(
        clear ? '清空阅读历史' : '删除阅读记录',
        `将删除${scope}及对应的累计时长。书籍和阅读进度会保留。`,
        [
          { text: '取消', style: 'cancel' },
          {
            text: clear ? '清空' : '删除',
            style: 'destructive',
            onPress: async () => {
              setBusy(true);
              try {
                if (clear) await clearReadingHistory();
                else await removeReadingHistory(target);
                setSelection(null);
                reload();
              } catch (deleteError) {
                Alert.alert(clear ? '清空失败' : '删除失败', getErrorMessage(deleteError));
              } finally {
                setBusy(false);
              }
            },
          },
        ],
      );
    },
    [busy, reload],
  );
  const removeOne = useCallback(
    (entry: ReadingHistoryEntry) => confirmRemoval([entry.bookId], entry.bookTitle),
    [confirmRemoval],
  );

  const headerRight = () => {
    if (selection) {
      return <TextButton label="完成" disabled={busy} onPress={() => setSelection(null)} />;
    }
    const startSelection = () => {
      if (page?.query.sort !== sort) return;
      searchBar.current?.blur();
      setSelection([]);
    };
    // 搜索结果只允许删除明确选中的记录，不提供清空全部历史的入口。
    if (keyword) {
      return <TextButton label="选择" disabled={busy} onPress={startSelection} />;
    }
    return (
      <Host matchContents colorScheme={scheme} seedColor={colors.accent}>
        <Menu
          label={
            <Image
              systemName="ellipsis.circle"
              color={colors.accent}
              modifiers={[
                font({ size: 21 }),
                frame({ width: layout.minTouchTarget, height: layout.minTouchTarget }),
                contentShape(shapes.rectangle()),
              ]}
            />
          }
          modifiers={[accessibilityLabel('管理阅读历史'), disabled(busy)]}
        >
          <Button label="选择记录" systemImage="checkmark.circle" onPress={startSelection} />
          <Button
            label="清空阅读历史"
            systemImage="trash"
            role="destructive"
            onPress={() => confirmRemoval('all')}
          />
        </Menu>
      </Host>
    );
  };

  const noMatch = !!keyword && history.hasHistory;
  const emptyTitle = error ? '阅读历史加载失败' : noMatch ? '没有匹配的记录' : '还没有阅读记录';
  const emptySymbol = error
    ? 'exclamationmark.triangle'
    : noMatch
      ? 'magnifyingglass'
      : 'clock.arrow.circlepath';
  const emptyDescription =
    error ??
    (noMatch ? '换个书名、作者或章节试试。' : '开始阅读后，这里会显示最近读过的书和累计时长。');
  const emptyAction = error ? '重试' : noMatch ? '清除搜索' : undefined;
  const handleEmptyAction = () => {
    if (error) reload();
    else {
      searchBar.current?.clearText();
      changeSearch('');
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          ...mainPageStackOptions(theme),
          headerRight: entries.length ? headerRight : undefined,
          headerSearchBarOptions:
            history.hasHistory || keyword
              ? {
                  ref: searchBar,
                  placeholder: '搜索书名、作者或章节',
                  placement: 'stacked',
                  autoCapitalize: 'none',
                  barTintColor: colors.fill,
                  textColor: colors.label,
                  tintColor: colors.accent,
                  hideWhenScrolling: false,
                  hideNavigationBar: false,
                  obscureBackground: false,
                  onChangeText: (event) => changeSearch(event.nativeEvent.text),
                  onSearchButtonPress: () => searchBar.current?.blur(),
                  onCancelButtonPress: () => changeSearch(''),
                }
              : undefined,
        }}
      />

      <Screen topInset={false} contentStyle={styles.content}>
        {!page && !error ? (
          <View style={styles.centered}>
            <Spinner />
          </View>
        ) : page && entries.length ? (
          <ReadingHistoryList
            page={page}
            selectedSort={sort}
            selection={selection}
            busy={busy}
            moreState={history.moreState}
            onLoadMore={history.loadMore}
            onSort={setSort}
            onSelect={setSelection}
            onOpen={openBook}
            onRemove={removeOne}
          />
        ) : IOS_MAJOR_VERSION >= 17 ? (
          <Host style={styles.host} colorScheme={scheme} seedColor={colors.accent}>
            <ContentUnavailableView
              systemImage={emptySymbol}
              title={emptyTitle}
              description={emptyDescription}
              modifiers={[foregroundStyle(colors.label), tint(colors.accent)]}
              actions={
                emptyAction ? <Button label={emptyAction} onPress={handleEmptyAction} /> : undefined
              }
            />
          </Host>
        ) : (
          <SourceEmptyState
            symbol={emptySymbol}
            title={emptyTitle}
            description={emptyDescription}
            actionLabel={emptyAction}
            onAction={emptyAction ? handleEmptyAction : undefined}
          />
        )}
        {selection && entries.length > 0 ? (
          <View
            style={[
              styles.toolbar,
              {
                paddingHorizontal: layout.screenPadding,
                paddingBottom: insets.bottom,
                borderTopColor: colors.separator,
                borderTopWidth: layout.hairline,
              },
            ]}
          >
            <TextButton
              label={allLoadedSelected ? '取消全选' : history.hasMore ? '全选已加载' : '全选'}
              disabled={busy}
              onPress={() =>
                setSelection(allLoadedSelected ? [] : entries.map((item) => item.bookId))
              }
            />
            <AppText variant="subheadline" numberOfLines={1}>
              已选 {selection.length} 本
            </AppText>
            <TextButton
              label="删除"
              symbol="trash"
              color="danger"
              busy={busy}
              disabled={!selection.length}
              onPress={() => confirmRemoval(selection)}
            />
          </View>
        ) : null}
      </Screen>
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
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
