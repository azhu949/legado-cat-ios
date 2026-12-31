import { Stack } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, useColorScheme, useWindowDimensions } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Screen } from '@/components/ui/Screen';
import { Spinner } from '@/components/ui/Spinner';
import { RateSlider } from '@/features/reader/components/RateSlider';
import { useAppStore } from '@/stores/appStore';
import {
  FONT_SIZE_RANGE,
  READER_MODE_LABELS,
  READER_MODE_ORDER,
  READER_THEME_LABELS,
  READER_THEME_ORDER,
  useReaderSettingsStore,
} from '@/stores/readerSettingsStore';
import {
  layout,
  radius,
  resolveEffectiveReaderTheme,
  resolveReaderPalette,
  spacing,
  typography,
  useAppTheme,
  type ColorSchemeName,
  type ReaderPalette,
} from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';
import { READER_BACK_GESTURE_WIDTH } from '@/theme/readerGestureThresholds';

const MODE_SYMBOLS = {
  simulation: 'book',
  cover: 'square.on.square',
  slide: 'arrow.left.and.right',
  scroll: 'arrow.up.and.down',
} as const;

const PRESETS = READER_THEME_ORDER.filter((key) => key !== 'custom').map((key) => ({
  key,
  label: READER_THEME_LABELS[key],
  paper: resolveReaderPalette(key),
}));

export default function ReaderSettingsScreen() {
  const { scheme } = useAppTheme();
  return (
    <MainPageTheme accentOnFill>
      <ReaderSettingsContent appScheme={scheme} />
    </MainPageTheme>
  );
}

function ReaderSettingsContent({ appScheme }: { appScheme: ColorSchemeName }) {
  const theme = useAppTheme();
  const ready = useAppStore((state) => state.bootstrapStatus === 'ready');

  return (
    <>
      <Stack.Screen
        options={{
          ...mainPageStackOptions(theme),
          // 拖动字号滑块时，只有从屏幕左缘起手才能触发返回。
          gestureResponseDistance: { start: 0, end: READER_BACK_GESTURE_WIDTH },
        }}
      />
      {ready ? (
        <Screen scroll topInset={false} contentStyle={styles.content}>
          <ReadingOptions appScheme={appScheme} />
        </Screen>
      ) : (
        <Screen topInset={false} contentStyle={styles.loading}>
          <Spinner />
          <AppText color="secondaryLabel">正在读取阅读设置</AppText>
        </Screen>
      )}
    </>
  );
}

function FontSizeSection({ paper }: { paper: ReaderPalette }) {
  const { colors } = useAppTheme();
  const fontSize = useReaderSettingsStore((state) => state.fontSize);
  const lineHeight = useReaderSettingsStore((state) => state.lineHeight);
  const setFontSize = useReaderSettingsStore((state) => state.setFontSize);
  const decrease = useReaderSettingsStore((state) => state.decreaseFontSize);
  const increase = useReaderSettingsStore((state) => state.increaseFontSize);
  const [draft, setDraft] = useState<number | null>(null);
  const size = draft ?? fontSize;

  function stepButton(symbol: 'minus' | 'plus') {
    const minus = symbol === 'minus';
    const disabled = minus ? size <= FONT_SIZE_RANGE.min : size >= FONT_SIZE_RANGE.max;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={minus ? '减小正文字号' : '增大正文字号'}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={minus ? decrease : increase}
        style={({ pressed }) => [
          styles.step,
          { backgroundColor: pressed ? colors.accentSoft : colors.fill },
          disabled && styles.disabled,
        ]}
      >
        <SymbolView name={symbol} size={18} weight="semibold" tintColor={colors.accent} />
      </Pressable>
    );
  }

  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <AppText variant="headline" accessibilityRole="header">
          正文字号
        </AppText>
        <AppText variant="headline" color="accent" style={styles.number}>
          {size} pt
        </AppText>
      </View>
      <View
        style={[
          styles.preview,
          {
            backgroundColor: paper.background,
            borderColor: colors.separator,
            // 为最大字号的两行样文留足空间，拖动时滑块位置保持不变。
            minHeight: 2 * Math.ceil(FONT_SIZE_RANGE.max * lineHeight) + spacing.lg,
          },
        ]}
      >
        <AppText
          allowFontScaling={false}
          style={{
            color: paper.text,
            fontSize: size,
            lineHeight: Math.ceil(size * lineHeight),
            letterSpacing: 0,
            textAlign: 'center',
          }}
        >
          {'细雨落在窗前，\n风翻过一页书。'}
        </AppText>
      </View>
      <View style={styles.slider}>
        {stepButton('minus')}
        <RateSlider
          {...FONT_SIZE_RANGE}
          step={1}
          value={size}
          accessibilityLabel="正文字号"
          accent={colors.accent}
          trackColor={colors.separator}
          thumbSize={24}
          minHeight={layout.minTouchTarget}
          onPreview={setDraft}
          onCommit={(next) => {
            setDraft(null);
            setFontSize(next);
          }}
        />
        {stepButton('plus')}
      </View>
    </View>
  );
}

interface ChoiceCellProps {
  columns: number;
  label: string;
  checked: boolean;
  onPress: () => void;
  children: ReactNode;
}

function ChoiceCell({ columns, label, checked, onPress, children }: ChoiceCellProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.cell,
        { width: `${100 / columns}%` },
        pressed && styles.pressed,
      ]}
    >
      {children}
    </Pressable>
  );
}

function PageModeSection({ columns }: { columns: number }) {
  const { colors } = useAppTheme();
  const mode = useReaderSettingsStore((state) => state.mode);
  const setMode = useReaderSettingsStore((state) => state.setMode);

  return (
    <View style={styles.section}>
      <AppText variant="headline" accessibilityRole="header">
        翻页模式
      </AppText>
      <View style={styles.grid}>
        {READER_MODE_ORDER.map((key) => {
          const checked = mode === key;
          const label = READER_MODE_LABELS[key];
          const backgroundColor = checked ? colors.accent : colors.fill;
          return (
            <ChoiceCell
              key={key}
              columns={columns}
              label={label}
              checked={checked}
              onPress={() => setMode(key)}
            >
              <View style={[styles.mode, { backgroundColor }]}>
                <SymbolView
                  name={checked ? 'checkmark' : MODE_SYMBOLS[key]}
                  size={19}
                  weight="medium"
                  tintColor={checked ? colors.onAccent : colors.secondaryLabel}
                />
                <AppText variant="footnote" color={checked ? 'onAccent' : 'label'}>
                  {label}
                </AppText>
              </View>
            </ChoiceCell>
          );
        })}
      </View>
    </View>
  );
}

function ReadingOptions({ appScheme }: { appScheme: ColorSchemeName }) {
  const { colors } = useAppTheme();
  const system = useColorScheme();
  const { width, fontScale } = useWindowDimensions();
  const selected = useReaderSettingsStore((state) => state.theme);
  const setTheme = useReaderSettingsStore((state) => state.setTheme);
  const customThemes = useReaderSettingsStore((state) => state.customThemes);
  const activeId = useReaderSettingsStore((state) => state.activeCustomThemeId);
  const setCustom = useReaderSettingsStore((state) => state.setActiveCustomTheme);
  const follow = useReaderSettingsStore((state) => state.followSystemAppearance);
  const override = useReaderSettingsStore((state) => state.themeOverride);
  const effective = resolveEffectiveReaderTheme(selected, appScheme, follow, system, override);

  // 直接列出每一套已保存的自定义配色，样文始终预览用户选择的纸面。
  const activeCustom = customThemes.find((item) => item.id === activeId) ?? customThemes[0];
  const choices = [
    ...PRESETS.map((preset) => ({
      ...preset,
      checked: selected === preset.key,
      onPress: () => setTheme(preset.key),
    })),
    ...customThemes.map((item) => ({
      key: `custom-${item.id}`,
      label: item.name,
      paper: resolveReaderPalette('custom', item),
      checked: selected === 'custom' && item === activeCustom,
      onPress: () => setCustom(item.id),
    })),
  ];
  const current = choices.find((item) => item.checked) ?? choices[0];

  // 按四字标签和系统字号计算列数，窄屏或大字时整行换列。
  const available = Math.min(width, layout.maxContentWidth) - 2 * layout.screenPadding;
  const labelWidth = 4 * typography.footnote.fontSize * fontScale;
  const cellWidth = Math.max(layout.minTouchTarget, labelWidth + spacing.xs) + spacing.sm;
  const columns = Math.max(1, Math.floor((available + spacing.sm) / cellWidth));
  const modeColumns = columns >= 4 ? 4 : columns >= 2 ? 2 : 1;
  const themeColumns = Math.min(5, columns);

  let note = '修改会自动保存，下次阅读时继续生效。';
  if (effective !== selected) {
    const source = appScheme === 'dark' ? '应用' : '系统';
    note = override
      ? `本次阅读临时使用「${READER_THEME_LABELS[effective]}」，样文显示所选主题。`
      : `${source}处于深色外观，阅读时自动使用「夜间」。样文显示所选主题。`;
  }

  return (
    <>
      <FontSizeSection paper={current.paper} />
      <PageModeSection columns={modeColumns} />

      <View style={styles.section}>
        <View style={styles.heading}>
          <AppText variant="headline" accessibilityRole="header">
            阅读主题
          </AppText>
          <AppText
            variant="subheadline"
            color="accent"
            numberOfLines={1}
            ellipsizeMode="middle"
            style={styles.themeName}
          >
            {current.label}
          </AppText>
        </View>
        <View style={styles.grid}>
          {choices.map(({ key, label, paper, checked, onPress }) => (
            <ChoiceCell
              key={key}
              columns={themeColumns}
              label={`${label}主题`}
              checked={checked}
              onPress={onPress}
            >
              <View
                style={[
                  styles.swatch,
                  {
                    backgroundColor: paper.background,
                    borderColor: checked ? colors.accent : colors.separator,
                  },
                  checked && styles.selected,
                ]}
              >
                {checked ? (
                  <SymbolView name="checkmark" weight="bold" size={18} tintColor={paper.text} />
                ) : (
                  <AppText
                    variant="headline"
                    allowFontScaling={false}
                    style={{ color: paper.text }}
                  >
                    Aa
                  </AppText>
                )}
              </View>
              <AppText
                variant="footnote"
                color={checked ? 'accent' : 'label'}
                numberOfLines={1}
                ellipsizeMode="middle"
              >
                {label}
              </AppText>
            </ChoiceCell>
          ))}
        </View>
        <AppText variant="footnote" color="secondaryLabel">
          {note}
        </AppText>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: spacing.lg, gap: layout.sectionGap },
  loading: { alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  section: { gap: spacing.md },
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  themeName: { flex: 1, textAlign: 'right' },
  number: { fontVariant: ['tabular-nums'] },
  preview: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
  },
  slider: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  step: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: spacing.md,
    marginHorizontal: -spacing.xs,
  },
  cell: { paddingHorizontal: spacing.xs, gap: spacing.xs, alignItems: 'center' },
  mode: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
  },
  swatch: {
    alignSelf: 'stretch',
    height: layout.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  selected: { borderWidth: 2 },
  pressed: { opacity: 0.65 },
  disabled: { opacity: 0.35 },
});
