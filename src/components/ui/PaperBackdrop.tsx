import { Image } from 'expo-image';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '@/theme';

// 原画下方的纸纹资源仍保留，但主页只裁出顶部插画区域。
const SCENE_ASPECT = 648 / 1152;
const PAPER_ASPECT = 648 / 2160;

/** 内置场景只显示顶部插画，下面继续使用页面自身的背景色。 */
export const PAPER_ILLUSTRATION_HEIGHT_RATIO = 0.36;

export function usePaperLayout() {
  const { layout } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const artWidth = Math.min(Math.max(height * SCENE_ASPECT, 320), width, layout.maxContentWidth);
  return { top, artWidth, sceneHeight: artWidth / SCENE_ASPECT };
}

/** 内置插画贴在滚动内容右上角，只用内存缓存，避免升级后读到同路径的旧图。 */
export function PaperBackdrop({
  source,
  right = 0,
  top,
  artWidth,
  clipHeight,
}: {
  source: number;
  right?: number;
  top: number;
  artWidth: number;
  clipHeight?: number;
}) {
  const paperHeight = artWidth / PAPER_ASPECT;
  const height = clipHeight ?? paperHeight;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      style={{
        position: 'absolute',
        top: -top,
        right,
        width: artWidth,
        height,
        overflow: clipHeight ? 'hidden' : undefined,
      }}
    >
      <View style={{ width: artWidth, height: paperHeight }}>
        <Image
          accessible={false}
          source={source}
          cachePolicy="memory"
          contentFit="contain"
          contentPosition="top right"
          style={StyleSheet.absoluteFill}
        />
      </View>
    </View>
  );
}
