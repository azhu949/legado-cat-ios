import { Host, Picker, Text } from '@expo/ui/swift-ui';
import { frame, labelsHidden, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { formatVideoTime } from '@/features/reader/utils/videoSource';
import { SLEEP_TIMER_OPTIONS } from '@/stores/readerSettingsStore';
import type { ReaderPalette } from '@/theme';

import {
  ReaderSegmentedControl,
  SettingsGroup,
  SettingsRow,
  useReaderPanelColors,
  type ReaderPanelColors,
} from './ReaderSettingsControls';
import { ReaderSettingsSheet, useReaderSettingsPages } from './ReaderSettingsSheet';

const TIMER_SEGMENTS = [
  { value: 0, label: '关闭' },
  ...SLEEP_TIMER_OPTIONS.map((value) => ({ value, label: `${value} 分` })),
];

function isCustomDuration(minutes: number) {
  return minutes > 0 && !SLEEP_TIMER_OPTIONS.some((value) => value === minutes);
}

/** 朗读设置和自动阅读共用同一定时。自定义时长也要有对应的选中项。 */
export function sleepTimerSegments(minutes: number) {
  return isCustomDuration(minutes)
    ? [...TIMER_SEGMENTS, { value: minutes, label: `${minutes} 分` }]
    : TIMER_SEGMENTS;
}

export interface ListeningTimerProps {
  sleepMinutes: number;
  sleepUntil: number | null;
  onSleepChange: (minutes: number) => void;
}

/** 只刷新显示，按截止时间对齐秒数。真正的停止定时器由阅读页持有。 */
export function useSleepCountdown(until: number | null) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (until === null || now >= until) return;
    const timer = setTimeout(() => setNow(Date.now()), (until - now) % 1000 || 1000);
    return () => clearTimeout(timer);
  }, [now, until]);

  return until === null ? null : formatVideoTime(Math.ceil((until - now) / 1000));
}

/** 朗读设置首页保留紧凑的分段控件。 */
export function ListeningTimer({
  colors,
  sleepMinutes,
  sleepUntil,
  onSleepChange,
}: ListeningTimerProps & { colors: ReaderPanelColors }) {
  const countdown = useSleepCountdown(sleepUntil);

  return (
    <SettingsGroup
      colors={colors}
      inset={false}
      header={countdown ? `朗读定时 · 剩余 ${countdown}` : '朗读定时'}
      footer="到时停止朗读和自动阅读。"
    >
      <ReaderSegmentedControl
        colors={colors}
        options={sleepTimerSegments(sleepMinutes)}
        value={sleepMinutes}
        onChange={onSleepChange}
        accessibilityLabel="朗读定时"
      />
    </SettingsGroup>
  );
}

function CancelTimerRow({
  colors,
  until,
  onCancel,
}: {
  colors: ReaderPanelColors;
  until: number;
  onCancel: () => void;
}) {
  const countdown = useSleepCountdown(until);
  return (
    <SettingsRow
      colors={colors}
      label="取消定时"
      value={`剩余 ${countdown}`}
      tone="accent"
      onPress={onCancel}
    />
  );
}

function durationLabel(total: number) {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (!hours) return `${minutes} 分钟`;
  return minutes ? `${hours} 小时 ${minutes} 分钟` : `${hours} 小时`;
}

function DurationWheel({
  colors,
  unit,
  value,
  onChange,
}: {
  colors: ReaderPanelColors;
  unit: '小时' | '分钟';
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <Host
      matchContents={{ vertical: true }}
      ignoreSafeArea="container"
      colorScheme={colors.dark ? 'dark' : 'light'}
      style={{ flex: 1, overflow: 'hidden' }}
    >
      <Picker
        label={unit}
        selection={value}
        onSelectionChange={onChange}
        modifiers={[pickerStyle('wheel'), labelsHidden(), frame({ maxWidth: Infinity })]}
      >
        {Array.from({ length: unit === '小时' ? 24 : 60 }, (_, index) => (
          <Text key={index} modifiers={[tag(index)]}>{`${index} ${unit}`}</Text>
        ))}
      </Picker>
    </Host>
  );
}

/** 编辑期间原定时继续走，只有确认才替换截止时间。 */
function CustomDuration({
  colors,
  sleepMinutes,
  onConfirm,
}: {
  colors: ReaderPanelColors;
  sleepMinutes: number;
  onConfirm: (minutes: number) => void;
}) {
  const initial = sleepMinutes || 30;
  const [hours, setHours] = useState(Math.floor(initial / 60));
  const [minutes, setMinutes] = useState(initial % 60);
  const total = hours * 60 + minutes;

  return (
    <SettingsGroup colors={colors}>
      <View style={{ flexDirection: 'row' }}>
        <DurationWheel colors={colors} unit="小时" value={hours} onChange={setHours} />
        <DurationWheel colors={colors} unit="分钟" value={minutes} onChange={setMinutes} />
      </View>
      <SettingsRow
        colors={colors}
        label={sleepMinutes ? '重新计时' : '开始计时'}
        value={total ? durationLabel(total) : '至少 1 分钟'}
        tone="accent"
        disabled={!total}
        onPress={() => onConfirm(total)}
      />
    </SettingsGroup>
  );
}

export function ListeningTimerSheet({
  mode,
  palette,
  sleepMinutes,
  sleepUntil,
  onSleepChange,
  onDismiss,
}: ListeningTimerProps & {
  mode: 'audio' | 'tts';
  palette: ReaderPalette;
  onDismiss: () => void;
}) {
  const colors = useReaderPanelColors(palette, 'tts');
  const [visible, setVisible] = useState(true);
  const { page, pushPage, navigation } = useReaderSettingsPages<'timer' | 'custom'>(
    visible,
    'timer',
  );
  const audio = mode === 'audio';
  const custom = page === 'custom';
  const customSelected = isCustomDuration(sleepMinutes);

  return (
    <ReaderSettingsSheet
      presentation="native"
      visible={visible}
      palette={palette}
      colors={colors}
      title={custom ? '自定义时长' : audio ? '听书定时' : '朗读定时'}
      closeLabel="关闭定时设置"
      compactHeight={custom ? 352 : sleepUntil === null ? 288 : 332}
      pageKey={page}
      layout="sections"
      navigation={navigation}
      onClose={() => setVisible(false)}
      onDismiss={onDismiss}
    >
      {custom ? (
        <CustomDuration
          colors={colors}
          sleepMinutes={sleepMinutes}
          onConfirm={(minutes) => {
            onSleepChange(minutes);
            navigation.onBack?.();
          }}
        />
      ) : (
        <SettingsGroup
          colors={colors}
          footer={audio ? '到时暂停播放。' : '到时停止朗读和自动阅读。'}
        >
          {SLEEP_TIMER_OPTIONS.map((minutes) => {
            const selected = sleepMinutes === minutes;
            return (
              <SettingsRow
                key={minutes}
                colors={colors}
                label={`${minutes} 分钟`}
                checked={selected}
                value={selected ? '重新计时' : undefined}
                onPress={() => onSleepChange(minutes)}
              />
            );
          })}
          <SettingsRow
            colors={colors}
            label="自定义时长"
            checked={customSelected}
            value={customSelected ? durationLabel(sleepMinutes) : undefined}
            chevron
            onPress={() => pushPage('custom')}
          />
          {sleepUntil !== null ? (
            <CancelTimerRow
              key={sleepUntil}
              colors={colors}
              until={sleepUntil}
              onCancel={() => onSleepChange(0)}
            />
          ) : null}
        </SettingsGroup>
      )}
    </ReaderSettingsSheet>
  );
}
