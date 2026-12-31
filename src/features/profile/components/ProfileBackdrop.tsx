import { Image } from 'expo-image';
import type { PropsWithChildren } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '@/theme';

// 只在原图底部续接纸纹，窗景比例和诗句位置仍以原图为准。
const SCENE_ASPECT = 648 / 1152;
const BACKDROP_ASPECT = 648 / 2160;
// 两张插画的窗台和投影都在第 412 行内，切换日夜时诗句保持原位。
const WINDOW_BOTTOM = 0.36;

/** 插画跟随标题滚动，半透明的纸纹透出 Screen 的主题色。 */
export function ProfileBackdrop({ children }: PropsWithChildren) {
  const { layout, scheme, spacing } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // 长屏按可用宽度完整显示窗景，横屏按高度缩小，诗句始终跟在窗台下方。
  const artWidth = Math.min(Math.max(height * SCENE_ASPECT, 320), width, layout.maxContentWidth);
  const headerHeight = (artWidth / SCENE_ASPECT) * WINDOW_BOTTOM - top;

  return (
    <View style={{ minHeight: headerHeight, paddingTop: spacing.md }}>
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        style={{
          position: 'absolute',
          top: -top,
          right: -layout.screenPadding,
          width: artWidth,
          aspectRatio: BACKDROP_ASPECT,
        }}
      >
        <Image
          accessible={false}
          source={
            scheme === 'dark'
              ? require('../../../../assets/images/profile-landscape-night.webp')
              : require('../../../../assets/images/profile-landscape.webp')
          }
          contentFit="contain"
          style={StyleSheet.absoluteFill}
        />
      </View>
      {children}
    </View>
  );
}
