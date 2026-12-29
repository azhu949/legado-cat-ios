import {
  Button,
  ContentUnavailableView,
  Host,
  HStack,
  Image,
  List,
  Menu,
  Picker,
  ProgressView,
  RNHostView,
  Section,
  Text,
  Toggle,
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
  listStyle,
  menuOrder,
  minimumScaleFactor,
  pickerStyle,
  progressViewStyle,
  shapes,
  tag,
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { useRef } from 'react';
import { View } from 'react-native';
import type { SearchBarCommands } from 'react-native-screens';

import { BookCover } from '@/features/bookshelf/components/BookCover';
import { coverToneIndex } from '@/features/bookshelf/utils/coverTone';
import {
  OFFLINE_FILTER_OPTIONS,
  useOfflineBooksScreen,
} from '@/features/offline-books/useOfflineBooksScreen';
import type { OfflineBookItem } from '@/services/offlineBooks';
import { AUTO_CACHE_COUNT_OPTIONS, useReaderSettingsStore } from '@/stores/readerSettingsStore';
import { useAppTheme } from '@/theme';
import { formatFileSize } from '@/utils/format';
import { IOS_MAJOR_VERSION } from '@/utils/iosVersion';

function bookKey(item: OfflineBookItem) {
  return item.bookId;
}

function AutoCacheSection() {
  const enabled = useReaderSettingsStore((state) => state.autoCacheEnabled);
  const nextCount = useReaderSettingsStore((state) => state.autoCacheCount);
  const previousCount = useReaderSettingsStore((state) => state.autoCachePreviousCount);
  const setEnabled = useReaderSettingsStore((state) => state.setAutoCacheEnabled);
  const setNextCount = useReaderSettingsStore((state) => state.setAutoCacheCount);
  const setPreviousCount = useReaderSettingsStore((state) => state.setAutoCachePreviousCount);

  return (
    <Section title="阅读时预读" footer={<Text>关闭自动缓存会保留预读章数，不影响手动离线。</Text>}>
      <Toggle label="自动缓存" isOn={enabled} onIsOnChange={setEnabled} />
      {enabled ? (
        <>
          <Picker
            label="后续预读章数"
            selection={nextCount}
            onSelectionChange={setNextCount}
            modifiers={[pickerStyle('menu')]}
          >
            {AUTO_CACHE_COUNT_OPTIONS.map((count) => (
              <Text key={count} modifiers={[tag(count)]}>{`${count} 章`}</Text>
            ))}
          </Picker>
          <Picker
            label="前向预读章数"
            selection={previousCount}
            onSelectionChange={setPreviousCount}
            modifiers={[pickerStyle('menu')]}
          >
            {AUTO_CACHE_COUNT_OPTIONS.map((count) => (
              <Text key={count} modifiers={[tag(count)]}>{`${count} 章`}</Text>
            ))}
          </Picker>
        </>
      ) : null}
    </Section>
  );
}

const CHAPTER_PRESETS = [1, 5, 10, 20, 50, 100, 200, 500];

function ChapterCountMenu({
  item,
  count,
  busy,
  onSelect,
  onCustom,
}: {
  item: OfflineBookItem;
  count: number;
  busy: boolean;
  onSelect: (value: number) => void;
  onCustom: () => void;
}) {
  const needsCatalog = item.totalChapters === 0;
  const selection = needsCatalog || count < item.pendingChapters ? count : 0;
  const remaining = needsCatalog ? '全部章节' : `全部剩余 ${item.pendingChapters} 章`;
  const value = selection ? `${selection} 章` : remaining;
  const options = CHAPTER_PRESETS.filter((preset) => needsCatalog || preset < item.pendingChapters);
  if (selection && !options.includes(selection)) {
    options.push(selection);
    options.sort((a, b) => a - b);
  }

  return (
    <Menu
      label={`本次离线 · ${value}`}
      systemImage="chevron.up.chevron.down"
      modifiers={[
        menuOrder('fixed'),
        disabled(busy),
        accessibilityLabel(`${item.title} 本次离线章数`),
        accessibilityValue(value),
      ]}
    >
      <Picker
        label="本次离线章数"
        selection={selection}
        onSelectionChange={onSelect}
        modifiers={[pickerStyle('inline')]}
      >
        <Text modifiers={[tag(0)]}>{remaining}</Text>
        {options.map((option) => (
          <Text key={option} modifiers={[tag(option)]}>{`${option} 章`}</Text>
        ))}
      </Picker>
      <Button label="自定义章数…" systemImage="number" onPress={onCustom} />
    </Menu>
  );
}

function OfflineStat({ label, value }: { label: string; value: string }) {
  const theme = useAppTheme();

  return (
    <VStack
      alignment="leading"
      spacing={theme.spacing.xs}
      modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}
    >
      <Text
        modifiers={[font({ textStyle: 'caption' }), foregroundStyle(theme.colors.secondaryLabel)]}
      >
        {label}
      </Text>
      <Text modifiers={[font({ textStyle: 'subheadline' }), lineLimit(1), minimumScaleFactor(0.7)]}>
        {value}
      </Text>
    </VStack>
  );
}

export default function OfflineBooksScreen() {
  const theme = useAppTheme();
  const searchBar = useRef<SearchBarCommands>(null);
  const {
    ready,
    summary,
    error,
    retry,
    setKeyword,
    filter,
    setFilter,
    filtering,
    filteredBooks,
    getBookRow,
    busy,
    hasActiveTasks,
    cancelingAll,
    cancelAll,
    canStartAll,
    handleStartAll,
    canExportAll,
    exportingAll,
    handleExportAll,
    canClearAll,
    clearingAll,
    handleClearAll,
  } = useOfflineBooksScreen();
  const hasBooks = summary !== null && summary.totalBooks > 0;
  const size = theme.layout.minTouchTarget;
  const detailStyle = [
    font({ textStyle: 'footnote' }),
    foregroundStyle(theme.colors.secondaryLabel),
  ];

  const renderBook = ({ item }: { item: OfflineBookItem }) => {
    const row = getBookRow(item);
    const author = item.author ?? '未知作者';
    const meta =
      item.totalChapters === 0
        ? '离线时自动加载目录'
        : `${item.cachedChapters} / ${item.totalChapters} 章 · ${formatFileSize(item.cachedBytes)}`;
    const action = row.task ? (row.task.canceling ? '取消中' : '取消') : row.startLabel;

    return (
      <VStack alignment="leading" spacing={theme.spacing.sm}>
        <HStack spacing={theme.spacing.xs}>
          <Button
            onPress={row.onOpen}
            modifiers={[
              buttonStyle('plain'),
              accessibilityLabel(`打开 ${item.title}`),
              accessibilityValue(`${author}，${meta}`),
            ]}
          >
            <HStack
              spacing={theme.spacing.md}
              modifiers={[
                frame({ maxWidth: Infinity, alignment: 'leading' }),
                contentShape(shapes.rectangle()),
              ]}
            >
              <RNHostView matchContents>
                <View collapsable={false} pointerEvents="none" accessibilityElementsHidden>
                  <BookCover
                    key={item.bookId}
                    title={item.title}
                    author={item.author ?? undefined}
                    coverUrl={item.coverUrl}
                    toneIndex={coverToneIndex(item.bookId, theme.coverTones.length)}
                    width={44}
                    height={60}
                    borderRadius={theme.radius.sm}
                  />
                </View>
              </RNHostView>
              <VStack alignment="leading" spacing={theme.spacing.xxs}>
                <Text modifiers={[font({ textStyle: 'body' }), lineLimit(1)]}>{item.title}</Text>
                <Text modifiers={[...detailStyle, lineLimit(1)]}>{author}</Text>
                <Text modifiers={detailStyle}>{meta}</Text>
              </VStack>
            </HStack>
          </Button>
          {!row.task && item.cachedChapters > 0 ? (
            <Menu
              label={
                <Image
                  systemName="ellipsis.circle"
                  color={theme.colors.accent}
                  modifiers={[
                    frame({ width: size, height: size }),
                    contentShape(shapes.rectangle()),
                  ]}
                />
              }
              modifiers={[
                menuOrder('fixed'),
                accessibilityLabel(`管理 ${item.title} 的缓存`),
                disabled(busy),
              ]}
            >
              <Button label="导出缓存" systemImage="square.and.arrow.up" onPress={row.onExport} />
              <Button
                label="清除缓存"
                systemImage="trash"
                role="destructive"
                onPress={row.onClear}
              />
            </Menu>
          ) : null}
        </HStack>
        {row.progress !== null ? (
          <ProgressView
            value={row.progress}
            modifiers={[progressViewStyle('linear'), accessibilityLabel(`${item.title} 离线进度`)]}
          />
        ) : null}
        {row.startLabel && (item.totalChapters === 0 || item.pendingChapters > 1) ? (
          <ChapterCountMenu
            key={item.bookId}
            item={item}
            count={row.chapterLimit}
            busy={busy}
            onSelect={row.selectChapterLimit}
            onCustom={row.onCustomChapterLimit}
          />
        ) : null}
        <HStack spacing={theme.spacing.sm}>
          <Text modifiers={[...detailStyle, frame({ maxWidth: Infinity, alignment: 'leading' })]}>
            {row.clearing ? '正在清除缓存' : row.exporting ? '正在导出' : row.statusLabel}
          </Text>
          {action ? (
            <Button
              onPress={row.task ? row.onCancel : row.onStart}
              modifiers={[
                buttonStyle('borderless'),
                disabled(row.task ? row.task.canceling : busy),
                accessibilityLabel(`${action} ${item.title}`),
              ]}
            >
              <Text
                modifiers={[
                  font({ textStyle: 'subheadline' }),
                  frame({ minWidth: size, minHeight: size }),
                ]}
              >
                {action}
              </Text>
            </Button>
          ) : null}
        </HStack>
      </VStack>
    );
  };

  const emptyTitle = error ? '离线书籍加载失败' : '还没有在线书籍';
  const emptyDescription = error ?? '将在线书加入书架后，就可以在这里选择离线章数和管理缓存。';
  const emptyAction = error ? <Button label="重试" onPress={retry} /> : undefined;

  return (
    <>
      <Stack.Screen
        options={{
          headerSearchBarOptions: hasBooks
            ? {
                ref: searchBar,
                placeholder: '搜索书名或作者',
                placement: 'stacked',
                autoCapitalize: 'none',
                tintColor: theme.colors.accent,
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
      {hasBooks ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel="批量管理缓存">
            <Stack.Toolbar.MenuAction
              icon="square.and.arrow.up"
              disabled={!canExportAll}
              onPress={handleExportAll}
            >
              {filtering ? '导出筛选结果' : '导出缓存'}
            </Stack.Toolbar.MenuAction>
            <Stack.Toolbar.MenuAction
              icon="trash"
              destructive
              disabled={!canClearAll}
              onPress={handleClearAll}
            >
              清除全部缓存
            </Stack.Toolbar.MenuAction>
          </Stack.Toolbar.Menu>
        </Stack.Toolbar>
      ) : null}

      <Host
        style={{ flex: 1 }}
        alignment="center"
        colorScheme={theme.scheme}
        seedColor={theme.colors.accent}
      >
        <List modifiers={[listStyle('insetGrouped')]}>
          {ready ? <AutoCacheSection /> : null}
          {!ready || (!summary && !error) ? (
            <ProgressView>
              <Text>正在读取离线书籍</Text>
            </ProgressView>
          ) : !hasBooks ? (
            IOS_MAJOR_VERSION >= 17 ? (
              <ContentUnavailableView
                systemImage={error ? 'exclamationmark.triangle' : 'arrow.down.circle'}
                title={emptyTitle}
                description={emptyDescription}
                actions={emptyAction}
              />
            ) : (
              <VStack spacing={theme.spacing.md}>
                <Text modifiers={[font({ textStyle: 'headline' })]}>{emptyTitle}</Text>
                <Text modifiers={detailStyle}>{emptyDescription}</Text>
                {emptyAction}
              </VStack>
            )
          ) : (
            <>
              <Section
                title="离线缓存"
                footer={
                  <Text>
                    单本按目录顺序下载所选章数。「全部离线」会补齐所有书的剩余章节，取消后保留已下载的章节。
                  </Text>
                }
              >
                <HStack spacing={theme.spacing.sm}>
                  <OfflineStat
                    label="已离线"
                    value={`${summary.offlineBooks} / ${summary.totalBooks} 本`}
                  />
                  <OfflineStat
                    label="已缓存章节"
                    value={`${summary.cachedChapters} / ${summary.totalChapters} 章`}
                  />
                  <OfflineStat label="正文占用" value={formatFileSize(summary.cachedBytes)} />
                </HStack>
                {exportingAll || clearingAll ? (
                  <ProgressView>
                    <Text>{exportingAll ? '正在导出缓存' : '正在清除全部缓存'}</Text>
                  </ProgressView>
                ) : hasActiveTasks ? (
                  <Button
                    label={cancelingAll ? '取消中' : '取消全部'}
                    systemImage="xmark.circle"
                    onPress={cancelAll}
                    modifiers={[disabled(cancelingAll)]}
                  />
                ) : (
                  <Button
                    label="全部离线"
                    systemImage="arrow.down.circle"
                    onPress={handleStartAll}
                    modifiers={[disabled(!canStartAll)]}
                  />
                )}
              </Section>
              <Section
                title={
                  filtering
                    ? `匹配 ${filteredBooks.length} 本 / 共 ${summary.totalBooks} 本`
                    : '在线书籍'
                }
                footer={
                  <Text>
                    清除缓存会保留手动编辑的正文、阅读进度、书签与划线，不影响本地书籍和 RSS
                    文章。单本导出为 TXT，批量导出为 ZIP，未缓存章节会标记为
                    [未缓存章节]，不会额外下载。
                  </Text>
                }
              >
                <Picker
                  label="离线状态"
                  selection={filter}
                  onSelectionChange={setFilter}
                  modifiers={[pickerStyle('segmented')]}
                >
                  {OFFLINE_FILTER_OPTIONS.map(({ value, label }) => (
                    <Text key={value} modifiers={[tag(value)]}>
                      {label}
                    </Text>
                  ))}
                </Picker>
                {filteredBooks.length === 0 ? (
                  <Text modifiers={detailStyle}>没有匹配的书籍，换个关键词或筛选条件试试</Text>
                ) : (
                  <List.ForEach data={filteredBooks} keyExtractor={bookKey}>
                    {renderBook}
                  </List.ForEach>
                )}
              </Section>
            </>
          )}
        </List>
      </Host>
    </>
  );
}
