import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import {
  READER_MODE_LABELS,
  READER_MODE_ORDER,
  useReaderSettingsStore,
  type ReaderMode,
} from '@/stores/readerSettingsStore';

import { SettingsGroup, type ReaderPanelColors } from './ReaderSettingsControls';

const CATEGORIES = [
  { name: 'typography', label: '排版', symbol: 'textformat', hint: '间距、段落、章节标题和图片' },
  {
    name: 'appearance',
    label: '主题与显示',
    symbol: 'circle.lefthalf.filled',
    hint: '主题、背景图、页眉页脚和护眼',
  },
  {
    name: 'pageTurn',
    label: '翻页与手势',
    symbol: 'hand.tap.fill',
    hint: '翻页反馈、点击区域和手势动作',
  },
  {
    name: 'toolbar',
    label: '工具栏',
    symbol: 'menubar.dock.rectangle',
    hint: '顶栏、更多菜单和底栏按钮',
  },
] as const;

export type MorePage = { name: (typeof CATEGORIES)[number]['name'] };

type EntryDescription = {
  symbol: Extract<ComponentProps<typeof SymbolView>['name'], string>;
  hint: string;
};

const PAGE_MODES = {
  simulation: { symbol: 'book', hint: '模拟纸张卷起的翻页效果' },
  cover: { symbol: 'square.on.square', hint: '滑开当前页，露出下一页' },
  slide: { symbol: 'arrow.left.and.right', hint: '前后两页一起左右平移' },
  scroll: { symbol: 'arrow.up.and.down', hint: '上下滑动，连续阅读正文' },
} satisfies Record<ReaderMode, EntryDescription>;

interface SettingsEntryProps extends EntryDescription {
  colors: ReaderPanelColors;
  label: string;
  selected?: boolean;
  onPress: () => void;
}

function SettingsEntry({ colors, symbol, label, hint, selected, onPress }: SettingsEntryProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}，${hint}`}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.entry, pressed && { backgroundColor: colors.control }]}
    >
      <SymbolView
        name={symbol}
        size={28}
        scale="large"
        resizeMode="center"
        tintColor={colors.accent}
      />
      <View style={styles.labels}>
        <AppText
          variant="callout"
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          style={[styles.label, { color: colors.text }]}
        >
          {label}
        </AppText>
        <AppText
          variant="footnote"
          numberOfLines={2}
          maxFontSizeMultiplier={1.3}
          style={{ color: colors.secondary }}
        >
          {hint}
        </AppText>
      </View>
      {selected === undefined ? (
        <SymbolView name="chevron.right" size={12} weight="semibold" tintColor={colors.secondary} />
      ) : (
        <View style={styles.checkSlot}>
          {selected ? (
            <SymbolView name="checkmark" size={16} weight="semibold" tintColor={colors.accent} />
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

interface MoreSettingsProps {
  colors: ReaderPanelColors;
  onOpen: (page: MorePage) => void;
}

export function ReaderMoreSettings({ colors, onOpen }: MoreSettingsProps) {
  return (
    <SettingsGroup colors={colors} separatorInset={52}>
      {CATEGORIES.map(({ name, ...entry }) => (
        <SettingsEntry key={name} colors={colors} {...entry} onPress={() => onOpen({ name })} />
      ))}
    </SettingsGroup>
  );
}

export function ReaderPageModeSettings({ colors }: { colors: ReaderPanelColors }) {
  const mode = useReaderSettingsStore((state) => state.mode);
  const setMode = useReaderSettingsStore((state) => state.setMode);

  return (
    <SettingsGroup colors={colors} separatorInset={52}>
      {READER_MODE_ORDER.map((value) => (
        <SettingsEntry
          key={value}
          colors={colors}
          {...PAGE_MODES[value]}
          label={READER_MODE_LABELS[value]}
          selected={mode === value}
          onPress={() => {
            if (mode !== value) setMode(value);
          }}
        />
      ))}
    </SettingsGroup>
  );
}

const styles = StyleSheet.create({
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 66,
  },
  labels: { flex: 1, gap: 2 },
  label: { fontWeight: '600' },
  checkSlot: { width: 18, alignItems: 'center' },
});
