import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import {
  FIRST_LINE_INDENT_OPTIONS,
  LETTER_SPACING_RANGE,
  LINE_HEIGHT_RANGE,
  PADDING_HORIZONTAL_RANGE,
  PARAGRAPH_SPACING_RANGE,
  READER_IMAGE_STYLE_LABELS,
  READER_IMAGE_STYLE_ORDER,
  TITLE_SCALE_RANGE,
  TITLE_WEIGHT_LABELS,
  TITLE_WEIGHT_OPTIONS,
  useReaderSettingsStore,
} from '@/stores/readerSettingsStore';

import {
  ReaderPanelSlider,
  SettingsGroup,
  SettingsRow,
  SettingsSegmentedRow,
  SettingsStepperRow,
  SettingsSwitchRow,
  useSliderDraft,
  type ReaderPanelColors,
} from './ReaderSettingsControls';

export const TYPOGRAPHY_SECTIONS = [
  { value: 'spacing', label: '间距' },
  { value: 'paragraph', label: '段落' },
  { value: 'title', label: '标题' },
  { value: 'image', label: '图片' },
] as const;

const INDENTS = FIRST_LINE_INDENT_OPTIONS.map((value) => ({
  value,
  label: value === 0 ? '无' : `${value} 字`,
}));
const ALIGNMENTS = [
  { value: 'start', label: '左对齐' },
  { value: 'justify', label: '两端对齐' },
] as const;
const WEIGHTS = TITLE_WEIGHT_OPTIONS.map((value) => ({ value, label: TITLE_WEIGHT_LABELS[value] }));
const IMAGE_STYLES = READER_IMAGE_STYLE_ORDER.map((value) => ({
  value,
  label: READER_IMAGE_STYLE_LABELS[value],
}));

const SPACING_KEYS = [
  'lineHeight',
  'paragraphSpacing',
  'letterSpacing',
  'paddingHorizontal',
] as const;
type SpacingKey = (typeof SPACING_KEYS)[number];

const CONTROLS = {
  lineHeight: {
    label: '行距',
    range: LINE_HEIGHT_RANGE,
    setter: 'setLineHeight',
    format: (value: number) => `${value.toFixed(1)} 倍`,
  },
  paragraphSpacing: {
    label: '段距',
    range: PARAGRAPH_SPACING_RANGE,
    setter: 'setParagraphSpacing',
    format: (value: number) => `${value.toFixed(1)} 倍`,
  },
  letterSpacing: {
    label: '字距',
    range: LETTER_SPACING_RANGE,
    setter: 'setLetterSpacing',
    format: (value: number) => `${value.toFixed(2)} em`,
  },
  paddingHorizontal: {
    label: '页边距',
    range: PADDING_HORIZONTAL_RANGE,
    setter: 'setPaddingHorizontal',
    format: (value: number) => `${value} px`,
  },
  titleScale: {
    label: '标题字号',
    range: TITLE_SCALE_RANGE,
    setter: 'setTitleScale',
    format: (value: number) => `${value.toFixed(2)} 倍`,
  },
} as const;

type Colors = { colors: ReaderPanelColors };

function useNumericControl(name: keyof typeof CONTROLS) {
  const { label, range, setter, format } = CONTROLS[name];
  const value = useReaderSettingsStore((state) => state[name]);
  const save = useReaderSettingsStore((state) => state[setter]);
  // 连点按最新值步进，舍入和上下限由各自的 store 操作统一处理。
  const step = (direction: 1 | -1) =>
    save(useReaderSettingsStore.getState()[name] + direction * range.step);

  return {
    label,
    range,
    value,
    format,
    save,
    canDecrease: value > range.min,
    canIncrease: value < range.max,
    onDecrease: () => step(-1),
    onIncrease: () => step(1),
  };
}

function SpacingStepper({ colors, name }: Colors & { name: SpacingKey }) {
  const { label, value, format, canDecrease, canIncrease, onDecrease, onIncrease } =
    useNumericControl(name);
  return (
    <SettingsStepperRow
      colors={colors}
      label={label}
      value={format(value)}
      canDecrease={canDecrease}
      canIncrease={canIncrease}
      onDecrease={onDecrease}
      onIncrease={onIncrease}
    />
  );
}

function TitleScaleSlider({ colors }: Colors) {
  const { label, range, value, save, format, canDecrease, canIncrease, onDecrease, onIncrease } =
    useNumericControl('titleScale');
  const [draft, preview, commit] = useSliderDraft(value, save);
  const initial = useReaderSettingsStore.getInitialState().titleScale;
  const isDefault = draft === initial;

  const stepButton = (symbol: 'plus' | 'minus', enabled: boolean, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${symbol === 'plus' ? '增大' : '减小'}${label}`}
      accessibilityState={{ disabled: !enabled }}
      accessibilityValue={{ text: format(draft) }}
      disabled={!enabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.step,
        { backgroundColor: colors.control },
        (pressed || !enabled) && styles.dim,
      ]}
    >
      <SymbolView name={symbol} size={16} weight="semibold" tintColor={colors.text} />
    </Pressable>
  );

  const reset = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`恢复默认${label}，${format(initial)}`}
      disabled={isDefault}
      accessibilityState={{ disabled: isDefault }}
      onPress={() => commit(initial)}
      style={({ pressed }) => [styles.reset, pressed && styles.dim]}
    >
      <AppText
        variant="footnote"
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1.3}
        style={{ color: isDefault ? colors.secondary : colors.accent }}
      >
        {isDefault ? '默认值' : '还原字号'}
      </AppText>
    </Pressable>
  );

  return (
    <View>
      <View style={styles.caption}>
        <AppText variant="callout" maxFontSizeMultiplier={1.25} style={{ color: colors.text }}>
          {label}
        </AppText>
        <AppText
          variant="callout"
          maxFontSizeMultiplier={1.25}
          style={[styles.number, { color: colors.accent }]}
        >
          {format(draft)}
        </AppText>
        {reset}
      </View>
      <View style={styles.slider}>
        {stepButton('minus', canDecrease, onDecrease)}
        <ReaderPanelSlider
          colors={colors}
          accessibilityLabel={label}
          minHeight={44}
          value={draft}
          {...range}
          onPreview={preview}
          onCommit={commit}
        />
        {stepButton('plus', canIncrease, onIncrease)}
      </View>
    </View>
  );
}

function ParagraphSettings({ colors }: Colors) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || fontScale > 1.2;
  const indent = useReaderSettingsStore((state) => state.firstLineIndent);
  const setIndent = useReaderSettingsStore((state) => state.setFirstLineIndent);
  const justify = useReaderSettingsStore((state) => state.fullJustify);
  const setJustify = useReaderSettingsStore((state) => state.setFullJustify);
  const chinese = useReaderSettingsStore((state) => state.chineseTypography);
  const setChinese = useReaderSettingsStore((state) => state.setChineseTypography);
  return (
    <SettingsGroup
      colors={colors}
      footer="规范中文标点，避免标点出现在行首，并识别分页和内嵌格式。"
    >
      <SettingsSegmentedRow
        colors={colors}
        label="首行缩进"
        stacked={stacked}
        options={INDENTS}
        value={indent}
        onChange={setIndent}
      />
      <SettingsSegmentedRow
        colors={colors}
        label="对齐方式"
        stacked={stacked}
        options={ALIGNMENTS}
        value={justify ? 'justify' : 'start'}
        onChange={(option) => setJustify(option === 'justify')}
      />
      <SettingsSwitchRow
        colors={colors}
        label="中文排版优化"
        value={chinese}
        onValueChange={setChinese}
      />
    </SettingsGroup>
  );
}

function TitleSettings({ colors }: Colors) {
  const weight = useReaderSettingsStore((state) => state.titleWeight);
  const setWeight = useReaderSettingsStore((state) => state.setTitleWeight);
  return (
    <SettingsGroup colors={colors}>
      <TitleScaleSlider colors={colors} />
      <SettingsSegmentedRow
        colors={colors}
        label="标题字重"
        stacked
        options={WEIGHTS}
        value={weight}
        onChange={setWeight}
      />
    </SettingsGroup>
  );
}

function ImageSettings({ colors }: Colors) {
  const imageStyle = useReaderSettingsStore((state) => state.imageStyle);
  const setImageStyle = useReaderSettingsStore((state) => state.setImageStyle);
  return (
    <SettingsGroup
      colors={colors}
      footer="仅影响在线书籍的正文图片。选择「单图」会自动切换为覆盖翻页。"
    >
      {IMAGE_STYLES.map(({ value, label }) => (
        <SettingsRow
          key={value}
          colors={colors}
          label={label}
          value={
            value === 'source'
              ? '按书源规则显示'
              : value === 'FULL'
                ? '铺满正文宽度'
                : '每张图独占一页'
          }
          checked={imageStyle === value}
          onPress={() => setImageStyle(value)}
        />
      ))}
    </SettingsGroup>
  );
}

export function ReaderTypographySettings({
  colors,
  section,
}: Colors & { section: (typeof TYPOGRAPHY_SECTIONS)[number]['value'] }) {
  if (section === 'paragraph') return <ParagraphSettings colors={colors} />;
  if (section === 'title') return <TitleSettings colors={colors} />;
  if (section === 'image') return <ImageSettings colors={colors} />;

  return (
    <SettingsGroup colors={colors}>
      {SPACING_KEYS.map((name) => (
        <SpacingStepper key={name} colors={colors} name={name} />
      ))}
    </SettingsGroup>
  );
}

const styles = StyleSheet.create({
  number: { fontWeight: '600', fontVariant: ['tabular-nums'] },
  caption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  reset: { marginLeft: 'auto', flexShrink: 1, minHeight: 44, justifyContent: 'center' },
  slider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  dim: { opacity: 0.4 },
});
