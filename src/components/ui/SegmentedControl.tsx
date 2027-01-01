import { Host, Picker, Text } from '@expo/ui/swift-ui';
import {
  createModifier,
  disabled as disabledModifier,
  font,
  frame,
  labelsHidden,
  pickerStyle,
  tag,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme, type ColorSchemeName } from '@/theme';

export interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string | number> {
  label?: string;
  colorScheme?: ColorSchemeName;
  accentColor?: string;
  /** iOS 的 tint 不控制选中块底色，未指定时沿用系统配色。 */
  selectedBackgroundColor?: string;
  disabled?: boolean;
  minHeight?: number;
  style?: StyleProp<ViewStyle>;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

/**
 * iOS 分段控件。
 *
 * 使用 SwiftUI 原生 Picker 的 segmented 样式，交互与外观跟随系统。
 */
export function SegmentedControl<T extends string | number>({
  label,
  colorScheme,
  accentColor,
  selectedBackgroundColor,
  disabled = false,
  minHeight,
  style,
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  const theme = useAppTheme();

  // 外层页面已处理安全区，避免分段控件滚出屏幕后被额外的顶部留白挤偏。
  return (
    <Host
      matchContents={{ vertical: true }}
      ignoreSafeArea="container"
      colorScheme={colorScheme ?? theme.scheme}
      seedColor={accentColor ?? theme.colors.accent}
      style={[styles.host, minHeight !== undefined && { minHeight }, style]}
    >
      <Picker
        label={label}
        selection={value}
        onSelectionChange={(selection) => {
          if (
            (typeof selection === 'string' || typeof selection === 'number') &&
            selection !== value
          ) {
            onChange(selection as T);
          }
        }}
        modifiers={[
          pickerStyle('segmented'),
          tint(accentColor ?? theme.colors.accent),
          ...(selectedBackgroundColor
            ? [createModifier('selectedSegmentTintColor', { color: selectedBackgroundColor })]
            : []),
          ...(label ? [labelsHidden()] : []),
          ...(disabled ? [disabledModifier(true)] : []),
          frame({ maxWidth: Infinity }),
        ]}
      >
        {options.map((option) => (
          <Text key={option.value} modifiers={[tag(option.value), font({ textStyle: 'footnote' })]}>
            {option.label}
          </Text>
        ))}
      </Picker>
    </Host>
  );
}

const styles = StyleSheet.create({
  host: {
    width: '100%',
  },
});
