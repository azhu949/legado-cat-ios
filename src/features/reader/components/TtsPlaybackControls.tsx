import {
  AudioLines,
  CirclePause,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import {
  ReaderPanelSlider,
  type ReaderPanelColors,
} from '@/features/reader/components/ReaderSettingsControls';
import { SPEECH_RATE_RANGE } from '@/stores/readerSettingsStore';
import { useAppTheme } from '@/theme';
import type { ReaderPalette } from '@/theme/readerTheme';

export interface TtsPlaybackProps {
  palette: ReaderPalette;
  paused: boolean;
  index: number;
  total: number;
  rate: number;
  engineLabel: string;
  onToggle: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onRateChange: (rate: number) => void;
  onOpenSettings: () => void;
  onStop: () => void;
}

export function formatSpeechRate(rate: number) {
  return `${Number(rate.toFixed(2))}×`;
}

export function TtsStatus({ paused, colors }: { paused: boolean; colors: ReaderPanelColors }) {
  const Icon = paused ? CirclePause : AudioLines;
  return (
    <View style={styles.status}>
      <Icon size={18} strokeWidth={2.3} color={paused ? colors.text : colors.accent} />
      <AppText
        variant="footnote"
        numberOfLines={1}
        style={{ color: colors.text, fontWeight: '600' }}
      >
        {paused ? '已暂停' : '朗读中'}
      </AppText>
    </View>
  );
}

/** 两个播放器共用段落队列的边界与按钮顺序。 */
export function TtsTransport({
  palette,
  paused,
  index,
  total,
  onPrevious,
  onToggle,
  onNext,
  compact = false,
}: Pick<
  TtsPlaybackProps,
  'palette' | 'paused' | 'index' | 'total' | 'onPrevious' | 'onToggle' | 'onNext'
> & { compact?: boolean }) {
  const { colors } = useAppTheme();
  const PlayIcon = paused ? Play : Pause;
  const skipSize = compact ? 18 : 25;
  const playSize = compact ? 44 : 68;
  const first = index <= 0;
  const last = index >= total - 1;

  return (
    <View style={[styles.transport, { gap: compact ? 4 : 26 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="朗读上一段"
        disabled={first}
        accessibilityState={{ disabled: first }}
        onPress={onPrevious}
        style={({ pressed }) => [styles.skip, first && styles.disabled, pressed && styles.pressed]}
      >
        <SkipBack size={skipSize} color={palette.text} fill={palette.text} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={paused ? '继续朗读' : '暂停朗读'}
        onPress={onToggle}
        style={({ pressed }) => [
          styles.play,
          { width: playSize, height: playSize, backgroundColor: colors.accent },
          pressed && styles.pressed,
        ]}
      >
        <PlayIcon
          size={compact ? 20 : 30}
          color={colors.onAccent}
          fill={colors.onAccent}
          style={paused ? styles.playOffset : undefined}
        />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="朗读下一段"
        disabled={last}
        accessibilityState={{ disabled: last }}
        onPress={onNext}
        style={({ pressed }) => [styles.skip, last && styles.disabled, pressed && styles.pressed]}
      >
        <SkipForward size={skipSize} color={palette.text} fill={palette.text} />
      </Pressable>
    </View>
  );
}

export function TtsStopButton({ color, onStop }: { color: string; onStop: () => void }) {
  return (
    <Pressable
      onPress={onStop}
      accessibilityRole="button"
      accessibilityLabel="停止朗读"
      style={({ pressed }) => [styles.stop, pressed && styles.pressed]}
    >
      <Square size={12} color={color} fill={color} />
      <AppText variant="footnote" numberOfLines={1} style={{ color, fontWeight: '500' }}>
        停止
      </AppText>
    </Pressable>
  );
}

/** 只有拖动期间展示预览值，松手后始终跟随阅读页的实际语速。 */
export function TtsRateControl({
  colors,
  rate,
  onRateChange,
}: Pick<TtsPlaybackProps, 'rate' | 'onRateChange'> & { colors: ReaderPanelColors }) {
  const [preview, setPreview] = useState<number | null>(null);
  const value = preview ?? rate;
  return (
    <View style={styles.rate}>
      <AppText variant="footnote" style={{ color: colors.text }}>
        语速
      </AppText>
      <ReaderPanelSlider
        colors={colors}
        value={value}
        {...SPEECH_RATE_RANGE}
        accessibilityLabel="朗读语速"
        onPreview={setPreview}
        onCommit={(next) => {
          setPreview(null);
          onRateChange(next);
        }}
      />
      <AppText variant="footnote" numberOfLines={1} style={[styles.value, { color: colors.text }]}>
        {formatSpeechRate(value)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  status: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  transport: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  skip: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  play: { alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
  playOffset: { marginLeft: 2 },
  stop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minWidth: 48,
    minHeight: 44,
  },
  rate: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, flex: 1 },
  value: { minWidth: 44, textAlign: 'right', fontVariant: ['tabular-nums'], fontWeight: '600' },
  disabled: { opacity: 0.28 },
  pressed: { opacity: 0.55 },
});
