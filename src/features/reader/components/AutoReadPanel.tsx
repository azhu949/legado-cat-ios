/**
 * 自动阅读设置面板：启停、翻页方式、翻页间隔与睡眠定时。
 *
 * 面板本身不持有自动阅读定时器，状态与倒计时都交给阅读页；
 * 关闭面板后自动阅读与睡眠定时继续生效。
 */

import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  ReaderSegmentedControl,
  SettingsGroup,
  SettingsRow,
  SettingsSegmentedRow,
  SettingsSliderRow,
  useReaderPanelColors,
  type ReaderPanelColors,
} from '@/features/reader/components/ReaderSettingsControls';
import {
  ReaderSettingsSheet,
  useReaderSettingsPages,
} from '@/features/reader/components/ReaderSettingsSheet';
import {
  AUTO_READ_MODE_LABELS,
  AUTO_READ_MODE_ORDER,
  AUTO_READ_SECONDS_RANGE,
  SLEEP_TIMER_OPTIONS,
  type AutoReadMode,
} from '@/stores/readerSettingsStore';
import type { ReaderPalette } from '@/theme/readerTheme';

interface AutoReadPanelProps {
  visible: boolean;
  palette: ReaderPalette;
  onClose: () => void;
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
}: Pick<AutoReadPanelProps, 'visible' | 'sleepMinutes' | 'sleepUntil' | 'onSleepChange'> & {
  colors: ReaderPanelColors;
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
    <SettingsSegmentedRow
      stacked
      colors={colors}
      label={sleepUntil === null ? '定时停止' : `定时停止 · 剩余 ${remainingMinutes} 分`}
      options={TIMER_SEGMENTS}
      value={sleepMinutes}
      onChange={onSleepChange}
      accessibilityLabel="定时停止自动阅读和朗读"
    />
  );
}

export function AutoReadPanel({
  visible,
  palette,
  onClose,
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
}: AutoReadPanelProps) {
  const colors = useReaderPanelColors(palette, 'tts');
  const { navigation } = useReaderSettingsPages(visible, 'autoRead');
  // 原生弹窗退场时保留最后一组操作，避免启动或退出后按钮在动画中切换。
  const [panelState, setPanelState] = useState<AutoReadPanelProps['state'] | null>(null);
  if (visible && panelState !== state) setPanelState(state);
  if (panelState === null) return null;

  const paused = panelState === 'paused';
  const intervalLabel = scrolling ? '滚动一屏' : '翻页间隔';

  return (
    <ReaderSettingsSheet
      visible={visible}
      palette={palette}
      colors={colors}
      presentation="native"
      title="自动阅读"
      closeLabel="关闭自动阅读设置"
      onClose={onClose}
      onDismiss={() => setPanelState(null)}
      pageKey="autoRead"
      layout="sections"
      navigation={navigation}
      sectionBar={
        <ReaderSegmentedControl
          colors={colors}
          options={MODE_SEGMENTS}
          value={mode}
          onChange={onModeChange}
          accessibilityLabel="自动阅读方式"
        />
      }
    >
      <SettingsGroup colors={colors}>
        <SettingsSliderRow
          colors={colors}
          label={intervalLabel}
          valueText={`${seconds} 秒`}
          accessibilityLabel={`${intervalLabel}（秒）`}
          value={seconds}
          {...AUTO_READ_SECONDS_RANGE}
          onPreview={onSecondsChange}
          onCommit={onSecondsChange}
        />
        <AutoReadSleepTimer
          key={sleepUntil}
          visible={visible}
          colors={colors}
          sleepMinutes={sleepMinutes}
          sleepUntil={sleepUntil}
          onSleepChange={onSleepChange}
        />
      </SettingsGroup>

      {panelState === 'off' ? (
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
        <View style={styles.actions}>
          <View style={styles.action}>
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
          <View style={styles.action}>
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
    </ReaderSettingsSheet>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  action: {
    flexGrow: 1,
  },
});
