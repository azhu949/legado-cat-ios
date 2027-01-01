/**
 * 阅读设置面板的 iOS 风格控件：分组列表、普通行、开关行、步进器、滑块行、分段控件与圆形按钮。
 *
 * 面板跟随阅读主题配色：颜色都由 ReaderPalette 派生（useReaderPanelColors），
 * 朗读面板与纸面外观控件使用阅读主题强调色，其余面板沿用 App 强调色。
 */

import { SymbolView } from 'expo-symbols';
import {
  Children,
  Fragment,
  isValidElement,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { Pressable, StyleSheet, Switch, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { RateSlider } from '@/features/reader/components/RateSlider';
import { useAppTheme } from '@/theme';
import {
  isDarkReaderBackground,
  resolveTtsPanelColors,
  withReaderColorAlpha,
  type ReaderPalette,
} from '@/theme/readerTheme';

type SymbolName = Extract<ComponentProps<typeof SymbolView>['name'], string>;

/** 面板滑块圆钮直径，接近系统滑块 */
const PANEL_THUMB_SIZE = 24;

/** 面板控件统一使用的颜色 */
export interface ReaderPanelColors {
  /** 阅读背景是否为深色，玻璃材质与选中块的取色都按它区分 */
  dark: boolean;
  text: string;
  secondary: string;
  separator: string;
  /** 分组列表底板 */
  group: string;
  /** 当前章节与音色的底板 */
  highlight: string;
  /** 控件底色：分段控件轨道、步进器、圆形按钮，也用作按下高亮 */
  control: string;
  /** 分段控件的选中块：浅色主题用纸面色，深色主题用提亮的正文色 */
  raised: string;
  /** 滑块圆钮，必须不透明，避免透出轨道 */
  thumb: string;
  shadow: string;
  accent: string;
  danger: string;
  success: string;
}

/** 由阅读配色派生面板颜色 */
export function useReaderPanelColors(
  palette: ReaderPalette,
  mode: 'default' | 'tts' = 'default',
): ReaderPanelColors {
  const { accent, danger, success } = useAppTheme().colors;

  return useMemo(() => {
    const dark = isDarkReaderBackground(palette.background);
    const colors =
      mode === 'tts'
        ? resolveTtsPanelColors(palette)
        : {
            dark,
            text: palette.text,
            secondary: palette.mutedText,
            accent,
            highlight: withReaderColorAlpha(accent, dark ? 0.16 : 0.1),
            group: withReaderColorAlpha(palette.text, dark ? 0.08 : 0.05),
            control: withReaderColorAlpha(palette.text, dark ? 0.14 : 0.08),
            raised: dark ? withReaderColorAlpha(palette.text, 0.3) : palette.background,
          };
    return {
      ...colors,
      separator: palette.separator,
      thumb: colors.dark ? colors.text : palette.background,
      shadow: palette.shadow,
      danger,
      success,
    };
  }, [accent, danger, mode, palette, success]);
}

interface SettingsGroupProps {
  colors: ReaderPanelColors;
  header?: string;
  footer?: string;
  /** 为 false 时不画底板与分隔线，由子元素自行排版，如点击区域九宫格 */
  inset?: boolean;
  /** 分隔线左缩进，默认与行内边距一致；行首带图标时传入，让分隔线从文字处开始 */
  separatorInset?: number;
  children: ReactNode;
}

/** iOS 分组列表的一组：可选组头、圆角底板（行间自动插入分隔线）与组尾说明 */
export function SettingsGroup({
  colors,
  header,
  footer,
  inset = true,
  separatorInset = 16,
  children,
}: SettingsGroupProps) {
  const items = Children.toArray(children).filter(isValidElement);

  return (
    <View>
      {header ? (
        <AppText variant="footnote" style={[styles.groupHeader, { color: colors.secondary }]}>
          {header}
        </AppText>
      ) : null}

      {inset ? (
        <View style={[styles.groupBody, { backgroundColor: colors.group }]}>
          {items.map((item, index) => (
            <Fragment key={item.key ?? index}>
              {index > 0 ? (
                <View
                  style={[
                    styles.separator,
                    { backgroundColor: colors.separator, marginLeft: separatorInset },
                  ]}
                />
              ) : null}
              {item}
            </Fragment>
          ))}
        </View>
      ) : (
        children
      )}

      {footer ? (
        <AppText variant="footnote" style={[styles.groupFooter, { color: colors.secondary }]}>
          {footer}
        </AppText>
      ) : null}
    </View>
  );
}

type RowTone = 'default' | 'accent' | 'danger';

interface SettingsRowProps {
  colors: ReaderPanelColors;
  label: string;
  /** 行尾的取值文字 */
  value?: string;
  /** 行首内容，如主题色点、移除按钮 */
  leading?: ReactNode;
  /** 行尾内容，如加载指示器、操作按钮 */
  accessory?: ReactNode;
  /** 显示右箭头，表示进入下一级页面 */
  chevron?: boolean;
  /** 单选列表的勾选状态；传入后行首预留勾选位，同一列表的文字保持对齐 */
  checked?: boolean;
  /** 文字色调：默认正文色，操作行用强调色或危险色 */
  tone?: RowTone;
  disabled?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

/** 分组列表的一行；传入 onPress 时整行可点，按下有高亮 */
export function SettingsRow({
  colors,
  label,
  value,
  leading,
  accessory,
  chevron = false,
  checked,
  tone = 'default',
  disabled = false,
  onPress,
  onLongPress,
  accessibilityLabel,
  accessibilityHint,
}: SettingsRowProps) {
  const labelColor =
    tone === 'accent' ? colors.accent : tone === 'danger' ? colors.danger : colors.text;

  const content = (
    <>
      {checked === undefined ? null : (
        <View style={styles.checkSlot}>
          {checked ? (
            <SymbolView name="checkmark" size={15} weight="semibold" tintColor={colors.accent} />
          ) : null}
        </View>
      )}

      {leading}

      <AppText
        variant="callout"
        numberOfLines={1}
        style={[value ? styles.rowLabelWithValue : styles.rowLabel, { color: labelColor }]}
      >
        {label}
      </AppText>

      {value ? (
        <AppText
          variant="callout"
          numberOfLines={1}
          style={[styles.rowValue, { color: colors.secondary }]}
        >
          {value}
        </AppText>
      ) : null}

      {accessory}

      {chevron ? (
        <SymbolView name="chevron.right" size={13} weight="semibold" tintColor={colors.secondary} />
      ) : null}
    </>
  );

  if (!onPress) {
    return <View style={[styles.row, disabled && styles.disabled]}>{content}</View>;
  }

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityLabel={accessibilityLabel ?? (value ? `${label}，${value}` : label)}
      accessibilityState={checked === undefined ? { disabled } : { disabled, selected: checked }}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.control },
        disabled && styles.disabled,
      ]}
    >
      {content}
    </Pressable>
  );
}

interface SettingsSwitchRowProps {
  colors: ReaderPanelColors;
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}

/** 带系统开关的一行 */
export function SettingsSwitchRow({ colors, label, value, onValueChange }: SettingsSwitchRowProps) {
  return (
    <View style={[styles.row, styles.switchRow]}>
      <AppText
        variant="callout"
        numberOfLines={1}
        style={[styles.rowLabel, { color: colors.text }]}
      >
        {label}
      </AppText>

      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.control, true: colors.accent }}
        ios_backgroundColor={colors.control}
        accessibilityLabel={label}
      />
    </View>
  );
}

interface SettingsStepperRowProps {
  colors: ReaderPanelColors;
  label: string;
  /** 当前取值的展示文字 */
  value: string;
  canDecrease: boolean;
  canIncrease: boolean;
  onDecrease: () => void;
  onIncrease: () => void;
}

/** 同一行显示设置项、当前值和步进按钮。 */
export function SettingsStepperRow({
  colors,
  label,
  value,
  canDecrease,
  canIncrease,
  onDecrease,
  onIncrease,
}: SettingsStepperRowProps) {
  return (
    <View style={styles.stepperRow}>
      <View style={styles.stepperInfo} accessible accessibilityLabel={`${label}，${value}`}>
        <AppText
          variant="callout"
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.3}
          style={[styles.rowLabel, { color: colors.text }]}
        >
          {label}
        </AppText>

        <AppText
          variant="callout"
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.3}
          style={[styles.numericValue, { color: colors.accent, fontWeight: '600' }]}
        >
          {value}
        </AppText>
      </View>

      <View style={[styles.stepper, { backgroundColor: colors.control }]}>
        <Pressable
          onPress={onDecrease}
          disabled={!canDecrease}
          accessibilityRole="button"
          accessibilityLabel={`减小${label}`}
          accessibilityValue={{ text: value }}
          accessibilityState={{ disabled: !canDecrease }}
          style={({ pressed }) => [
            styles.stepperButton,
            pressed && { backgroundColor: colors.control },
            !canDecrease && styles.disabled,
          ]}
        >
          <SymbolView name="minus" size={14} weight="semibold" tintColor={colors.text} />
        </Pressable>

        <View style={[styles.stepperDivider, { backgroundColor: colors.separator }]} />

        <Pressable
          onPress={onIncrease}
          disabled={!canIncrease}
          accessibilityRole="button"
          accessibilityLabel={`增大${label}`}
          accessibilityValue={{ text: value }}
          accessibilityState={{ disabled: !canIncrease }}
          style={({ pressed }) => [
            styles.stepperButton,
            pressed && { backgroundColor: colors.control },
            !canIncrease && styles.disabled,
          ]}
        >
          <SymbolView name="plus" size={14} weight="semibold" tintColor={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

/** 拖动时只预览，松手时提交。若底栏在拖动中收起，卸载时保存最后一次预览。 */
export function useSliderDraft(value: number, save: (next: number) => void) {
  const [draft, setDraft] = useState<number | null>(null);
  const pending = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pending.current !== null) {
        save(pending.current);
      }
    };
  }, [save]);

  const preview = (next: number) => {
    pending.current = next;
    setDraft(next);
  };

  const commit = (next: number) => {
    pending.current = null;
    setDraft(null);
    save(next);
  };

  return [draft ?? value, preview, commit] as const;
}

interface ReaderPanelSliderProps {
  colors: ReaderPanelColors;
  value: number;
  min: number;
  max: number;
  step: number;
  minHeight?: number;
  accessibilityLabel: string;
  onPreview: (value: number) => void;
  onCommit: (value: number) => void;
}

/** 面板里的滑块：系统滑块样式的大圆钮，已填充部分用强调色；需要放在横向排列的容器里 */
export function ReaderPanelSlider({ colors, ...slider }: ReaderPanelSliderProps) {
  return (
    <RateSlider
      {...slider}
      accent={colors.accent}
      trackColor={colors.separator}
      thumbSize={PANEL_THUMB_SIZE}
      thumbColor={colors.thumb}
      thumbShadowColor={colors.shadow}
    />
  );
}

interface SettingsSliderRowProps {
  colors: ReaderPanelColors;
  label: string;
  accessibilityLabel?: string;
  /** 当前取值的展示文字 */
  valueText: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** 拖动中的预览值；拖动时只更新展示，避免正文反复重排 */
  onPreview: (value: number) => void;
  /** 松手后的最终值 */
  onCommit: (value: number) => void;
}

/** 带滑块的一行：上方标签与取值，下方整宽滑块 */
export function SettingsSliderRow({
  colors,
  label,
  accessibilityLabel = label,
  valueText,
  ...slider
}: SettingsSliderRowProps) {
  return (
    <View style={styles.sliderRow}>
      <View style={styles.sliderHeader}>
        <AppText
          variant="callout"
          numberOfLines={1}
          style={[styles.rowLabel, { color: colors.text }]}
        >
          {label}
        </AppText>

        <AppText variant="callout" style={[styles.numericValue, { color: colors.secondary }]}>
          {valueText}
        </AppText>
      </View>

      <View style={styles.sliderControl}>
        <ReaderPanelSlider colors={colors} accessibilityLabel={accessibilityLabel} {...slider} />
      </View>
    </View>
  );
}

export interface ReaderSegmentOption<T extends string | number> {
  value: T;
  label: string;
}

interface ReaderSegmentedControlProps<T extends string | number> {
  colors: ReaderPanelColors;
  options: readonly ReaderSegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  roomy?: boolean;
  /** 读屏时作为每个选项的前缀 */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/** iOS 原生分段控件，配色跟随阅读主题 */
export function ReaderSegmentedControl<T extends string | number>({
  colors,
  options,
  value,
  onChange,
  disabled = false,
  roomy = false,
  accessibilityLabel,
  style,
}: ReaderSegmentedControlProps<T>) {
  const nativeStyle = style ? [style, { width: 'auto' as const }] : undefined;

  return (
    <SegmentedControl
      label={accessibilityLabel}
      colorScheme={colors.dark ? 'dark' : 'light'}
      accentColor={colors.accent}
      selectedBackgroundColor={colors.raised}
      disabled={disabled}
      minHeight={roomy ? 40 : undefined}
      style={nativeStyle}
      options={options}
      value={value}
      onChange={onChange}
    />
  );
}

interface SettingsSegmentedRowProps<T extends string | number> {
  colors: ReaderPanelColors;
  label: string;
  accessibilityLabel?: string;
  options: readonly ReaderSegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** 选项较多时把分段控件放到标签下方、占满整行 */
  stacked?: boolean;
}

/** 带分段控件的一行 */
export function SettingsSegmentedRow<T extends string | number>({
  colors,
  label,
  accessibilityLabel = label,
  options,
  value,
  onChange,
  stacked = false,
}: SettingsSegmentedRowProps<T>) {
  const control = (
    <ReaderSegmentedControl
      colors={colors}
      options={options}
      value={value}
      onChange={onChange}
      accessibilityLabel={accessibilityLabel}
      roomy
      style={stacked ? null : styles.inlineSegmented}
    />
  );

  if (stacked) {
    return (
      <View style={styles.stackedRow}>
        <AppText variant="callout" numberOfLines={1} style={{ color: colors.text }}>
          {label}
        </AppText>
        {control}
      </View>
    );
  }

  return (
    <View style={styles.row}>
      <AppText
        variant="callout"
        numberOfLines={1}
        style={[styles.rowLabel, { color: colors.text }]}
      >
        {label}
      </AppText>
      {control}
    </View>
  );
}

interface PanelCircleButtonProps {
  colors: ReaderPanelColors;
  symbol: SymbolName;
  label: string;
  onPress: () => void;
}

/** 面板页头的圆形按钮：返回与关闭 */
export function PanelCircleButton({ colors, symbol, label, onPress }: PanelCircleButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.circleButton,
        { backgroundColor: colors.control },
        pressed && styles.pressed,
      ]}
    >
      <SymbolView name={symbol} size={14} weight="bold" tintColor={colors.text} />
    </Pressable>
  );
}

interface PanelIconButtonProps {
  symbol: SymbolName;
  color: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** 图标边长 */
  size?: number;
}

/** 行内的纯图标按钮，如重命名、删除、上移、下移 */
export function PanelIconButton({
  symbol,
  color,
  label,
  onPress,
  disabled = false,
  size = 17,
}: PanelIconButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.iconButton,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <SymbolView name={symbol} size={size} weight="medium" tintColor={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  groupHeader: {
    paddingHorizontal: 16,
    marginBottom: 6,
  },
  groupFooter: {
    paddingHorizontal: 16,
    marginTop: 6,
  },
  groupBody: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
  },
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  switchRow: {
    paddingVertical: 7,
  },
  checkSlot: {
    width: 18,
    alignItems: 'center',
  },
  rowLabel: {
    flexGrow: 1,
    flexShrink: 1,
  },
  // 长曲目名等取值只占剩余空间，避免在小屏上挤掉设置项名称。
  rowLabelWithValue: {
    maxWidth: '50%',
  },
  rowValue: {
    flex: 1,
    textAlign: 'right',
  },
  numericValue: {
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 14,
    minHeight: 50,
  },
  stepperInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 104,
    height: 44,
    borderRadius: 12,
    overflow: 'hidden',
  },
  stepperButton: {
    flex: 1,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperDivider: {
    width: StyleSheet.hairlineWidth,
    height: 18,
  },
  sliderRow: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
  },
  sliderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sliderControl: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inlineSegmented: {
    flexBasis: 176,
    flexShrink: 1,
  },
  stackedRow: {
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  circleButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.5,
  },
  disabled: {
    opacity: 0.35,
  },
});
