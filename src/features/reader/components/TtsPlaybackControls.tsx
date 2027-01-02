import { SymbolView } from 'expo-symbols';
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { RateSlider } from '@/features/reader/components/RateSlider';
import type { SpeechPlaybackTimeline, SpeechPosition } from '@/features/reader/tts/speechTimeline';
import type { ReaderTtsParagraph } from '@/features/reader/tts/useReaderTts';
import { SPEECH_SAMPLE_MS, useSpeechProgress } from '@/features/reader/tts/useSpeechProgress';
import { formatVideoTime as formatTime } from '@/features/reader/utils/videoSource';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { withReaderColorAlpha, type ReaderPalette } from '@/theme';

export interface TtsPlaybackProps {
  palette: ReaderPalette;
  timeline: SpeechPlaybackTimeline;
  paragraphs: readonly ReaderTtsParagraph[];
  paragraph: ReaderTtsParagraph | null;
  rate: number;
  paused: boolean;
  switching: boolean;
  chapterIndex: number;
  chapterCount: number;
  onToggle: () => void;
  onChapter: (index: number) => void;
  onSeek: (target: SpeechPosition) => void;
  onClose: () => void;
}

const jumpSeconds = 15;

// 整行共用一条原生动画，波峰从左向右传递。指针和已读颜色只跟随章节时钟。
function WaveTrack({
  width,
  center,
  time,
  playing,
  palette,
}: {
  width: number;
  center: number;
  time: number;
  playing: boolean;
  palette: ReaderPalette;
}) {
  const reduceMotion = useReduceMotion();
  const count = Math.floor(width / 4);
  const animate = playing && !reduceMotion && count > 0;
  const [head] = useState(() => new Animated.Value(center));
  const [phase] = useState(() => new Animated.Value(0));
  const previous = useRef({ width, center, time, animate });

  useEffect(() => {
    const last = previous.current;
    previous.current = { width, center, time, animate };
    // 拖动、快进、换向和转屏直接对齐，只有连续播放才补间。
    if (
      !animate ||
      !last.animate ||
      width !== last.width ||
      center <= last.center ||
      time <= last.time ||
      time - last.time > 1
    ) {
      head.setValue(center);
      return;
    }
    const movement = Animated.timing(head, {
      toValue: center,
      duration: SPEECH_SAMPLE_MS,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    movement.start();
    return () => movement.stop();
  }, [animate, center, head, time, width]);

  useEffect(() => {
    if (!animate) return;
    phase.setValue(0);
    const wave = Animated.loop(
      Animated.timing(phase, {
        toValue: 1,
        duration: 1440,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      }),
    );
    wave.start();
    return () => wave.stop();
  }, [animate, phase]);

  const scales = useMemo(() => {
    // 相邻柱错开一拍，首尾取同一高度。不同宽度的轨道复用这组插值。
    const profile = [
      1, 1.2, 1.38, 1.34, 1.16, 0.94, 0.72, 0.6, 0.7, 0.88, 1.08, 1.23, 1.14, 0.92, 0.76, 0.84,
    ];
    const steps = profile.length;
    const inputRange = Array.from({ length: steps + 1 }, (_, i) => i / steps);
    return profile.map((_, offset) =>
      phase.interpolate({
        inputRange,
        outputRange: inputRange.map((_, i) => profile[(i + steps - offset) % steps]),
      }),
    );
  }, [phase]);

  const played = width > 0 ? Math.round((center / width) * count) : 0;
  const remaining = withReaderColorAlpha(palette.text, 0.29);
  // 指针在两根柱之间移动时复用整行，避免每次时钟采样都重建动画视图。
  const bars = useMemo(
    () =>
      Array.from({ length: count }, (_, index) => {
        const height =
          8 + Math.round(14 * Math.abs(Math.sin(index * 1.9) * Math.cos(index * 0.24)));
        const backgroundColor = index < played ? palette.accent : remaining;
        const scaleY = scales[index % scales.length];
        return animate ? (
          <Animated.View
            key={index}
            style={[styles.bar, { height, backgroundColor, transform: [{ scaleY }] }]}
          />
        ) : (
          <View key={index} style={[styles.bar, { height, backgroundColor }]} />
        );
      }),
    [animate, count, palette.accent, played, remaining, scales],
  );

  return (
    <View style={styles.wave}>
      {bars}
      <Animated.View
        style={[
          styles.needle,
          { backgroundColor: palette.accent, transform: [{ translateX: animate ? head : center }] },
        ]}
      />
    </View>
  );
}

/** 整章时间轴独立于从选区、当前页或段中开始的朗读队列。 */
function ChapterTime({ timeline, paragraph, paused, palette, onSeek }: TtsPlaybackProps) {
  const { position, refresh } = useSpeechProgress(timeline, paragraph, paused);
  return (
    <PlaybackProgress
      palette={palette}
      playing={!paused && position.playing && position.duration > 0}
      currentTime={position.currentTime}
      duration={Math.max(1, Math.ceil(position.duration))}
      estimated
      onSeek={(seconds) => {
        const target = timeline.locate(seconds);
        if (target) {
          onSeek(target);
          refresh();
        }
      }}
    />
  );
}

/** 朗读使用估算时长，书源音频直接使用播放器的时间。拖动只预览，松手才跳转。 */
export function PlaybackProgress({
  palette,
  currentTime,
  duration,
  playing,
  estimated = false,
  buffering = false,
  onSeek,
}: {
  palette: ReaderPalette;
  currentTime: number;
  duration: number;
  playing: boolean;
  estimated?: boolean;
  buffering?: boolean;
  onSeek: (seconds: number) => void;
}) {
  const [preview, setPreview] = useState<number | null>(null);
  const time = preview ?? Math.min(currentTime, duration);

  return (
    <View>
      <View style={styles.row}>
        <RateSlider
          min={0}
          max={Math.ceil(duration)}
          step={1}
          value={time}
          thumbSize={2}
          accent={palette.accent}
          trackColor={palette.separator}
          renderTrack={(width, center) => (
            <WaveTrack
              width={width}
              center={center}
              time={time}
              playing={playing && !buffering && preview === null}
              palette={palette}
            />
          )}
          accessibilityLabel={estimated ? '本章朗读进度，单位秒' : '音频播放进度，单位秒'}
          onPreview={(seconds) => setPreview(Math.min(seconds, duration))}
          onCommit={(seconds) => {
            setPreview(null);
            onSeek(Math.min(seconds, duration));
          }}
        />
      </View>
      <View style={[styles.row, styles.times]}>
        <AppText
          variant="caption1"
          maxFontSizeMultiplier={1.3}
          style={[styles.numeric, { color: palette.text }]}
        >
          {formatTime(time)}
        </AppText>
        {buffering ? (
          <AppText
            variant="caption1"
            maxFontSizeMultiplier={1.3}
            accessibilityLiveRegion="polite"
            style={{ color: palette.mutedText }}
          >
            正在缓冲
          </AppText>
        ) : null}
        <AppText
          variant="caption1"
          maxFontSizeMultiplier={1.3}
          style={[styles.numeric, { color: palette.mutedText }]}
        >
          {estimated ? '约 ' : ''}
          {formatTime(duration)}
        </AppText>
      </View>
    </View>
  );
}

export function TtsPlaybackControls(props: TtsPlaybackProps & { compact: boolean }) {
  const { paused, switching, timeline, onSeek } = props;
  return (
    <PlaybackControls
      {...props}
      canPlay={!switching}
      canSeek={!switching}
      toggleLabel={paused ? '继续朗读' : '暂停朗读'}
      onJump={(seconds) => {
        const target = timeline.locate(timeline.read().currentTime + seconds);
        if (target) onSeek(target);
      }}
    >
      {switching ? (
        <View style={styles.loading}>
          <ActivityIndicator color={props.palette.accent} />
        </View>
      ) : (
        <ChapterTime key={props.chapterIndex} {...props} />
      )}
    </PlaybackControls>
  );
}

interface PlaybackControlsProps extends Pick<
  TtsPlaybackProps,
  'palette' | 'paused' | 'chapterIndex' | 'chapterCount' | 'onChapter' | 'onToggle'
> {
  children: ReactNode;
  compact: boolean;
  switching?: boolean;
  canPlay: boolean;
  canSeek: boolean;
  toggleLabel: string;
  onJump: (seconds: number) => void;
}

export function PlaybackControls({
  paused,
  switching,
  chapterIndex,
  chapterCount,
  palette,
  onChapter,
  onToggle,
  compact,
  toggleLabel,
  canPlay,
  canSeek,
  onJump,
  children,
}: PlaybackControlsProps) {
  const Toggle = paused ? Play : Pause;
  const jump = (delta: -1 | 1) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={delta < 0 ? '回退 15 秒' : '前进 15 秒'}
      disabled={!canSeek}
      accessibilityState={{ disabled: !canSeek }}
      onPress={() => onJump(delta * jumpSeconds)}
      style={({ pressed }) => [styles.skip, pressed && styles.pressed, !canSeek && styles.disabled]}
    >
      <SymbolView
        name={delta < 0 ? 'gobackward.15' : 'goforward.15'}
        size={26}
        tintColor={palette.text}
      />
    </Pressable>
  );
  const skip = (delta: -1 | 1) => {
    const index = chapterIndex + delta;
    const disabled = switching || index < 0 || index >= chapterCount;
    const Icon = delta === -1 ? SkipBack : SkipForward;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={delta === -1 ? '上一章' : '下一章'}
        disabled={disabled}
        accessibilityState={{ disabled }}
        onPress={() => onChapter(index)}
        style={({ pressed }) => [
          styles.skip,
          disabled && styles.disabled,
          pressed && styles.pressed,
        ]}
      >
        <Icon size={24} color={palette.text} fill={palette.text} />
      </Pressable>
    );
  };

  return (
    <View style={{ gap: compact ? 4 : 10 }}>
      {children}
      <View style={styles.row}>
        {skip(-1)}
        {jump(-1)}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={toggleLabel}
          disabled={!canPlay}
          accessibilityState={{ disabled: !canPlay }}
          onPress={onToggle}
          style={({ pressed }) => [
            styles.play,
            compact && styles.smallPlay,
            { backgroundColor: palette.accent },
            pressed && styles.pressed,
            !canPlay && styles.disabled,
          ]}
        >
          <Toggle
            size={compact ? 26 : 30}
            color={palette.background}
            fill={palette.background}
            style={paused && { marginLeft: 3 }}
          />
        </Pressable>
        {jump(1)}
        {skip(1)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  wave: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  bar: { width: 2, borderRadius: 1 },
  needle: { position: 'absolute', left: -1, top: 6, width: 2, height: 32, borderRadius: 1 },
  times: { justifyContent: 'space-between' },
  numeric: { fontVariant: ['tabular-nums'] },
  loading: { height: 60, justifyContent: 'center' },
  skip: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  play: { width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center' },
  smallPlay: { width: 54, height: 54 },
  disabled: { opacity: 0.28 },
  pressed: { opacity: 0.55 },
});
