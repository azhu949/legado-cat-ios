import type { PropsWithChildren } from 'react';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import {
  PAPER_ILLUSTRATION_HEIGHT_RATIO,
  PaperBackdrop,
  usePaperLayout,
} from '@/components/ui/PaperBackdrop';
import { useAppTheme } from '@/theme';
import type { BookshelfBackground } from '@/theme/bookshelfBackgrounds';

const POEM_START = 2 / 3;

export function ProfileBackdrop({
  children,
  background,
  topInset = true,
}: PropsWithChildren<{ background: BookshelfBackground; topInset?: boolean }>) {
  const { colors, layout, scheme, spacing } = useAppTheme();
  const { top: safeTop, artWidth, sceneHeight } = usePaperLayout();
  const { choice, photoUri } = background;
  const showPhoto = choice === 'photo' && !!photoUri;
  // 只有延伸到状态栏下方的页面需要向上补齐插画。
  const top = topInset ? safeTop : 0;

  const profileSource =
    scheme === 'dark'
      ? require('../../../../assets/images/profile-landscape-night.webp')
      : require('../../../../assets/images/profile-landscape-day.webp');
  const illustrationHeight = sceneHeight * PAPER_ILLUSTRATION_HEIGHT_RATIO;
  const paper = colors.background;

  return (
    <View
      style={{
        // 标题区只占插画上方的三分之二，余下部分延伸到诗句背后。
        minHeight: illustrationHeight * POEM_START - top,
        paddingTop: spacing.md,
        paddingBottom: spacing.lg,
      }}
    >
      {choice !== 'plain' ? (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          style={{
            position: 'absolute',
            top: -top,
            right: -layout.screenPadding,
            width: artWidth,
            height: illustrationHeight,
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
              clipHeight={illustrationHeight}
              source={profileSource}
            />
          )}
          <Svg style={StyleSheet.absoluteFill}>
            <Defs>
              {/* 诗句和落款处逐渐透出纸色，左侧题字留白，右侧保留景物。 */}
              <LinearGradient id="profileFade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset={0} stopColor={paper} stopOpacity={showPhoto ? 0.58 : 0} />
                <Stop offset={0.4} stopColor={paper} stopOpacity={showPhoto ? 0.62 : 0} />
                <Stop offset={POEM_START} stopColor={paper} stopOpacity={showPhoto ? 0.81 : 0.6} />
                <Stop offset={0.78} stopColor={paper} stopOpacity={showPhoto ? 0.95 : 0.92} />
                <Stop offset={1} stopColor={paper} />
              </LinearGradient>
              <LinearGradient id="profileInkWash" x1="0" y1="0" x2="1" y2="0">
                <Stop offset={0} stopColor={paper} stopOpacity={0.3} />
                <Stop offset={0.85} stopColor={paper} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#profileFade)" />
            <Rect width="100%" height="100%" fill="url(#profileInkWash)" />
          </Svg>
        </View>
      ) : null}
      {children}
    </View>
  );
}
