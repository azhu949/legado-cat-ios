import { Image } from 'expo-image';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { AppText } from '@/components/ui/AppText';
import {
  activeLineIndex,
  listeningHeading,
  listeningLines,
} from '@/features/reader/tts/listeningText';
import { isDarkReaderBackground, type ReaderPalette } from '@/theme';
import type { TtsPlaybackProps } from './TtsPlaybackControls';

interface SceneProps {
  palette: ReaderPalette;
  chapterIndex: number;
  chapterCount: number;
  speech?: TtsPlaybackProps;
  author?: string | null;
  title?: string;
  width: number;
  height: number;
}

function Landscape({
  palette,
  width,
  height,
}: {
  palette: ReaderPalette;
  width: number;
  height: number;
}) {
  const dark = isDarkReaderBackground(palette.background);
  // 横屏和小窗口限制裁切范围，左右两侧也渐隐到纸面。
  const artWidth = Math.min(width, height * 2);
  const inset = artWidth < width;
  return (
    <View pointerEvents="none" accessibilityElementsHidden style={{ width: artWidth, height }}>
      <Image
        accessible={false}
        cachePolicy="memory"
        source={
          dark
            ? require('../../../../assets/images/tts-lake-night.webp')
            : require('../../../../assets/images/tts-lake-day.webp')
        }
        contentFit="cover"
        style={[StyleSheet.absoluteFill, { opacity: dark ? 0.9 : 0.82 }]}
      />
      <Svg style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="lakeFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset={0} stopColor={palette.background} />
            <Stop offset={0.16} stopColor={palette.background} stopOpacity={0} />
            <Stop offset={0.74} stopColor={palette.background} stopOpacity={0} />
            <Stop offset={1} stopColor={palette.background} />
          </LinearGradient>
          <LinearGradient id="lakeSides" x1="0" y1="0" x2="1" y2="0">
            <Stop offset={0} stopColor={palette.background} />
            <Stop offset={0.18} stopColor={palette.background} stopOpacity={0} />
            <Stop offset={0.82} stopColor={palette.background} stopOpacity={0} />
            <Stop offset={1} stopColor={palette.background} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#lakeFade)" />
        {inset ? <Rect width="100%" height="100%" fill="url(#lakeSides)" /> : null}
      </Svg>
    </View>
  );
}

type LinesProps = TtsPlaybackProps & { context: boolean; limit: number };

function SpokenLines({
  paragraph,
  paragraphs,
  timeline,
  paused,
  palette,
  context,
  limit,
}: LinesProps) {
  const excerpt = useMemo(
    () => paragraph && listeningLines(paragraphs, paragraph, limit),
    [paragraphs, paragraph, limit],
  );
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (!excerpt || excerpt.lines.length < 2 || paragraph?.blockIndex === undefined) return;
    const update = () => {
      const position = timeline.locate(timeline.read().currentTime);
      if (!position || position.block !== paragraph.blockIndex) return;
      setActive(activeLineIndex(excerpt.lines, position.offset - (paragraph.startOffset ?? 0)));
    };
    const frame = requestAnimationFrame(update);
    const timer = paused ? undefined : setInterval(update, 250);
    return () => {
      cancelAnimationFrame(frame);
      if (timer) clearInterval(timer);
    };
  }, [excerpt, paragraph, paused, timeline]);

  if (!excerpt) return null;
  const { lines, previous, next } = excerpt;
  const current = Math.min(active, Math.max(0, lines.length - 1));
  const adjacent = (text?: string) => (
    <AppText
      numberOfLines={1}
      maxFontSizeMultiplier={1.3}
      style={[styles.adjacent, { color: palette.mutedText }]}
    >
      {text || ' '}
    </AppText>
  );
  return (
    <View style={styles.lines}>
      {context ? adjacent(lines[current - 1]?.text ?? previous) : null}
      <AppText
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
        adjustsFontSizeToFit
        style={[styles.spoken, { color: palette.text }]}
      >
        {lines[current]?.text}
      </AppText>
      {context ? adjacent(lines[current + 1]?.text ?? next) : null}
    </View>
  );
}

export function ListeningScene(props: SceneProps) {
  const { width, height, palette, title, chapterIndex, chapterCount, speech, author } = props;
  const { fontScale } = useWindowDimensions();
  const scale = Math.min(fontScale, 1.3);
  const compact = height < 340 * scale;
  const heading = listeningHeading(title, chapterIndex, chapterCount);
  const label = height >= 160 * scale && heading.label;
  const preview = speech && !speech.switching && height > 95 * scale ? speech.paragraph : null;
  const showAuthor = !speech && author && height > 145 * scale;
  const titleLines = !speech && !compact ? 2 : 1;
  const context = height >= 268 * scale;
  const gap = compact ? 5 : 12;
  const textHeight =
    (compact ? 28 : 36) * titleLines +
    (label ? 23 : 0) +
    (preview ? (context ? 84 : 30) : 0) +
    (showAuthor ? 26 : 0);
  const artHeight = Math.min(width * 0.66, height - textHeight * scale - gap * 2);
  const limit = Math.max(6, Math.floor((width - 40) / (21 * scale)));

  return (
    <View style={styles.scene}>
      {artHeight >= 48 ? <Landscape palette={palette} width={width} height={artHeight} /> : null}
      <View style={styles.heading}>
        {label ? (
          <View style={styles.label}>
            <View style={[styles.rule, { backgroundColor: palette.accent }]} />
            <AppText
              variant="footnote"
              maxFontSizeMultiplier={1.3}
              numberOfLines={1}
              style={{ color: palette.accent, letterSpacing: 1.4 }}
            >
              {label}
            </AppText>
            <View style={[styles.rule, { backgroundColor: palette.accent }]} />
          </View>
        ) : null}
        <AppText
          accessibilityRole="header"
          variant={compact ? 'title2' : 'title1'}
          numberOfLines={titleLines}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          maxFontSizeMultiplier={1.3}
          style={[styles.title, { color: palette.text }]}
        >
          {heading.title}
        </AppText>
      </View>
      {showAuthor ? (
        <AppText
          variant="subheadline"
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          style={{ color: palette.mutedText, marginTop: gap, paddingHorizontal: 20 }}
        >
          {author}
        </AppText>
      ) : null}
      {speech && preview ? (
        <View style={{ width: '100%', marginTop: gap }}>
          <SpokenLines
            {...speech}
            key={chapterIndex + ':' + preview.blockIndex + ':' + (preview.startOffset ?? 0)}
            context={context}
            limit={limit}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scene: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  heading: { width: '100%', alignItems: 'center', gap: 5, paddingHorizontal: 20 },
  label: { flexDirection: 'row', gap: 10, alignItems: 'center', maxWidth: '100%' },
  rule: { height: StyleSheet.hairlineWidth, width: 24 },
  title: { textAlign: 'center', letterSpacing: 1.2 },
  lines: { paddingHorizontal: 18, gap: 3 },
  adjacent: { textAlign: 'center', fontSize: 15, lineHeight: 24 },
  spoken: {
    textAlign: 'center',
    fontSize: 20,
    lineHeight: 30,
    fontWeight: '600',
    letterSpacing: 0.35,
  },
});
