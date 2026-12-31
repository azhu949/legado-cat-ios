import {
  BottomSheet,
  Button,
  Form,
  Host,
  LabeledContent,
  List,
  NavigationStack,
  Picker,
  ProgressView,
  Section,
  Text,
  Toolbar,
  ToolbarItem,
} from '@expo/ui/swift-ui';
import {
  background,
  disabled,
  foregroundStyle,
  listRowBackground,
  listRowSeparatorTint,
  listStyle,
  monospacedDigit,
  navigationBarTitleDisplayMode,
  navigationTitle,
  pickerStyle,
  preferredColorScheme,
  presentationBackground,
  presentationDetents,
  presentationDragIndicator,
  scrollContentBackground,
  tag,
  textSelection,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import * as Clipboard from 'expo-clipboard';
import { Stack } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert } from 'react-native';

import { StorageUsage, UsageItem } from '@/features/storage/StorageUsage';
import {
  LIMIT_DEFAULT_NOTE,
  LIMIT_NOTE,
  TABLES_NOTE,
  USER_DATA_NOTE,
  useStorageScreen,
} from '@/features/storage/useStorageScreen';
import { CHAPTER_CACHE_LIMIT_OPTIONS } from '@/services/chapterCacheLimit';
import type { StorageTableStat } from '@/services/storage';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';
import { getErrorMessage } from '@/utils/errors';
import { formatFileSize } from '@/utils/format';

const helpSections = [
  {
    title: '一键清理',
    text: '清理在线书正文缓存、朗读音频、书源文件和网页缓存，并删除旧的本地备份。最新一份本地备份会保留。',
  },
  { title: '正文缓存上限', text: `${LIMIT_DEFAULT_NOTE}\n${LIMIT_NOTE}` },
  { title: '书籍与字体', text: USER_DATA_NOTE },
  { title: '整理数据库', text: TABLES_NOTE },
];

function StorageTables({ tables }: { tables: StorageTableStat[] }) {
  const { colors } = useAppTheme();
  return (
    <Section
      footer={<Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>{TABLES_NOTE}</Text>}
    >
      {tables.map((table) => (
        <LabeledContent
          key={table.name}
          label={<Text modifiers={[foregroundStyle(colors.label)]}>{table.label}</Text>}
          modifiers={[listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)]}
        >
          <Text
            modifiers={[
              foregroundStyle(colors.secondaryLabel),
              monospacedDigit(),
              textSelection(true),
            ]}
          >
            {`${table.rows} 行`}
          </Text>
        </LabeledContent>
      ))}
    </Section>
  );
}

function StorageSheet({
  title,
  message = '',
  onClose,
  children,
}: {
  title: string;
  message?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { colors, scheme } = useAppTheme();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      const success = await Clipboard.setStringAsync(message);
      setCopied(success);
      if (!success) Alert.alert('复制失败', '请重试。');
    } catch (error) {
      setCopied(false);
      Alert.alert('复制失败', getErrorMessage(error));
    }
  };

  return (
    <NavigationStack
      modifiers={[
        preferredColorScheme(scheme),
        presentationBackground(colors.background),
        tint(colors.accent),
        presentationDetents(['medium', 'large']),
        presentationDragIndicator('visible'),
      ]}
    >
      <Toolbar>
        <Form
          modifiers={[
            navigationTitle(title),
            navigationBarTitleDisplayMode('inline'),
            scrollContentBackground('hidden'),
            background(colors.background),
          ]}
        >
          {children}
        </Form>
        <Toolbar.Content>
          {message ? (
            <ToolbarItem placement="topBarLeading">
              <Button label={copied ? '已复制' : '复制'} onPress={() => void copy()} />
            </ToolbarItem>
          ) : null}
          <ToolbarItem placement="confirmationAction">
            <Button label="完成" onPress={onClose} />
          </ToolbarItem>
        </Toolbar.Content>
      </Toolbar>
    </NavigationStack>
  );
}

export default function StorageScreen() {
  return (
    <MainPageTheme accentOnFill>
      <StorageContent />
    </MainPageTheme>
  );
}

function StorageContent() {
  const theme = useAppTheme();
  const { colors } = theme;
  const [helpOpen, setHelpOpen] = useState(false);
  const state = useStorageScreen();
  const { overview, busy, cacheLimitBytes, tablesOpen, setTablesOpen } = state;
  const cache = overview?.chapterCache;
  const note = [foregroundStyle(colors.secondaryLabel)];
  const row = [listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)];

  return (
    <>
      <Stack.Screen options={mainPageStackOptions(theme)} />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon="info.circle"
          accessibilityLabel="存储与清理说明"
          tintColor={colors.accent}
          onPress={() => setHelpOpen(true)}
        />
      </Stack.Toolbar>
      <Host
        style={{
          flex: 1,
          alignSelf: 'center',
          width: '100%',
          maxWidth: theme.layout.maxContentWidth,
          backgroundColor: colors.background,
        }}
        colorScheme={theme.scheme}
        seedColor={colors.accent}
      >
        <List
          modifiers={[
            listStyle('insetGrouped'),
            scrollContentBackground('hidden'),
            tint(colors.accent),
          ]}
        >
          <StorageUsage state={state} />
          <Section
            header={<Text modifiers={note}>正文缓存</Text>}
            footer={
              <Text modifiers={note}>
                {cacheLimitBytes === 0
                  ? '已关闭自动清理，现有缓存会保留。'
                  : '超出上限时，优先清理最早缓存的在线书章节。'}
              </Text>
            }
          >
            {cache ? (
              <UsageItem
                title="在线书正文"
                detail={`${cache.books} 本 · ${cache.chapters} 章 · ${formatFileSize(cache.bytes)}`}
                value={busy === 'chapter' ? '清理中' : '清理'}
                onPress={state.handleClearChapterCache}
                inactive={!!busy || cache.chapters === 0}
              />
            ) : null}
            <Picker
              label={<Text modifiers={[foregroundStyle(colors.label)]}>正文缓存上限</Text>}
              selection={cacheLimitBytes}
              onSelectionChange={state.handleSelectCacheLimit}
              modifiers={[...row, pickerStyle('menu'), tint(colors.accent), disabled(!!busy)]}
            >
              {CHAPTER_CACHE_LIMIT_OPTIONS.map(({ bytes, label }) => (
                <Text key={bytes} modifiers={[tag(bytes)]}>
                  {label}
                </Text>
              ))}
            </Picker>
            {busy === 'limit' ? (
              <ProgressView modifiers={[...row, tint(colors.accent)]}>
                <Text modifiers={note}>正在应用缓存上限</Text>
              </ProgressView>
            ) : null}
          </Section>
        </List>
        <BottomSheet isPresented={helpOpen} onIsPresentedChange={setHelpOpen}>
          <StorageSheet title="存储与清理说明" onClose={() => setHelpOpen(false)}>
            {helpSections.map(({ title, text }) => (
              <Section key={title} header={<Text modifiers={note}>{title}</Text>}>
                <Text modifiers={[...row, foregroundStyle(colors.label)]}>{text}</Text>
              </Section>
            ))}
          </StorageSheet>
        </BottomSheet>
        {overview ? (
          <BottomSheet isPresented={tablesOpen} onIsPresentedChange={setTablesOpen}>
            <StorageSheet
              title="数据表行数"
              message={state.tablesMessage}
              onClose={() => setTablesOpen(false)}
            >
              <StorageTables tables={overview.database.tables} />
            </StorageSheet>
          </BottomSheet>
        ) : null}
      </Host>
    </>
  );
}
