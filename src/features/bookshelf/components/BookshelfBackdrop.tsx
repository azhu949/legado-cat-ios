import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import {
  PAPER_ILLUSTRATION_HEIGHT_RATIO,
  PaperBackdrop,
  usePaperLayout,
} from '@/components/ui/PaperBackdrop';
import { useAppTheme } from '@/theme';
import { findIllustration, type BookshelfBackground } from '@/theme/bookshelfBackgrounds';

export function BookshelfBackdrop({ background }: { background: BookshelfBackground }) {
  const { scheme, colors, layout, spacing } = useAppTheme();
  const { choice, photoUri } = background;
  const { top, artWidth, sceneHeight } = usePaperLayout();
  // 书架的 ScrollView 比「我的」多一层顶部留白。
  const inset = top + spacing.xs;
  if (choice === 'plain') return null;

  const showPhoto = choice === 'photo' && !!photoUri;
  const height = sceneHeight * PAPER_ILLUSTRATION_HEIGHT_RATIO;
  const paper = colors.background;
  // 按标题栏和分组文字的起点渐隐。搜索框或大字号把分组下推时，底色只会更实。
  const titleTop = inset + spacing.md;
  const filterTop = titleTop + layout.minTouchTarget + spacing.md + spacing.sm;

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      style={{
        position: 'absolute',
        top: -inset,
        right: 0,
        width: artWidth,
        height,
        overflow: 'hidden',
      }}
    >
      {showPhoto ? (
        <Image
          accessible={false}
          source={{ uri: photoUri }}
          recyclingKey={photoUri}
          cachePolicy="none"
          enforceEarlyResizing
          contentFit="cover"
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <PaperBackdrop
          top={0}
          artWidth={artWidth}
          clipHeight={height}
          source={findIllustration(choice)[scheme]}
        />
      )}
      <Svg style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="shelfFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset={titleTop / height} stopColor={paper} stopOpacity={showPhoto ? 0.58 : 0} />
            <Stop
              offset={filterTop / height}
              stopColor={paper}
              stopOpacity={showPhoto ? 0.9 : 0.7}
            />
            <Stop offset={1} stopColor={paper} />
          </LinearGradient>
          <LinearGradient id="shelfTitleFade" x1="0" y1="0" x2="1" y2="0">
            <Stop offset={0} stopColor={paper} />
            <Stop offset={0.14} stopColor={paper} stopOpacity={0.48} />
            <Stop offset={0.36} stopColor={paper} stopOpacity={0.44} />
            <Stop offset={0.62} stopColor={paper} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#shelfFade)" />
        <Rect width="100%" height="100%" fill="url(#shelfTitleFade)" />
      </Svg>
    </View>
  );
}
