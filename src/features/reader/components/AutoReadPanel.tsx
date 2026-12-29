/**
 * 自动阅读设置面板：启停、翻页方式、翻页间隔与睡眠定时。
 *
 * 面板本身不持有自动阅读定时器，状态与倒计时都交给阅读页；
 * 关闭面板后自动阅读与睡眠定时继续生效。
 */

import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import {
  ReaderPanelSlider,
  ReaderSegmentedControl,
  SettingsGroup,
  SettingsRow,
  type ReaderPanelColors,
} from '@/features/reader/components/ReaderSettingsControls';
import {
  AUTO_READ_MODE_LABELS,
  AUTO_READ_MODE_ORDER,
  AUTO_READ_SECONDS_RANGE,
  SLEEP_TIMER_OPTIONS,
  type AutoReadMode,
} from '@/stores/readerSettingsStore';

export interface AutoReadSettingsContentProps {
  visible: boolean;
  colors: ReaderPanelColors;
  state: 'off' | 'running' | 'paused';
  mode: AutoReadMode;
  scrolling: boolean;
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
}

const MODE_SEGMENTS = AUTO_READ_MODE_ORDER.map((value) => ({
  value,
  label: value === 'follow' ? '跟随手动' : AUTO_READ_MODE_LABELS[value],
}));

const TIMER_SEGMENTS = [
  { value: 0, label: '关闭' },
  ...SLEEP_TIMER_OPTIONS.map((value) => ({ value, label: `${value} 分` })),
];

/** 只在面板可见且定时器开启时刷新，避免关闭面板后产生无意义的渲染。 */
function AutoReadSleepTimer({
  visible,
  colors,
  sleepMinutes,
  sleepUntil,
  onSleepChange,
}: Pick<
  AutoReadSettingsContentProps,
  'visible' | 'colors' | 'sleepMinutes' | 'sleepUntil' | 'onSleepChange'
>) {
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
    <View style={styles.row}>
      <AppText variant="callout" style={{ color: colors.text }}>
        {sleepUntil === null ? '定时停止' : `剩余 ${remainingMinutes} 分`}
      </AppText>
      <ReaderSegmentedControl
        style={styles.timer}
        colors={colors}
        options={TIMER_SEGMENTS}
        value={sleepMinutes}
        onChange={onSleepChange}
        accessibilityLabel="定时停止自动阅读和朗读"
      />
    </View>
  );
}

/** 自动阅读设置页内容。 */
export function AutoReadSettingsContent({
  visible,
  colors,
  state,
  mode,
  scrolling,
  seconds,
  sleepMinutes,
  sleepUntil,
  onToggle,
  onTogglePause,
  onModeChange,
  onSecondsChange,
  onSleepChange,
}: AutoReadSettingsContentProps) {
  const paused = state === 'paused';
  const intervalLabel = scrolling ? '滚动一屏' : '翻页间隔';

  return (
    <View style={styles.content}>
      <ReaderSegmentedControl
        colors={colors}
        options={MODE_SEGMENTS}
        value={mode}
        onChange={onModeChange}
        accessibilityLabel="自动阅读方式"
      />

      <View style={styles.row}>
        <AppText variant="callout" style={{ color: colors.text }}>
          {intervalLabel}
        </AppText>
        <ReaderPanelSlider
          colors={colors}
          accessibilityLabel={`${intervalLabel}（秒）`}
          value={seconds}
          {...AUTO_READ_SECONDS_RANGE}
          onPreview={onSecondsChange}
          onCommit={onSecondsChange}
        />
        <AppText variant="callout" style={[styles.seconds, { color: colors.secondary }]}>
          {seconds} 秒
        </AppText>
      </View>

      <AutoReadSleepTimer
        key={visible ? sleepUntil : null}
        visible={visible}
        colors={colors}
        sleepMinutes={sleepMinutes}
        sleepUntil={sleepUntil}
        onSleepChange={onSleepChange}
      />

      {state === 'off' ? (
        <SettingsGroup colors={colors}>
          <SettingsRow
            colors={colors}
            label="开始自动阅读"
            tone="accent"
            leading={<SymbolView name="play.fill" size={18} tintColor={colors.accent} />}
            onPress={onToggle}
          />
        </SettingsGroup>
      ) : (
        <View style={styles.row}>
          <View style={styles.pauseAction}>
            <SettingsGroup colors={colors}>
              <SettingsRow
                colors={colors}
                label={paused ? '继续' : '暂停'}
                accessibilityLabel={paused ? '继续自动阅读' : '暂停自动阅读'}
                leading={
                  <SymbolView
                    name={paused ? 'play.fill' : 'pause.fill'}
                    size={18}
                    tintColor={colors.accent}
                  />
                }
                tone="accent"
                onPress={onTogglePause}
              />
            </SettingsGroup>
          </View>
          <View style={styles.exitAction}>
            <SettingsGroup colors={colors}>
              <SettingsRow
                colors={colors}
                label="退出自动阅读"
                tone="danger"
                leading={<SymbolView name="stop.fill" size={18} tintColor={colors.danger} />}
                onPress={onToggle}
              />
            </SettingsGroup>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
  },
  seconds: {
    minWidth: 44,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  timer: {
    flex: 1,
  },
  pauseAction: {
    flex: 2,
  },
  exitAction: {
    flex: 3,
  },
});
