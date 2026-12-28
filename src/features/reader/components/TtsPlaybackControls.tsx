import { SymbolView } from 'expo-symbols';
import {
  BookOpenCheck,
  BookOpenText,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { RateSlider } from '@/features/reader/components/RateSlider';
import {
  createSpeechTimeline,
  type SpeechClock,
  type SpeechPosition,
} from '@/features/reader/tts/speechTimeline';
import type { ReaderTtsParagraph } from '@/features/reader/tts/useReaderTts';
import { formatVideoTime as formatTime } from '@/features/reader/utils/videoSource';
import { useAppTheme, type ReaderPalette } from '@/theme';

export interface TtsPlaybackProps {
  palette: ReaderPalette;
  clock: SpeechClock;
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

/** 只在播放页刷新时间。整章时间轴独立于从选区、当前页或段中开始的朗读队列。 */
function ChapterTime({
  clock,
  paragraphs,
  paragraph,
  rate,
  paused,
  palette,
  onSeek,
}: TtsPlaybackProps) {
  const { colors } = useAppTheme();
  const timeline = useMemo(() => createSpeechTimeline(paragraphs, rate), [paragraphs, rate]);
  const [position, setPosition] = useState(() => clock.read(timeline));
  const [preview, setPreview] = useState<number | null>(null);

  useEffect(() => {
    const update = () => setPosition(clock.read(timeline));
    const frame = requestAnimationFrame(update);
    const timer = paused ? undefined : setInterval(update, 250);
    return () => {
      cancelAnimationFrame(frame);
      if (timer) clearInterval(timer);
    };
  }, [clock, timeline, paused, paragraph]);

  const seek = (seconds: number) => {
    setPreview(null);
    const target = timeline.locate(seconds);
    if (target) onSeek(target);
  };
  const time = preview ?? position.currentTime;
  const duration = Math.max(1, Math.ceil(position.duration));

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="回退 15 秒"
        onPress={() => seek(clock.read(timeline).currentTime - jumpSeconds)}
        style={({ pressed }) => [styles.jump, pressed && styles.pressed]}
      >
        <SymbolView name="gobackward.15" size={26} tintColor={palette.text} />
      </Pressable>
      <View style={styles.timeline}>
        <View style={styles.row}>
          <RateSlider
            min={0}
            max={duration}
            step={1}
            value={time}
            accent={colors.accent}
            trackColor={palette.separator}
            accessibilityLabel="本章朗读进度，单位秒"
            onPreview={setPreview}
            onCommit={seek}
          />
        </View>
        <View style={[styles.row, styles.times]}>
          <AppText variant="caption1" style={[styles.numeric, { color: palette.text }]}>
            {formatTime(time)}
          </AppText>
          <AppText variant="caption1" style={[styles.numeric, { color: palette.mutedText }]}>
            约 {formatTime(duration)}
          </AppText>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="前进 15 秒"
        onPress={() => seek(clock.read(timeline).currentTime + jumpSeconds)}
        style={({ pressed }) => [styles.jump, pressed && styles.pressed]}
      >
        <SymbolView name="goforward.15" size={26} tintColor={palette.text} />
      </Pressable>
    </View>
  );
}

export function TtsPlaybackControls(props: TtsPlaybackProps) {
  const { paused, switching, chapterIndex, chapterCount, palette, onChapter, onToggle, onClose } =
    props;
  const { colors } = useAppTheme();
  const Toggle = paused ? Play : Pause;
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
    <View style={styles.controls}>
      {switching ? (
        <View style={styles.loading}>
          <ActivityIndicator color={palette.text} />
        </View>
      ) : (
        <ChapterTime key={chapterIndex} {...props} />
      )}
      <View style={styles.row}>
        {/* 阅读会话只能由已入库的书创建，书架状态与收藏标记无关。 */}
        <View accessible accessibilityLabel="已在书架" style={styles.side}>
          <BookOpenCheck size={22} color={palette.text} />
          <AppText
            numberOfLines={1}
            adjustsFontSizeToFit
            variant="caption1"
            style={{ color: palette.text }}
          >
            已在书架
          </AppText>
        </View>
        {skip(-1)}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={paused ? '继续朗读' : '暂停朗读'}
          disabled={switching}
          accessibilityState={{ disabled: switching }}
          onPress={onToggle}
          style={({ pressed }) => [
            styles.play,
            { backgroundColor: colors.accent },
            pressed && styles.pressed,
            switching && styles.disabled,
          ]}
        >
          <Toggle
            size={30}
            color={colors.onAccent}
            fill={colors.onAccent}
            style={paused && { marginLeft: 3 }}
          />
        </Pressable>
        {skip(1)}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="返回原文"
          onPress={onClose}
          style={({ pressed }) => [styles.side, pressed && styles.pressed]}
        >
          <BookOpenText size={22} color={palette.text} />
          <AppText variant="caption1" style={{ color: palette.text }}>
            原文
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center' },
  timeline: { flex: 1, paddingHorizontal: 6 },
  times: { justifyContent: 'space-between', paddingHorizontal: 5 },
  numeric: { fontVariant: ['tabular-nums'] },
  loading: { height: 44, justifyContent: 'center' },
  jump: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  side: { flex: 1.15, gap: 5, alignItems: 'center', justifyContent: 'center', minHeight: 50 },
  skip: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  play: { width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.28 },
  pressed: { opacity: 0.55 },
});
