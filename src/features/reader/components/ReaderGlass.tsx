import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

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
 * 书架与阅读浮层共用的玻璃底板。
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

const styles = StyleSheet.create({
  fallback: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
