import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { AppText } from '@/components/ui/AppText';
import { APP_VERSION } from '@/services/appUpdate';
import { useAppTheme } from '@/theme';

interface UpdateHeaderProps {
  version: string;
  date?: string | null;
  latestVersion?: string;
}

export function UpdateHeader({ version, date, latestVersion }: UpdateHeaderProps) {
  const { scheme, colors, layout, spacing } = useAppTheme();
  const status = version === APP_VERSION ? '已安装' : version === latestVersion ? '最新版本' : null;
  const published = date?.replace(/^(\d{4})-0?(\d{1,2})-0?(\d{1,2})$/, '$1年$2月$3日');

  return (
    <View style={[styles.header, { paddingHorizontal: layout.screenPadding }]}>
      <View pointerEvents="none" accessibilityElementsHidden style={styles.art}>
        <Image
          source={
            scheme === 'dark'
              ? require('../../../../assets/images/about-hills-night.webp')
              : require('../../../../assets/images/about-hills.webp')
          }
          cachePolicy="memory"
          accessible={false}
          contentFit="cover"
          contentPosition="bottom right"
          style={StyleSheet.absoluteFill}
        />
        <Svg style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="titlePaper" x1="0" y1="0" x2="1" y2="0">
              <Stop offset={0} stopColor={colors.background} />
              <Stop offset={0.5} stopColor={colors.background} stopOpacity={0.96} />
              <Stop offset={0.9} stopColor={colors.background} stopOpacity={0} />
            </LinearGradient>
            <LinearGradient id="hillFade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset={0} stopColor={colors.background} />
              <Stop offset={0.18} stopColor={colors.background} stopOpacity={0} />
              <Stop offset={0.68} stopColor={colors.background} stopOpacity={0} />
              <Stop offset={1} stopColor={colors.background} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#titlePaper)" />
          <Rect width="100%" height="100%" fill="url(#hillFade)" />
        </Svg>
      </View>
      <View style={[styles.heading, { gap: spacing.sm }]}>
        <AppText
          variant="largeTitle"
          accessibilityRole="header"
          accessibilityLabel={`版本 ${version}`}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={styles.version}
        >
          {`v${version}`}
        </AppText>
        <Image
          source={require('../../../../assets/images/profile-seal.webp')}
          accessible={false}
          cachePolicy="memory"
          style={styles.seal}
        />
      </View>
      {published || status ? (
        <View style={[styles.metadata, { marginTop: spacing.sm, columnGap: spacing.sm }]}>
          {published ? <AppText variant="subheadline">{published}</AppText> : null}
          {status ? (
            <AppText variant="subheadline">{published ? `·  ${status}` : status}</AppText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { minHeight: 144, justifyContent: 'center', paddingVertical: 24 },
  art: { position: 'absolute', right: 0, top: 0, bottom: 0, width: '100%', maxWidth: 480 },
  heading: { flexDirection: 'row', alignItems: 'center', maxWidth: '72%' },
  version: {
    flexShrink: 1,
    fontFamily: 'Georgia',
    fontWeight: '400',
    fontSize: 40,
    lineHeight: 48,
  },
  metadata: { flexDirection: 'row', flexWrap: 'wrap', maxWidth: '70%', opacity: 0.8 },
  seal: { width: 20, height: 20, marginTop: 6 },
});
