import {
  BottomSheet,
  Button,
  Form,
  Host,
  Label,
  LabeledContent,
  List,
  NavigationStack,
  Picker,
  ProgressView,
  Section,
  Text,
  Toolbar,
  ToolbarItem,
  VStack,
} from '@expo/ui/swift-ui';
import {
  disabled,
  font,
  foregroundStyle,
  listStyle,
  navigationBarTitleDisplayMode,
  navigationTitle,
  pickerStyle,
  preferredColorScheme,
  presentationDetents,
  presentationDragIndicator,
  tag,
  textSelection,
} from '@expo/ui/swift-ui/modifiers';
import * as Clipboard from 'expo-clipboard';
import { Stack, useRouter } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { Alert } from 'react-native';

import {
  LIMIT_DEFAULT_NOTE,
  LIMIT_NOTE,
  STORAGE_NOTE,
  TABLES_NOTE,
  USER_DATA_NOTE,
  useStorageScreen,
} from '@/features/storage/useStorageScreen';
import { CHAPTER_CACHE_LIMIT_OPTIONS } from '@/services/chapterCacheLimit';
import type { StorageTableStat } from '@/services/storage';
import { useAppTheme } from '@/theme';
import { getErrorMessage } from '@/utils/errors';
import { formatFileSize } from '@/utils/format';

const usageSymbols = {
  database: 'cylinder',
  bookFiles: 'books.vertical',
  covers: 'photo',
  fonts: 'textformat',
  tts: 'waveform',
  sourceFiles: 'arrow.down.doc',
  backups: 'archivebox',
  web: 'globe',
} as const;

const cleanupSymbols = {
  chapter: 'doc.text',
  tts: 'waveform',
  sourceFiles: 'arrow.down.doc',
  backups: 'trash',
  web: 'globe',
} as const;

function StorageLabel({
  symbol,
  title,
  subtitle,
}: {
  symbol: ComponentProps<typeof Label>['systemImage'];
  title: string;
  subtitle: string;
}) {
  const theme = useAppTheme();
  return (
    <Label systemImage={symbol}>
      <VStack alignment="leading" spacing={theme.spacing.xxs}>
        <Text>{title}</Text>
        <Text
          modifiers={[
            font({ textStyle: 'footnote' }),
            foregroundStyle(theme.colors.secondaryLabel),
          ]}
        >
          {subtitle}
        </Text>
      </VStack>
    </Label>
  );
}

function StorageTables({
  tables,
  message,
  onClose,
}: {
  tables: StorageTableStat[];
  message: string;
  onClose: () => void;
}) {
  const theme = useAppTheme();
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
        preferredColorScheme(theme.scheme),
        presentationDetents(['medium', 'large']),
        presentationDragIndicator('visible'),
      ]}
    >
      <Toolbar>
        <Form modifiers={[navigationTitle('数据表行数'), navigationBarTitleDisplayMode('inline')]}>
          <Section footer={<Text>{TABLES_NOTE}</Text>}>
            {tables.map((table) => (
              <LabeledContent key={table.name} label={table.label}>
                <Text modifiers={[textSelection(true)]}>{`${table.rows} 行`}</Text>
              </LabeledContent>
            ))}
          </Section>
        </Form>
        <Toolbar.Content>
          <ToolbarItem placement="topBarLeading">
            <Button label={copied ? '已复制' : '复制'} onPress={() => void copy()} />
          </ToolbarItem>
          <ToolbarItem placement="confirmationAction">
            <Button label="完成" onPress={onClose} />
          </ToolbarItem>
        </Toolbar.Content>
      </Toolbar>
    </NavigationStack>
  );
}

export default function StorageScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const {
    goBack,
    overview,
    loadError,
    refresh,
    busy,
    usageRows,
    cleanupRows,
    cacheLimitBytes,
    handleSelectCacheLimit,
    handleClearAll,
    tablesOpen,
    setTablesOpen,
    tablesMessage,
    handleVacuum,
  } = useStorageScreen();

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: '存储管理',
          headerBackButtonDisplayMode: 'minimal',
          headerTintColor: theme.colors.label,
          headerStyle: { backgroundColor: theme.colors.background },
          headerShadowVisible: false,
        }}
      />
      {!router.canGoBack() ? (
        <Stack.Toolbar placement="left">
          <Stack.Toolbar.Button icon="chevron.left" onPress={goBack}>
            返回
          </Stack.Toolbar.Button>
        </Stack.Toolbar>
      ) : null}
      <Host style={{ flex: 1 }} colorScheme={theme.scheme} seedColor={theme.colors.accent}>
        <List modifiers={[listStyle('insetGrouped')]}>
          <Section title="应用已用空间" footer={<Text>{STORAGE_NOTE}</Text>}>
            {overview ? (
              <Text modifiers={[font({ textStyle: 'largeTitle', weight: 'semibold' })]}>
                {formatFileSize(overview.totalBytes)}
              </Text>
            ) : !loadError ? (
              <ProgressView>
                <Text>正在统计存储占用</Text>
              </ProgressView>
            ) : null}
            {loadError ? <Text>{loadError}</Text> : null}
            {loadError ? (
              <Button
                label="重试"
                systemImage="arrow.clockwise"
                onPress={() => void refresh()}
                modifiers={[disabled(!!busy)]}
              />
            ) : null}
          </Section>
          {overview ? (
            <Section title="占用明细">
              {usageRows.map(({ id, title, subtitle, trailing }) => (
                <LabeledContent
                  key={id}
                  label={
                    <StorageLabel symbol={usageSymbols[id]} title={title} subtitle={subtitle} />
                  }
                >
                  <Text>{trailing}</Text>
                </LabeledContent>
              ))}
            </Section>
          ) : null}
          <Section title="自动清理" footer={<Text>{`${LIMIT_DEFAULT_NOTE}\n${LIMIT_NOTE}`}</Text>}>
            <Picker
              label="正文缓存上限"
              selection={cacheLimitBytes}
              onSelectionChange={handleSelectCacheLimit}
              modifiers={[pickerStyle('menu'), disabled(!!busy)]}
            >
              {CHAPTER_CACHE_LIMIT_OPTIONS.map(({ bytes, label }) => (
                <Text key={bytes} modifiers={[tag(bytes)]}>
                  {label}
                </Text>
              ))}
            </Picker>
            {busy === 'limit' ? (
              <ProgressView>
                <Text>正在应用缓存上限</Text>
              </ProgressView>
            ) : null}
          </Section>
          <Section title="清理" footer={<Text>{USER_DATA_NOTE}</Text>}>
            {cleanupRows.map(({ id, title, subtitle, trailing, onPress }) => (
              <Button key={id} onPress={onPress} modifiers={[disabled(!!busy || !onPress)]}>
                <StorageLabel
                  symbol={cleanupSymbols[id]}
                  title={busy === id ? `${title}（处理中）` : title}
                  subtitle={trailing ? `${trailing} · ${subtitle}` : subtitle}
                />
              </Button>
            ))}
            <Button
              label={busy === 'all' ? '正在清理' : '一键清理'}
              systemImage="eraser"
              role="destructive"
              onPress={handleClearAll}
              modifiers={[disabled(!!busy || !overview)]}
            />
          </Section>
          <Section title="数据库" footer={<Text>整理数据库会回收删除数据后留下的空闲页。</Text>}>
            <Button onPress={() => setTablesOpen(true)} modifiers={[disabled(!overview || !!busy)]}>
              <LabeledContent label={<Label title="数据表行数" systemImage="tablecells" />}>
                <Text>{overview ? `${overview.database.tables.length} 项` : '—'}</Text>
              </LabeledContent>
            </Button>
            <Button
              label={busy === 'vacuum' ? '正在整理数据库' : '整理数据库'}
              systemImage="wrench.and.screwdriver"
              onPress={handleVacuum}
              modifiers={[disabled(!!busy)]}
            />
          </Section>
        </List>
        {overview ? (
          <BottomSheet isPresented={tablesOpen} onIsPresentedChange={setTablesOpen}>
            <StorageTables
              tables={overview.database.tables}
              message={tablesMessage}
              onClose={() => setTablesOpen(false)}
            />
          </BottomSheet>
        ) : null}
      </Host>
    </>
  );
}
