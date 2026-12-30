import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useAppTheme } from '@/theme';

/** 与朗读页一致，按纸面明暗选择原画，上下边缘渐隐到当前背景。 */
export function BookDetailScroll({ width }: { width: number }) {
  const { colors, scheme } = useAppTheme();
  const dark = scheme === 'dark';
  return (
    <View pointerEvents="none" accessibilityElementsHidden style={{ width, height: width * 0.268 }}>
      <Image
        accessible={false}
        source={
          dark
            ? require('../../../../assets/images/book-snow-night.webp')
            : require('../../../../assets/images/book-snow-day.webp')
        }
        contentFit="cover"
        style={[StyleSheet.absoluteFill, { opacity: dark ? 0.86 : 0.76 }]}
      />
      <Svg style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="snowFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset={0} stopColor={colors.background} />
            <Stop offset={0.28} stopColor={colors.background} stopOpacity={0} />
            <Stop offset={0.72} stopColor={colors.background} stopOpacity={0} />
            <Stop offset={1} stopColor={colors.background} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#snowFade)" />
      </Svg>
    </View>
  );
}
