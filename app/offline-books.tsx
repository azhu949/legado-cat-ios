import {
  Button,
  Host,
  HStack,
  Image,
  List,
  Menu,
  Picker,
  ProgressView,
  Section,
  Spacer,
  Text,
  Toggle,
  VStack,
} from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityLabel,
  accessibilityValue,
  background,
  buttonStyle,
  contentShape,
  disabled,
  fixedSize,
  font,
  foregroundStyle,
  frame,
  labelsHidden,
  listRowBackground,
  listRowInsets,
  listRowSeparatorTint,
  listStyle,
  menuIndicator,
  menuOrder,
  padding,
  pickerStyle,
  scrollContentBackground,
  scrollDismissesKeyboard,
  shapes,
  tag,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { useRef } from 'react';
import { Alert, useWindowDimensions } from 'react-native';
import type { SearchBarCommands } from 'react-native-screens';

import { OfflineBookRow } from '@/features/offline-books/OfflineBookRow';
import {
  OFFLINE_FILTER_OPTIONS,
  useOfflineBooksScreen,
} from '@/features/offline-books/useOfflineBooksScreen';
import type { OfflineBookItem } from '@/services/offlineBooks';
import { AUTO_CACHE_COUNT_OPTIONS, useReaderSettingsStore } from '@/stores/readerSettingsStore';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';
import { formatFileSize } from '@/utils/format';

type ScreenState = ReturnType<typeof useOfflineBooksScreen>;

function bookKey(item: OfflineBookItem) {
  return item.bookId;
}

function AutoCacheRow() {
  const { colors, spacing, layout } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const enabled = useReaderSettingsStore((state) => state.autoCacheEnabled);
  const nextCount = useReaderSettingsStore((state) => state.autoCacheCount);
  const previousCount = useReaderSettingsStore((state) => state.autoCachePreviousCount);
  const setEnabled = useReaderSettingsStore((state) => state.setAutoCacheEnabled);
  const setNextCount = useReaderSettingsStore((state) => state.setAutoCacheCount);
  const setPreviousCount = useReaderSettingsStore((state) => state.setAutoCachePreviousCount);
  const stacked = width < 380 * fontScale;

  function countMenu(direction: '前' | '后', value: number, onChange: (count: number) => void) {
    const label = `向${direction}预读章数`;
    return (
      <Menu
        label={
          <HStack
            spacing={spacing.xs}
            modifiers={[
              frame({ minHeight: layout.minTouchTarget }),
              contentShape(shapes.rectangle()),
            ]}
          >
            <Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(colors.accent)]}>
              {`${direction} ${value} 章`}
            </Text>
            <Image systemName="chevron.down" size={10} color={colors.accent} />
          </HStack>
        }
        modifiers={[
          buttonStyle('plain'),
          menuIndicator('hidden'),
          menuOrder('fixed'),
          accessibilityLabel(label),
          accessibilityValue(`${value} 章`),
        ]}
      >
        <Picker
          label={label}
          selection={value}
          onSelectionChange={onChange}
          modifiers={[pickerStyle('inline')]}
        >
          {AUTO_CACHE_COUNT_OPTIONS.map((count) => (
            <Text key={count} modifiers={[tag(count)]}>
              {count ? `${count} 章` : '不预读'}
            </Text>
          ))}
        </Picker>
      </Menu>
    );
  }

  const counts = enabled ? (
    <HStack spacing={spacing.lg}>
      {countMenu('前', previousCount, setPreviousCount)}
      {countMenu('后', nextCount, setNextCount)}
    </HStack>
  ) : null;

  return (
    <VStack
      alignment="leading"
      spacing={0}
      modifiers={[
        listRowBackground(colors.fill),
        listRowSeparatorTint(colors.separator),
        listRowInsets({
          top: spacing.xs,
          bottom: spacing.xs,
          leading: layout.cardPadding,
          trailing: layout.cardPadding,
        }),
      ]}
    >
      <HStack spacing={spacing.md} modifiers={[frame({ minHeight: layout.minTouchTarget })]}>
        <Text modifiers={[foregroundStyle(colors.label)]}>自动缓存</Text>
        <Spacer minLength={0} />
        {stacked ? null : counts}
        <Toggle
          label="阅读时自动缓存"
          isOn={enabled}
          onIsOnChange={setEnabled}
          modifiers={[labelsHidden(), tint(colors.accent), accessibilityLabel('阅读时自动缓存')]}
        />
      </HStack>
      {stacked ? counts : null}
    </VStack>
  );
}

function CacheOverview({ state }: { state: ScreenState }) {
  const { colors, layout, spacing } = useAppTheme();
  const { summary, exportingAll, clearingAll, hasActiveTasks, cancelingAll, canStartAll } = state;
  if (!summary) return null;
  const detail = [font({ textStyle: 'footnote' }), foregroundStyle(colors.secondaryLabel)];
  const action = hasActiveTasks ? (cancelingAll ? '取消中' : '取消全部') : '全部离线';
  const books = `已离线 ${summary.offlineBooks} / ${summary.totalBooks} 本`;
  const chapters = `已缓存 ${summary.cachedChapters} / ${summary.totalChapters} 章`;

  return (
    <VStack
      alignment="leading"
      spacing={spacing.sm}
      modifiers={[listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)]}
    >
      <HStack spacing={spacing.md}>
        <VStack alignment="leading" spacing={spacing.xxs}>
          <Text modifiers={detail}>正文占用</Text>
          <Text
            modifiers={[
              font({ textStyle: 'title2', weight: 'semibold' }),
              foregroundStyle(colors.label),
            ]}
          >
            {formatFileSize(summary.cachedBytes)}
          </Text>
        </VStack>
        <Spacer minLength={0} />
        {exportingAll || clearingAll ? (
          <ProgressView modifiers={[tint(colors.accent)]}>
            <Text modifiers={detail}>{exportingAll ? '正在导出缓存' : '正在清除全部缓存'}</Text>
          </ProgressView>
        ) : !hasActiveTasks && summary.offlineBooks === summary.totalBooks ? (
          <Text modifiers={detail}>全部已离线</Text>
        ) : (
          <Button
            onPress={hasActiveTasks ? state.cancelAll : state.handleStartAll}
            modifiers={[
              buttonStyle('plain'),
              disabled(hasActiveTasks ? cancelingAll : !canStartAll),
              accessibilityLabel(hasActiveTasks ? action : '全部离线，下载所有书的剩余章节'),
            ]}
          >
            <HStack
              spacing={spacing.xs}
              modifiers={[
                frame({ minHeight: layout.minTouchTarget }),
                contentShape(shapes.rectangle()),
              ]}
            >
              <Image
                systemName={hasActiveTasks ? 'xmark.circle' : 'arrow.down.circle'}
                color={colors.accent}
              />
              <Text
                modifiers={[
                  font({ textStyle: 'subheadline', weight: 'semibold' }),
                  foregroundStyle(colors.accent),
                ]}
              >
                {action}
              </Text>
            </HStack>
          </Button>
        )}
      </HStack>
      <Text modifiers={[...detail, fixedSize({ horizontal: false, vertical: true })]}>
        {`${books}  ·  ${chapters}`}
      </Text>
    </VStack>
  );
}

function OfflineFilters({ filter, setFilter }: Pick<ScreenState, 'filter' | 'setFilter'>) {
  const { colors, layout, radius, spacing } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 300 * fontScale;
  const selectedBackground = background(
    colors.accent,
    shapes.roundedRectangle({ cornerRadius: radius.sm }),
  );
  const buttons = OFFLINE_FILTER_OPTIONS.map(({ value, label }) => {
    const selected = value === filter;
    return (
      <Button
        key={value}
        onPress={() => setFilter(value)}
        modifiers={[
          buttonStyle('plain'),
          accessibilityLabel(value === 'partial' ? '筛选部分缓存的书籍' : `筛选${label}书籍`),
          ...(selected ? [accessibilityAddTraits(['isSelected'])] : []),
        ]}
      >
        <Text
          modifiers={[
            font({ textStyle: 'subheadline', weight: selected ? 'semibold' : 'regular' }),
            foregroundStyle(selected ? colors.onAccent : colors.secondaryLabel),
            padding({ vertical: spacing.sm }),
            frame({ maxWidth: Infinity }),
            ...(selected ? [selectedBackground] : []),
            frame({ minHeight: layout.minTouchTarget }),
            contentShape(shapes.rectangle()),
          ]}
        >
          {label}
        </Text>
      </Button>
    );
  });

  return (
    <VStack
      spacing={0}
      modifiers={[
        listRowBackground(colors.fill),
        listRowSeparatorTint(colors.separator),
        listRowInsets({
          top: spacing.xs,
          bottom: spacing.xs,
          leading: spacing.sm,
          trailing: spacing.sm,
        }),
      ]}
    >
      <HStack spacing={spacing.xs}>{stacked ? buttons.slice(0, 2) : buttons}</HStack>
      {stacked ? <HStack spacing={spacing.xs}>{buttons.slice(2)}</HStack> : null}
    </VStack>
  );
}

function showOfflineHelp() {
  Alert.alert(
    '离线说明',
    [
      '自动缓存会在阅读时预读当前章节前后的内容。关闭后保留章数设置，仍可手动离线。',
      '单本按目录顺序下载所选章数。全部离线会补齐书架上所有在线书的剩余章节，取消后保留已下载的章节。',
      '单本导出为 TXT，批量导出为 ZIP。未缓存章节会标记为 [未缓存章节]，不会额外下载。',
      '清除缓存会保留手动编辑的正文、阅读进度、书签和划线，不影响本地书籍和 RSS 文章。',
    ].join('\n\n'),
  );
}

export default function OfflineBooksScreen() {
  return (
    <MainPageTheme accentOnFill>
      <OfflineBooksContent />
    </MainPageTheme>
  );
}

function OfflineBooksContent() {
  const theme = useAppTheme();
  const { colors, spacing } = theme;
  const searchBar = useRef<SearchBarCommands>(null);
  const state = useOfflineBooksScreen();
  const { ready, summary, error, retry, setKeyword, filtering, filteredBooks } = state;
  const hasBooks = summary !== null && summary.totalBooks > 0;
  const detail = [font({ textStyle: 'footnote' }), foregroundStyle(colors.secondaryLabel)];
  const renderBook = ({ item }: { item: OfflineBookItem }) => (
    <OfflineBookRow item={item} row={state.getBookRow(item)} busy={state.busy} />
  );

  return (
    <>
      <Stack.Screen
        options={{
          ...mainPageStackOptions(theme),
          headerSearchBarOptions: hasBooks
            ? {
                ref: searchBar,
                placeholder: '搜索书名或作者',
                placement: 'stacked',
                autoCapitalize: 'none',
                barTintColor: colors.fill,
                textColor: colors.label,
                tintColor: colors.accent,
                hideNavigationBar: false,
                hideWhenScrolling: false,
                obscureBackground: false,
                onChangeText: (event) => setKeyword(event.nativeEvent.text),
                onSearchButtonPress: () => searchBar.current?.blur(),
                onCancelButtonPress: () => setKeyword(''),
              }
            : undefined,
        }}
      />
      {ready ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Menu
            icon="ellipsis"
            tintColor={colors.accent}
            accessibilityLabel="离线管理更多操作"
          >
            <Stack.Toolbar.MenuAction
              icon="square.and.arrow.up"
              disabled={!state.canExportAll}
              onPress={state.handleExportAll}
            >
              {filtering ? '导出筛选结果' : '导出缓存为 ZIP'}
            </Stack.Toolbar.MenuAction>
            <Stack.Toolbar.MenuAction icon="questionmark.circle" onPress={showOfflineHelp}>
              离线说明
            </Stack.Toolbar.MenuAction>
            <Stack.Toolbar.MenuAction
              icon="trash"
              destructive
              disabled={!state.canClearAll}
              onPress={state.handleClearAll}
            >
              清除全部缓存
            </Stack.Toolbar.MenuAction>
          </Stack.Toolbar.Menu>
        </Stack.Toolbar>
      ) : null}

      <Host
        style={{
          flex: 1,
          alignSelf: 'center',
          width: '100%',
          maxWidth: theme.layout.maxContentWidth,
          backgroundColor: colors.background,
        }}
        alignment="center"
        colorScheme={theme.scheme}
        seedColor={colors.accent}
      >
        <List
          modifiers={[
            listStyle('insetGrouped'),
            scrollContentBackground('hidden'),
            scrollDismissesKeyboard('immediately'),
            tint(colors.accent),
          ]}
        >
          {ready ? (
            <Section>
              {hasBooks ? <CacheOverview state={state} /> : null}
              <AutoCacheRow />
            </Section>
          ) : null}
          {!ready || (!summary && !error) ? (
            <ProgressView modifiers={[listRowBackground(colors.background), tint(colors.accent)]}>
              <Text modifiers={detail}>正在读取离线书籍</Text>
            </ProgressView>
          ) : !hasBooks ? (
            <VStack
              spacing={spacing.md}
              modifiers={[listRowBackground(colors.background), padding({ vertical: spacing.xxl })]}
            >
              <Image
                systemName={error ? 'exclamationmark.triangle' : 'arrow.down.circle'}
                color={colors.accent}
                size={36}
              />
              <Text modifiers={[font({ textStyle: 'headline' }), foregroundStyle(colors.label)]}>
                {error ? '离线书籍加载失败' : '还没有在线书籍'}
              </Text>
              <Text modifiers={detail}>
                {error ?? '将在线书加入书架后，就可以在这里选择离线章数和管理缓存。'}
              </Text>
              {error ? (
                <Button label="重试" onPress={retry} modifiers={[buttonStyle('bordered')]} />
              ) : null}
            </VStack>
          ) : (
            <Section
              header={
                <Text modifiers={detail}>
                  {filtering
                    ? `匹配 ${filteredBooks.length} 本 / 共 ${summary.totalBooks} 本`
                    : '在线书籍'}
                </Text>
              }
            >
              <OfflineFilters filter={state.filter} setFilter={state.setFilter} />
              {filteredBooks.length === 0 ? (
                <Text
                  modifiers={[
                    ...detail,
                    listRowBackground(colors.fill),
                    padding({ vertical: spacing.lg }),
                  ]}
                >
                  没有匹配的书籍，换个关键词或筛选条件试试
                </Text>
              ) : (
                <List.ForEach data={filteredBooks} keyExtractor={bookKey}>
                  {renderBook}
                </List.ForEach>
              )}
            </Section>
          )}
        </List>
      </Host>
    </>
  );
}
