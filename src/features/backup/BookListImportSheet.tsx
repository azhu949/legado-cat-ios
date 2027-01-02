import {
  BottomSheet,
  Button,
  HStack,
  Image,
  List,
  NavigationStack,
  Picker,
  Section,
  Text,
  Toolbar,
  ToolbarItem,
  VStack,
} from '@expo/ui/swift-ui';
import {
  background,
  buttonStyle,
  disabled,
  fixedSize,
  font,
  foregroundStyle,
  frame,
  interactiveDismissDisabled,
  listRowBackground,
  listRowSeparatorTint,
  listStyle,
  navigationBarTitleDisplayMode,
  navigationTitle,
  pickerStyle,
  preferredColorScheme,
  presentationBackground,
  presentationDetents,
  presentationDragIndicator,
  scrollContentBackground,
  tag,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';

import { useAppTheme } from '@/theme';
import type { useBackupScreen } from './useBackupScreen';
import type { BookImportRow } from './useBookListImport';

type SheetProps = Pick<
  ReturnType<typeof useBackupScreen>,
  'bookImport' | 'handleExportBookList' | 'busy'
>;
type Outcome = BookImportRow['outcome'];
type Filter = 'all' | Outcome;

const labels = {
  all: '全部',
  added: '新增',
  existed: '已存在',
  not_found: '未找到',
  failed: '失败',
  unprocessed: '未处理',
};
const symbols = {
  added: 'checkmark.circle.fill',
  existed: 'books.vertical',
  not_found: 'magnifyingglass',
  failed: 'exclamationmark.triangle',
  unprocessed: 'pause.circle',
} as const;

function rowKey(row: BookImportRow) {
  return String(row.index);
}

function renderDetail({ item }: { item: BookImportRow }) {
  return <ImportDetail row={item} />;
}

function ImportDetail({ row }: { row: BookImportRow }) {
  const { colors, spacing } = useAppTheme();
  const { book, outcome, detail } = row;
  const problem = outcome === 'failed' || outcome === 'not_found';
  const statusColor = problem ? colors.danger : colors.secondaryLabel;
  const wrap = fixedSize({ horizontal: false, vertical: true });

  return (
    <VStack
      alignment="leading"
      spacing={spacing.xs}
      modifiers={[listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)]}
    >
      <Text modifiers={[foregroundStyle(colors.label), wrap]}>{book.name}</Text>
      {book.author ? (
        <Text
          modifiers={[
            font({ textStyle: 'subheadline' }),
            foregroundStyle(colors.secondaryLabel),
            wrap,
          ]}
        >
          {book.author}
        </Text>
      ) : null}
      <HStack spacing={spacing.xs} alignment="firstTextBaseline">
        <Image systemName={symbols[outcome]} color={statusColor} size={13} />
        <Text modifiers={[font({ textStyle: 'footnote' }), foregroundStyle(statusColor), wrap]}>
          {detail ? `${labels[outcome]} · ${detail}` : labels[outcome]}
        </Text>
      </HStack>
    </VStack>
  );
}

export function BookListImportSheet({ bookImport, handleExportBookList, busy }: SheetProps) {
  const { colors, scheme, spacing } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const { report, reportOpen, setReportOpen, retry } = bookImport;
  const [filter, setFilter] = useState<Filter>('all');
  const queued = useRef<BookImportRow[] | null>(null);
  const exporting = busy === 'export-list';
  const rows = report?.rows ?? [];
  const counts = {
    all: rows.length,
    added: 0,
    existed: 0,
    not_found: 0,
    failed: 0,
    unprocessed: 0,
  };
  for (const row of rows) counts[row.outcome] += 1;

  const filters = (Object.keys(counts) as Filter[]).filter((key) => counts[key] > 0);
  const visible = filter === 'all' ? rows : rows.filter((row) => row.outcome === filter);
  const problems = visible.filter((row) => row.outcome === 'failed' || row.outcome === 'not_found');
  const remaining = visible.filter((row) => row.outcome === 'unprocessed');
  const rowStyle = [listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)];
  const actionStyle = [...rowStyle, buttonStyle('borderless'), disabled(exporting)];
  const metric = (key: Outcome) => (
    <VStack
      alignment="leading"
      spacing={spacing.xxs}
      modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}
    >
      <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(colors.secondaryLabel)]}>
        {labels[key]}
      </Text>
      <Text modifiers={[font({ textStyle: 'headline' }), foregroundStyle(colors.label)]}>
        {`${counts[key]} 本`}
      </Text>
    </VStack>
  );

  function start(selected: BookImportRow[]) {
    if (queued.current || busy) return;
    queued.current = selected;
    setReportOpen(false);
  }

  function handleDismiss() {
    // 等系统面板完全收起后再启动，避免快速完成的重试结果被关闭动画吞掉。
    const selected = queued.current;
    queued.current = null;
    setFilter('all');
    if (selected) retry(selected);
  }

  const title = report?.title ?? '书单导入结果';
  return (
    <BottomSheet
      isPresented={reportOpen}
      onIsPresentedChange={setReportOpen}
      onDismiss={handleDismiss}
    >
      <NavigationStack
        modifiers={[
          preferredColorScheme(scheme),
          presentationBackground(colors.background),
          presentationDetents(['large']),
          presentationDragIndicator('visible'),
          interactiveDismissDisabled(exporting),
          tint(colors.accent),
        ]}
      >
        <Toolbar>
          <List
            modifiers={[
              navigationTitle(title),
              navigationBarTitleDisplayMode('inline'),
              listStyle('insetGrouped'),
              scrollContentBackground('hidden'),
              background(colors.background),
            ]}
          >
            <Section
              header={
                <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>{report?.summary}</Text>
              }
            >
              {width < 360 * fontScale ? (
                <VStack spacing={spacing.md} modifiers={rowStyle}>
                  <HStack>
                    {metric('added')}
                    {metric('existed')}
                  </HStack>
                  <HStack>
                    {metric('not_found')}
                    {metric('failed')}
                  </HStack>
                </VStack>
              ) : (
                <HStack spacing={spacing.sm} modifiers={rowStyle}>
                  {metric('added')}
                  {metric('existed')}
                  {metric('not_found')}
                  {metric('failed')}
                </HStack>
              )}
              <Picker
                label="筛选书籍"
                selection={filter}
                onSelectionChange={setFilter}
                modifiers={[...rowStyle, pickerStyle('menu'), disabled(exporting)]}
              >
                {filters.map((key) => (
                  <Text key={key} modifiers={[tag(key)]}>
                    {`${labels[key]}（${counts[key]}）`}
                  </Text>
                ))}
              </Picker>
            </Section>
            {remaining.length ? (
              <Button
                label={`继续导入未处理的 ${remaining.length} 本`}
                systemImage="play"
                modifiers={actionStyle}
                onPress={() => start(remaining)}
              />
            ) : null}
            {problems.length ? (
              <Section
                header={
                  <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>
                    {`${filter === 'all' ? '未找到或失败' : labels[filter]} · ${problems.length} 本`}
                  </Text>
                }
              >
                <Button
                  label={`重试 ${problems.length} 本`}
                  systemImage="arrow.clockwise"
                  modifiers={actionStyle}
                  onPress={() => start(problems)}
                />
                <Button
                  label={exporting ? '正在导出书单' : `导出这 ${problems.length} 本的书单`}
                  systemImage="square.and.arrow.up"
                  modifiers={actionStyle}
                  onPress={() => void handleExportBookList(problems.map((row) => row.book))}
                />
              </Section>
            ) : null}
            <Section
              header={
                <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>
                  {`书籍明细 · ${visible.length} 本`}
                </Text>
              }
              footer={
                counts.added ? (
                  <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>
                    可在书籍详情页更新新增书籍的章节目录。
                  </Text>
                ) : undefined
              }
            >
              <List.ForEach data={visible} keyExtractor={rowKey}>
                {renderDetail}
              </List.ForEach>
            </Section>
          </List>
          <Toolbar.Content>
            <ToolbarItem placement="cancellationAction">
              <Button
                label="关闭"
                role="cancel"
                modifiers={[disabled(exporting)]}
                onPress={() => setReportOpen(false)}
              />
            </ToolbarItem>
          </Toolbar.Content>
        </Toolbar>
      </NavigationStack>
    </BottomSheet>
  );
}
