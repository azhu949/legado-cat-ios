/**
 * 自动阅读设置面板：启停、翻页方式、翻页间隔与睡眠定时。
 *
 * 面板本身不持有自动阅读定时器，状态与倒计时都交给阅读页；
 * 关闭面板后自动阅读与睡眠定时继续生效。
 */

import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import {
  ReaderSegmentedControl,
  SettingsGroup,
  SettingsSliderRow,
  useReaderPanelColors,
} from '@/features/reader/components/ReaderSettingsControls';
import {
  ReaderSettingsSheet,
  useReaderSettingsPages,
} from '@/features/reader/components/ReaderSettingsSheet';
import {
  AUTO_READ_MODE_LABELS,
  AUTO_READ_MODE_ORDER,
  AUTO_READ_SECONDS_RANGE,
  READER_MODE_LABELS,
  SLEEP_TIMER_OPTIONS,
  type AutoReadMode,
  type ReaderMode,
} from '@/stores/readerSettingsStore';
import type { ReaderPalette } from '@/theme/readerTheme';

interface AutoReadPanelProps {
  visible: boolean;
  palette: ReaderPalette;
  bottomInset: number;
  accent: string;
  active: boolean;
  paused: boolean;
  mode: AutoReadMode;
  manualMode: ReaderMode;
  /** 翻页间隔秒数；滚动方式下表示滚完一屏的秒数 */
  seconds: number;
  /** 当前选择的睡眠定时分钟数，0 表示关闭 */
  sleepMinutes: number;
  /** 睡眠定时的截止时间戳，null 表示未开启 */
  sleepUntil: number | null;
  onToggle: () => void;
  onTogglePause: () => void;
  onModeChange: (mode: AutoReadMode) => void;
  onSecondsChange: (seconds: number) => void;
  onSleepChange: (minutes: number) => void;
  onClose: () => void;
}

const MODE_SEGMENTS = AUTO_READ_MODE_ORDER.map((value) => ({
  value,
  label: AUTO_READ_MODE_LABELS[value],
}));

const TIMER_SEGMENTS = [
  { value: 0, label: '关闭' },
  ...SLEEP_TIMER_OPTIONS.map((value) => ({ value, label: `${value} 分钟` })),
];

/** 只在面板可见且定时器开启时刷新，避免关闭面板后产生无意义的渲染。 */
function AutoReadSleepTimer({
  visible,
  colors,
  sleepMinutes,
  sleepUntil,
  onSleepChange,
}: Pick<AutoReadPanelProps, 'visible' | 'sleepMinutes' | 'sleepUntil' | 'onSleepChange'> & {
  colors: ReturnType<typeof useReaderPanelColors>;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!visible || sleepUntil === null) {
      return;
    }

    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [sleepUntil, visible]);

  const remainingMinutes =
    sleepUntil === null ? 0 : Math.max(0, Math.ceil((sleepUntil - now) / 60_000));

  return (
    <SettingsGroup
      colors={colors}
      inset={false}
      header="自动停止"
      footer={
        sleepUntil === null
          ? '到时间后会停止自动阅读与朗读。'
          : `剩余约 ${remainingMinutes} 分钟，到时间后停止自动阅读与朗读。`
      }
    >
      <ReaderSegmentedControl
        colors={colors}
        options={TIMER_SEGMENTS}
        value={sleepMinutes}
        onChange={onSleepChange}
        accessibilityLabel="自动阅读定时"
      />
    </SettingsGroup>
  );
}

export function AutoReadPanel({
  visible,
  palette,
  bottomInset,
  active,
  paused,
  mode,
  manualMode,
  seconds,
  sleepMinutes,
  sleepUntil,
  onToggle,
  onTogglePause,
  onModeChange,
  onSecondsChange,
  onSleepChange,
  onClose,
}: AutoReadPanelProps) {
  const colors = useReaderPanelColors(palette);
  const { navigation } = useReaderSettingsPages(visible, 'main');
  const playbackLabel = active ? (paused ? '继续' : '暂停') : '开始自动阅读';
  const scrolling = (mode === 'follow' ? manualMode : mode) === 'scroll';
  const modeDescription =
    mode === 'follow'
      ? `跟随手动阅读设置，当前为${READER_MODE_LABELS[manualMode]}。`
      : `仅在自动阅读时生效，手动阅读仍为${READER_MODE_LABELS[manualMode]}。`;

  return (
    <ReaderSettingsSheet
      visible={visible}
      palette={palette}
      colors={colors}
      bottomInset={bottomInset}
      title="自动阅读"
      closeLabel="关闭自动阅读设置"
      pageKey="auto-read"
      layout="main"
      navigation={navigation}
      onClose={onClose}
    >
      <View style={styles.playbackRow}>
        <Pressable
          onPress={active ? onTogglePause : onToggle}
          accessibilityRole="button"
          accessibilityLabel={active ? `${playbackLabel}自动阅读` : playbackLabel}
          style={({ pressed }) => [
            styles.playback,
            { backgroundColor: colors.text },
            pressed && styles.pressed,
          ]}
        >
          <SymbolView
            name={active && !paused ? 'pause.fill' : 'play.fill'}
            size={16}
            tintColor={palette.background}
          />
          <AppText variant="headline" style={{ color: palette.background }}>
            {playbackLabel}
          </AppText>
        </Pressable>
        {active ? (
          <Pressable
            onPress={onToggle}
            accessibilityRole="button"
            accessibilityLabel="停止自动阅读"
            style={({ pressed }) => [
              styles.playback,
              { backgroundColor: colors.control },
              pressed && styles.pressed,
            ]}
          >
            <SymbolView name="stop.fill" size={16} tintColor={colors.danger} />
            <AppText variant="headline" style={{ color: colors.text }}>
              停止
            </AppText>
          </Pressable>
        ) : null}
      </View>

      <SettingsGroup colors={colors} header="翻页方式" footer={modeDescription} inset={false}>
        <ReaderSegmentedControl
          colors={colors}
          options={MODE_SEGMENTS}
          value={mode}
          onChange={onModeChange}
          accessibilityLabel="自动阅读方式"
        />
      </SettingsGroup>

      <SettingsGroup
        colors={colors}
        inset={false}
        header={scrolling ? '滚动速度' : '翻页间隔'}
        footer={scrolling ? '读到章末自动进入下一章。' : '翻页前显示进度，读到章末自动进入下一章。'}
      >
        <SettingsSliderRow
          colors={colors}
          label={scrolling ? '滚动一屏' : '翻页间隔'}
          value={seconds}
          valueText={`${seconds} 秒`}
          {...AUTO_READ_SECONDS_RANGE}
          onPreview={onSecondsChange}
          onCommit={onSecondsChange}
        />
      </SettingsGroup>

      <AutoReadSleepTimer
        key={sleepUntil}
        visible={visible}
        colors={colors}
        sleepMinutes={sleepMinutes}
        sleepUntil={sleepUntil}
        onSleepChange={onSleepChange}
      />
    </ReaderSettingsSheet>
  );
}

const styles = StyleSheet.create({
  playbackRow: { flexDirection: 'row', gap: 8 },
  playback: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  pressed: {
    opacity: 0.6,
  },
});
