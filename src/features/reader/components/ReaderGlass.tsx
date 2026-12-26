import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { SymbolView } from 'expo-symbols';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

type SymbolName = Extract<ComponentProps<typeof SymbolView>['name'], string>;
type SymbolWeight = ComponentProps<typeof SymbolView>['weight'];

/** 工具栏按钮与圆形玻璃的边长，即 iOS 要求的 44pt 最小触控尺寸 */
export const READER_GLASS_CONTROL_SIZE = 44;

/**
 * 系统液态玻璃只在 iOS 26 及以上提供，部分 iOS 26 测试版缺少该接口，需要一并判断。
 * 运行期间结果不变，模块加载时取一次。
 */
const LIQUID_GLASS_SUPPORTED = isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

interface ReaderGlassProps {
  /** 阅读背景是否为深色；玻璃与回退的毛玻璃都按它取深浅，与正文配色保持一致 */
  dark: boolean;
  /** 回退毛玻璃上叠加的主题色遮罩，让底色贴近当前阅读主题 */
  veil: string;
  /** 回退毛玻璃的描边颜色 */
  borderColor: string;
  /** 按下时玻璃给出系统反馈；面板里有滑块等拖动控件时应关闭，避免拖动时整块玻璃跟着形变 */
  interactive?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * 阅读页工具栏的玻璃底板。
 * iOS 26 及以上渲染系统液态玻璃；更早的系统回退为系统材质毛玻璃，再叠一层主题色遮罩。
 */
export function ReaderGlass({
  dark,
  veil,
  borderColor,
  interactive = false,
  style,
  children,
}: ReaderGlassProps) {
  if (LIQUID_GLASS_SUPPORTED) {
    return (
      <GlassView
        glassEffectStyle="regular"
        colorScheme={dark ? 'dark' : 'light'}
        isInteractive={interactive}
        style={style}
      >
        {children}
      </GlassView>
    );
  }

  return (
    <View style={[styles.fallback, { borderColor }, style]}>
      <BlurView
        pointerEvents="none"
        intensity={100}
        tint={dark ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: veil }]} />
      {children}
    </View>
  );
}

interface ReaderGlassButtonProps {
  symbol: SymbolName;
  color: string;
  /** 按钮名称，供读屏朗读；工具栏上只显示图标 */
  label: string;
  accessibilityHint?: string;
  onPress: () => void;
  onLongPress?: () => void;
  /** 图标边长 */
  size?: number;
  weight?: SymbolWeight;
  disabled?: boolean;
  /** 开关类按钮的选中状态，同步给读屏 */
  selected?: boolean;
  /** 为 true 时用加载指示器代替图标 */
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** 放在玻璃底板上的纯图标按钮，按下时降低不透明度 */
export function ReaderGlassButton({
  symbol,
  color,
  label,
  accessibilityHint,
  onPress,
  onLongPress,
  size = 20,
  weight = 'medium',
  disabled = false,
  selected,
  loading = false,
  style,
}: ReaderGlassButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={({ pressed }) => [styles.button, style, pressed && styles.pressed]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={color} />
      ) : (
        <SymbolView name={symbol} size={size} weight={weight} tintColor={color} />
      )}
    </Pressable>
  );
}

interface ReaderToolbarButtonProps {
  symbol: SymbolName;
  color: string;
  label: string;
  accessibilityHint?: string;
  onPress: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  selected?: boolean;
  selectedColor?: string;
  selectedBackgroundColor?: string;
}

/** 底部工具栏按钮：用短标签补足图标语义，选中态保留清晰的形状差异。 */
export function ReaderToolbarButton({
  symbol,
  color,
  label,
  accessibilityHint,
  onPress,
  onLongPress,
  disabled = false,
  selected = false,
  selectedColor,
  selectedBackgroundColor,
}: ReaderToolbarButtonProps) {
  const tintColor = selected && selectedColor ? selectedColor : color;

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.toolbarButton,
        selected && selectedBackgroundColor
          ? { backgroundColor: selectedBackgroundColor }
          : undefined,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <SymbolView name={symbol} size={21} weight="medium" tintColor={tintColor} />
      <Text numberOfLines={1} style={[styles.toolbarButtonLabel, { color: tintColor }]}>
        {label}
      </Text>
    </Pressable>
  );
}

interface ReaderEdgeFadeProps {
  color: string;
  /** 从顶端起保持接近不透明的高度占比，其后渐隐到透明 */
  solidRatio: number;
}

/**
 * 顶部渐隐底，对应 iOS 26 导航栏的滚动边缘效果：
 * 顶栏不再有通栏背景，靠这层渐隐把标题与下方正文隔开。
 */
export function ReaderEdgeFade({ color, solidRatio }: ReaderEdgeFadeProps) {
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id="readerEdgeFade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset={0} stopColor={color} stopOpacity={0.96} />
          <Stop offset={solidRatio} stopColor={color} stopOpacity={0.86} />
          <Stop offset={1} stopColor={color} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width="100%" height="100%" fill="url(#readerEdgeFade)" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  fallback: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  button: {
    height: READER_GLASS_CONTROL_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolbarButton: {
    flex: 1,
    minWidth: READER_GLASS_CONTROL_SIZE,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: 16,
  },
  toolbarButtonLabel: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.45,
  },
  disabled: {
    opacity: 0.38,
  },
});
