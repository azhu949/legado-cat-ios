import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useAppTheme } from '@/theme';

interface BookCoverProps {
  title: string;
  author?: string;
  /** 书源的封面地址，为空或加载失败时回退到配色块 */
  coverUrl?: string | null;
  toneIndex?: number;
  width: number;
  height: number;
  /** 圆角，默认使用卡片圆角的一半 */
  borderRadius?: number;
  /** 开书时复用书架封面的图片缓存，全屏封面不再叠加淡入。 */
  transitionRole?: 'source' | 'opening';
}

/**
 * 书籍封面。
 * 有真实封面时加载图片，加载失败或没有封面时用配色块 + 书名兜底。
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
  const remoteCoverUrl = coverUrl && coverUrl !== failedCoverUrl ? coverUrl : null;
  const radius = borderRadius ?? theme.radius.sm;
  const opening = transitionRole === 'opening';

  const image = remoteCoverUrl ? (
    <Image
      source={{ uri: remoteCoverUrl }}
      style={
        opening
          ? StyleSheet.absoluteFill
          : { width, height, borderRadius: radius, backgroundColor: background }
      }
      cachePolicy={transitionRole ? 'memory-disk' : undefined}
      contentFit="cover"
      transition={opening ? 0 : 150}
      onError={() => setFailedCoverUrl(remoteCoverUrl)}
    />
  ) : null;

  if (image && !opening) return image;

  return (
    <View
      style={[
        styles.cover,
        {
          width,
          height,
          borderRadius: radius,
          backgroundColor: background,
          padding: opening ? theme.spacing.xxl : Math.max(6, Math.round(width * 0.1)),
        },
        opening && { justifyContent: 'center', gap: theme.spacing.lg },
      ]}
    >
      <AppText
        numberOfLines={3}
        variant={opening ? 'largeTitle' : 'body'}
        style={[
          styles.title,
          opening ? styles.centered : { fontSize: Math.max(11, Math.round(width * 0.15)) },
        ]}
      >
        {title}
      </AppText>

      {author ? (
        <AppText
          numberOfLines={1}
          style={[
            styles.author,
            opening ? styles.centered : { fontSize: Math.max(9, width * 0.1) },
          ]}
        >
          {author}
        </AppText>
      ) : null}
      {/* 图片还没就绪时先显示扉页，避免翻开一块空白色块。 */}
      {image}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    justifyContent: 'space-between',
  },
  centered: {
    textAlign: 'center',
  },
  title: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  author: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontWeight: '500',
  },
});
