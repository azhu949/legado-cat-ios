import { Image } from 'expo-image';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useAppTheme } from '@/theme';

/** 背景随标题滚动，向上铺到状态栏，向下渐隐至语录卡片后方。 */
export function ProfileBackdrop() {
  const { colors, scheme, spacing } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      style={[styles.backdrop, { width, marginLeft: -width / 2, top: -top, bottom: -spacing.xl }]}
    >
      <Image
        source={require('../../../../assets/images/profile-landscape.webp')}
        contentFit="cover"
        contentPosition="right center"
        style={[StyleSheet.absoluteFill, { opacity: scheme === 'dark' ? 0.3 : 0.55 }]}
      />
      <Svg style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="profileFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset={0.72} stopColor={colors.background} stopOpacity={0} />
            <Stop offset={1} stopColor={colors.background} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#profileFade)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    left: '50%',
  },
});
