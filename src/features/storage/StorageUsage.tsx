import {
  Button,
  DisclosureGroup,
  HStack,
  Image,
  ProgressView,
  RNHostView,
  Section,
  Spacer,
  Text,
  VStack,
} from '@expo/ui/swift-ui';
import {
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
  listRowBackground,
  listRowSeparatorTint,
  monospacedDigit,
  padding,
  shapes,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { useState, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { useAppStore } from '@/stores/appStore';
import { useAppTheme } from '@/theme';
import { formatFileSize } from '@/utils/format';

import { STORAGE_NOTE, type useStorageScreen } from './useStorageScreen';

type ScreenState = ReturnType<typeof useStorageScreen>;

interface UsageItemProps {
  title: string;
  detail?: string;
  value: string;
  onPress?: () => void;
  inactive?: boolean;
  color?: string;
}

/** 分类、只读明细和操作行共用同一列数值。窄屏或大字时把数值放到标题下方。 */
export function UsageItem({ title, detail, value, onPress, inactive, color }: UsageItemProps) {
  const { colors, layout, spacing } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 330 * fontScale;
  const row = [listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)];
  const trailing = (
    <Text
      modifiers={[
        font({ textStyle: 'subheadline', weight: onPress ? 'semibold' : 'regular' }),
        foregroundStyle(onPress && !inactive ? colors.accent : colors.secondaryLabel),
        monospacedDigit(),
        fixedSize({ horizontal: !stacked, vertical: true }),
      ]}
    >
      {value}
    </Text>
  );
  const content = (
    <HStack
      spacing={spacing.sm}
      modifiers={[
        frame({ minHeight: layout.minTouchTarget }),
        ...(onPress ? [contentShape(shapes.rectangle())] : row),
      ]}
    >
      {color ? <Image systemName="circle.fill" color={color} size={10} /> : null}
      <VStack alignment="leading" spacing={spacing.xxs}>
        <Text modifiers={[foregroundStyle(colors.label)]}>{title}</Text>
        {detail ? (
          <Text
            modifiers={[
              font({ textStyle: 'footnote' }),
              foregroundStyle(colors.secondaryLabel),
              fixedSize({ horizontal: false, vertical: true }),
            ]}
          >
            {detail}
          </Text>
        ) : null}
        {stacked ? trailing : null}
      </VStack>
      <Spacer minLength={0} />
      {stacked ? null : trailing}
    </HStack>
  );

  if (!onPress) return content;
  return (
    <Button
      onPress={onPress}
      modifiers={[
        ...row,
        buttonStyle('plain'),
        disabled(!!inactive),
        accessibilityLabel(`${title}，${value}`),
        ...(detail ? [accessibilityValue(detail)] : []),
      ]}
    >
      {content}
    </Button>
  );
}

interface Category {
  title: string;
  detail: string;
  bytes: number;
  color: string;
  content: ReactNode;
}

function UsageCategory({ category }: { category: Category }) {
  const { colors } = useAppTheme();
  const [expanded, setExpanded] = useState(false);
  return (
    <DisclosureGroup
      isExpanded={expanded}
      onIsExpandedChange={setExpanded}
      modifiers={[listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)]}
    >
      <DisclosureGroup.Label>
        <UsageItem
          title={category.title}
          detail={category.detail}
          color={category.color}
          value={formatFileSize(category.bytes)}
        />
      </DisclosureGroup.Label>
      {category.content}
    </DisclosureGroup>
  );
}

function UsageSummary({ state, categories }: { state: ScreenState; categories: Category[] }) {
  const { colors, layout, radius, spacing } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const { overview, busy, handleClearAll } = state;
  if (!overview) return null;
  const stacked = width < 375 * fontScale;
  const clearAll = (
    <Button onPress={handleClearAll} modifiers={[buttonStyle('plain'), disabled(!!busy)]}>
      <Text
        modifiers={[
          font({ textStyle: 'subheadline', weight: 'semibold' }),
          foregroundStyle(colors.accent),
          padding({ horizontal: spacing.md, vertical: spacing.sm }),
          background(colors.accentSoft, shapes.capsule()),
          frame({ minHeight: layout.minTouchTarget }),
          contentShape(shapes.rectangle()),
        ]}
      >
        {busy === 'all' ? '正在清理' : '一键清理'}
      </Text>
    </Button>
  );

  return (
    <VStack
      alignment="leading"
      spacing={spacing.sm}
      modifiers={[
        listRowBackground(colors.fill),
        listRowSeparatorTint(colors.separator),
        padding({ vertical: spacing.sm }),
      ]}
    >
      <HStack spacing={spacing.sm}>
        <VStack alignment="leading" spacing={spacing.xxs}>
          <Text
            modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(colors.secondaryLabel)]}
          >
            应用已用空间
          </Text>
          <Text
            modifiers={[
              font({ textStyle: 'largeTitle', weight: 'semibold' }),
              foregroundStyle(colors.label),
              monospacedDigit(),
            ]}
          >
            {formatFileSize(overview.totalBytes)}
          </Text>
        </VStack>
        <Spacer minLength={0} />
        {stacked ? null : clearAll}
      </HStack>
      <RNHostView matchContents={{ vertical: true }}>
        <View
          collapsable={false}
          pointerEvents="none"
          accessibilityElementsHidden
          style={{
            flexDirection: 'row',
            height: spacing.lg,
            gap: layout.hairline,
            borderRadius: radius.xs,
            overflow: 'hidden',
            backgroundColor: colors.separator,
          }}
        >
          {categories.map(({ title, bytes, color }) =>
            bytes > 0 ? <View key={title} style={{ flex: bytes, backgroundColor: color }} /> : null,
          )}
        </View>
      </RNHostView>
      {stacked ? clearAll : null}
    </VStack>
  );
}

export function StorageUsage({ state }: { state: ScreenState }) {
  const { colors, profileInks } = useAppTheme();
  const { overview, loadError, busy, tts, sourceFiles, backups } = state;
  const status = useAppStore((store) => store.bootstrapStatus);
  const database = useAppStore((store) => store.databaseInfo);
  const databaseSummary =
    status === 'ready'
      ? database
        ? `已就绪 · ${database.tableCount} 张表`
        : '当前平台未启用'
      : status === 'error'
        ? '初始化失败'
        : '初始化中';

  const web = (
    <UsageItem
      title="网页缓存"
      detail={overview ? formatFileSize(overview.webCacheBytes) : undefined}
      value={busy === 'web' ? '清理中' : '清理'}
      onPress={state.handleClearWebCache}
      inactive={!!busy}
    />
  );
  const vacuum = (
    <UsageItem
      title="数据库整理"
      detail="回收删除数据后留下的空闲空间"
      value={busy === 'vacuum' ? '整理中' : '整理'}
      onPress={state.handleVacuum}
      inactive={!!busy}
    />
  );

  const note = [foregroundStyle(colors.secondaryLabel)];
  const retry = loadError ? (
    <UsageItem
      title={overview ? '刷新失败，显示上次统计' : '统计存储占用失败'}
      detail={loadError}
      value="重试"
      onPress={() => void state.refresh()}
      inactive={!!busy}
    />
  ) : null;
  if (!overview) {
    return (
      <Section>
        {retry ?? (
          <ProgressView modifiers={[listRowBackground(colors.fill), tint(colors.accent)]}>
            <Text modifiers={note}>正在统计存储占用</Text>
          </ProgressView>
        )}
        {loadError ? web : null}
        {loadError ? vacuum : null}
      </Section>
    );
  }

  // 分段和明细使用相同的分类、顺序与体积。在线和导入正文都已包含在数据库文件中。
  const resources = overview.files.filter(
    ({ key }) => key === 'bookFiles' || key === 'covers' || key === 'fonts',
  );
  const categories: Category[] = [
    {
      title: '数据库',
      detail: '书籍正文、目录和阅读记录',
      bytes: overview.database.bytes,
      color: colors.accent,
      content: (
        <>
          <UsageItem title="本地数据库" value={databaseSummary} />
          <UsageItem
            title="导入书正文"
            detail={`${overview.chapterCache.localBooks} 本 · ${overview.chapterCache.localChapters} 章`}
            value={formatFileSize(overview.chapterCache.localBytes)}
          />
          <UsageItem
            title="数据表行数"
            detail={`${overview.database.tables.length} 项`}
            value="查看"
            onPress={() => state.setTablesOpen(true)}
            inactive={!!busy}
          />
          {vacuum}
        </>
      ),
    },
    {
      title: '书籍资源',
      detail: '导入书籍、封面和阅读字体',
      bytes: resources.reduce((total, file) => total + file.bytes, 0),
      color: profileInks.folder,
      content: resources.map(({ key, label, bytes, count }) => (
        <UsageItem
          key={key}
          title={label}
          detail={`${count} 个文件`}
          value={formatFileSize(bytes)}
        />
      )),
    },
    {
      title: '文件缓存',
      detail: '朗读音频、书源文件和网页',
      bytes: (tts?.bytes ?? 0) + (sourceFiles?.bytes ?? 0) + overview.webCacheBytes,
      color: profileInks.highlight,
      content: (
        <>
          {tts ? (
            <UsageItem
              title="TTS 朗读音频"
              detail={`${tts.count} 个文件 · ${formatFileSize(tts.bytes)}`}
              value={busy === 'tts' ? '清理中' : '清理'}
              onPress={state.handleClearTtsCache}
              inactive={!!busy}
            />
          ) : null}
          {sourceFiles ? (
            <UsageItem
              title="书源文件缓存"
              detail={`${sourceFiles.count} 个文件（含索引）· ${formatFileSize(sourceFiles.bytes)}`}
              value={busy === 'sourceFiles' ? '清理中' : '清理'}
              onPress={state.handleClearSourceFileCache}
              inactive={!!busy}
            />
          ) : null}
          {web}
        </>
      ),
    },
    {
      title: '本地备份',
      detail: `${backups?.count ?? 0} 份 · 清理时保留最新一份`,
      bytes: backups?.bytes ?? 0,
      color: colors.secondaryLabel,
      content: (
        <UsageItem
          title="旧备份"
          detail="不影响 WebDAV 备份"
          value={busy === 'backups' ? '清理中' : '清理'}
          onPress={state.handleClearOldBackups}
          inactive={!!busy || (backups?.count ?? 0) <= 1}
        />
      ),
    },
  ];
  return (
    <Section footer={<Text modifiers={note}>{STORAGE_NOTE}</Text>}>
      <UsageSummary state={state} categories={categories} />
      {retry}
      {categories.map((category) => (
        <UsageCategory key={category.title} category={category} />
      ))}
    </Section>
  );
}
