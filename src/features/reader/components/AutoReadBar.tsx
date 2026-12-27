import { CirclePause, Pause, Play, Square, Timer } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { ReaderPlaybackBar } from '@/features/reader/components/ReaderPlaybackBar';
import {
  ReaderPanelSlider,
  type ReaderPanelColors,
  useReaderPanelColors,
} from '@/features/reader/components/ReaderSettingsControls';
import {
  AUTO_READ_MODE_LABELS,
  AUTO_READ_SECONDS_RANGE,
  READER_MODE_LABELS,
  type ResolvedAutoReadMode,
} from '@/stores/readerSettingsStore';
import { useAppTheme } from '@/theme';
import type { ReaderPalette } from '@/theme/readerTheme';

interface AutoReadBarProps {
  palette: ReaderPalette;
  mode: ResolvedAutoReadMode;
  seconds: number;
  paused: boolean;
  onSecondsChange: (seconds: number) => void;
  onOpenSettings: () => void;
  onTogglePause: () => void;
  onStop: () => void;
  renderTools: () => ReactNode;
}

/** 滑动时只预览，松手后才重设自动阅读计时。 */
function IntervalControl({
  colors,
  mode,
  seconds,
  onSecondsChange,
}: Pick<AutoReadBarProps, 'mode' | 'seconds' | 'onSecondsChange'> & { colors: ReaderPanelColors }) {
  const [preview, setPreview] = useState<number | null>(null);
  const scrolling = mode === 'scroll';
  return (
    <View style={styles.interval}>
      <AppText variant="footnote" style={{ color: colors.text }}>
        {scrolling ? '滚动一屏' : '翻页间隔'}
      </AppText>
      <ReaderPanelSlider
        colors={colors}
        value={preview ?? seconds}
        {...AUTO_READ_SECONDS_RANGE}
        accessibilityLabel={scrolling ? '滚动一屏用时（秒）' : '自动翻页间隔（秒）'}
        onPreview={setPreview}
        onCommit={(next) => {
          setPreview(null);
          onSecondsChange(next);
        }}
      />
      <AppText variant="footnote" numberOfLines={1} style={[styles.value, { color: colors.text }]}>
        {preview ?? seconds} 秒
      </AppText>
    </View>
  );
}

export function AutoReadBar(props: AutoReadBarProps) {
  const { palette, mode, seconds, paused, onSecondsChange, onTogglePause, onStop } = props;
  const colors = useReaderPanelColors(palette);
  const { colors: theme } = useAppTheme();
  const { min, max, step } = AUTO_READ_SECONDS_RANGE;
  const PlayIcon = paused ? Play : Pause;
  const StatusIcon = paused ? CirclePause : Timer;
  const speed = `${seconds} 秒/${mode === 'scroll' ? '屏' : '页'}`;

  return (
    <ReaderPlaybackBar
      colors={colors}
      renderTools={props.renderTools}
      transport={
        <View style={styles.transport}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="自动阅读减速"
            disabled={seconds >= max}
            accessibilityState={{ disabled: seconds >= max }}
            onPress={() => onSecondsChange(seconds + step)}
            style={({ pressed }) => [
              styles.action,
              seconds >= max && styles.disabled,
              pressed && styles.pressed,
            ]}
          >
            <AppText variant="footnote" style={{ color: colors.text }}>
              减速
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={paused ? '继续自动阅读' : '暂停自动阅读'}
            onPress={onTogglePause}
            style={({ pressed }) => [
              styles.action,
              styles.play,
              { backgroundColor: colors.accent },
              pressed && styles.pressed,
            ]}
          >
            <PlayIcon size={20} color={theme.onAccent} fill={theme.onAccent} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="自动阅读加速"
            disabled={seconds <= min}
            accessibilityState={{ disabled: seconds <= min }}
            onPress={() => onSecondsChange(seconds - step)}
            style={({ pressed }) => [
              styles.action,
              seconds <= min && styles.disabled,
              pressed && styles.pressed,
            ]}
          >
            <AppText variant="footnote" style={{ color: colors.text }}>
              加速
            </AppText>
          </Pressable>
        </View>
      }
      stop={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="停止自动阅读"
          onPress={onStop}
          style={({ pressed }) => [styles.action, styles.stop, pressed && styles.pressed]}
        >
          <Square size={12} color={colors.text} fill={colors.text} />
          <AppText variant="footnote" style={{ color: colors.text }}>
            停止
          </AppText>
        </Pressable>
      }
      speed={{
        label: `调整自动阅读速度，当前 ${speed}`,
        value: speed,
        control: (
          <IntervalControl
            colors={colors}
            mode={mode}
            seconds={seconds}
            onSecondsChange={onSecondsChange}
          />
        ),
      }}
      settingsLabel="打开自动阅读设置"
      onOpenSettings={props.onOpenSettings}
    >
      <View style={styles.status}>
        <StatusIcon size={18} strokeWidth={2.3} color={paused ? colors.text : colors.accent} />
        <AppText
          variant="footnote"
          numberOfLines={1}
          style={{ color: colors.text, fontWeight: '600' }}
        >
          {paused ? '已暂停' : '自动阅读中'}
        </AppText>
      </View>
      <AppText variant="caption1" numberOfLines={1} style={{ color: colors.secondary }}>
        {mode === 'direct' ? AUTO_READ_MODE_LABELS.direct : READER_MODE_LABELS[mode]}
      </AppText>
    </ReaderPlaybackBar>
  );
}

const styles = StyleSheet.create({
  transport: { flexDirection: 'row', alignItems: 'center' },
  interval: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  value: { minWidth: 40, textAlign: 'right', fontVariant: ['tabular-nums'], fontWeight: '600' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  action: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  play: { borderRadius: 22, marginHorizontal: 4 },
  stop: { flexDirection: 'row', gap: 5, minWidth: 48 },
  pressed: { opacity: 0.55 },
  disabled: { opacity: 0.28 },
});
