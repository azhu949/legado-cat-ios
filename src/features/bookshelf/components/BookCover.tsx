import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useAppTheme } from '@/theme';

interface BookCoverProps {
  title: string;
  author?: string;
  /** 书源的封面地址，为空或加载失败时显示山水书封 */
  coverUrl?: string | null;
  toneIndex?: number;
  width: number;
  height: number;
  /** 圆角，默认使用卡片圆角的一半 */
  borderRadius?: number;
  /** 开书时复用书架封面缓存。全屏封面及复用的列表行不重复淡入。 */
  transitionRole?: 'source' | 'opening' | 'recycled';
}

/**
 * 书籍封面。
 * 有真实封面时加载图片，加载失败或没有封面时使用同一套按书籍配色的山水书封。
 */
export function BookCover({
  title,
  author,
  coverUrl,
  toneIndex = 0,
  width,
  height,
  borderRadius,
  transitionRole,
}: BookCoverProps) {
  const theme = useAppTheme();
  const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null);
  const background = theme.coverTones[toneIndex % theme.coverTones.length];
  const uri = coverUrl?.trim();
  const remoteCoverUrl = uri && uri !== failedCoverUrl ? uri : null;
  const radius = borderRadius ?? theme.radius.sm;
  const opening = transitionRole === 'opening';
  const recycled = transitionRole === 'recycled';
  const cachePolicy =
    recycled && uri && !/^https?:\/\//i.test(uri)
      ? 'none'
      : transitionRole
        ? 'memory-disk'
        : undefined;

  const image = remoteCoverUrl ? (
    <Image
      source={{ uri: remoteCoverUrl }}
      style={
        opening
          ? StyleSheet.absoluteFill
          : { width, height, borderRadius: radius, backgroundColor: background }
      }
      cachePolicy={cachePolicy}
      contentFit="cover"
      transition={opening || recycled ? 0 : 150}
      onError={() => setFailedCoverUrl(remoteCoverUrl)}
    />
  ) : null;

  if (image && !opening) return image;

  // 山水画在下半部，上半部留给动态排版。缩略图的作者由旁边的文字展示。
  const size = Math.min(width, height / 1.42);
  const byline = size >= 76 ? author?.trim() : null;
  const titleScale = title.length > 10 ? 0.13 : title.length > 4 ? 0.16 : 0.19;
  const titleSize = Math.min(40, Math.max(7, Math.round(size * titleScale)));
  const authorSize = Math.min(19, Math.max(9, Math.round(size * 0.095)));

  return (
    <View
      style={[styles.cover, { width, height, borderRadius: radius, backgroundColor: background }]}
    >
      <Image
        source={require('../../../../assets/images/book-cover-mountains.webp')}
        cachePolicy="memory"
        style={[StyleSheet.absoluteFill, { opacity: 0.55 }]}
        accessible={false}
        contentFit="fill"
      />
      <View
        pointerEvents="none"
        style={[
          styles.frame,
          { margin: Math.round(size * 0.055), borderColor: theme.bookMaterials.frame },
        ]}
      >
        <View style={styles.lettering}>
          <AppText
            numberOfLines={size < 64 ? 2 : 3}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            allowFontScaling={false}
            style={[
              styles.title,
              {
                color: theme.bookMaterials.title,
                fontSize: titleSize,
                lineHeight: Math.ceil(titleSize * 1.27),
              },
            ]}
          >
            {title}
          </AppText>
          {byline ? (
            <AppText
              numberOfLines={1}
              allowFontScaling={false}
              style={[
                styles.author,
                {
                  color: theme.bookMaterials.foil,
                  fontSize: authorSize,
                  lineHeight: Math.ceil(authorSize * 1.3),
                  marginTop: Math.round(size * 0.055),
                },
              ]}
            >
              {byline}
            </AppText>
          ) : null}
        </View>
      </View>
      {/* 开书动画先显示扉页，等真实封面加载后直接覆盖。 */}
      {image}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { overflow: 'hidden' },
  frame: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
  },
  lettering: {
    height: '55%',
    justifyContent: 'center',
    paddingHorizontal: '5%',
  },
  title: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: 'Songti SC',
    letterSpacing: 0.5,
    fontWeight: '700',
  },
  author: {
    textAlign: 'center',
    fontWeight: '500',
  },
});
