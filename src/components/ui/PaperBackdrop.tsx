import { Image } from 'expo-image';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '@/theme';

// 原画下方只续接纸纹，标题等内容仍按原画比例定位。
const SCENE_ASPECT = 648 / 1152;
const PAPER_ASPECT = 648 / 2160;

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
}: {
  source: number;
  right?: number;
  top: number;
  artWidth: number;
}) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      style={{ position: 'absolute', top: -top, right, width: artWidth, aspectRatio: PAPER_ASPECT }}
    >
      <Image
        accessible={false}
        source={source}
        cachePolicy="memory"
        contentFit="contain"
        contentPosition="top right"
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}
