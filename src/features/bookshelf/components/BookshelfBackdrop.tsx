import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { PaperBackdrop, usePaperLayout } from '@/components/ui/PaperBackdrop';
import { useBookshelfStore } from '@/stores/bookshelfStore';
import { useAppTheme } from '@/theme';
import { findIllustration } from '@/theme/bookshelfBackgrounds';

export function BookshelfBackdrop() {
  const { scheme, colors, spacing } = useAppTheme();
  const { choice, photoUri } = useBookshelfStore((state) => state.backgrounds[scheme]);
  const { top, artWidth, sceneHeight } = usePaperLayout();
  // 书架的 ScrollView 比「我的」多一层顶部留白。
  const inset = top + spacing.xs;
  if (choice === 'plain') return null;

  if (choice !== 'photo' || !photoUri) {
    return (
      <PaperBackdrop top={inset} artWidth={artWidth} source={findIllustration(choice)[scheme]} />
    );
  }

  // 相册照片没有内置透明通道，单独叠加纸面色以保证书名可读。
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      style={{ position: 'absolute', top: -inset, right: 0, width: artWidth, height: sceneHeight }}
    >
      <Image
        accessible={false}
        source={{ uri: photoUri }}
        recyclingKey={photoUri}
        cachePolicy="none"
        enforceEarlyResizing
        contentFit="cover"
        style={StyleSheet.absoluteFill}
      />
      <Svg style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="shelfFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset={0} stopColor={colors.background} stopOpacity={0.58} />
            <Stop offset={0.72} stopColor={colors.background} stopOpacity={0.72} />
            <Stop offset={1} stopColor={colors.background} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#shelfFade)" />
      </Svg>
    </View>
  );
}
