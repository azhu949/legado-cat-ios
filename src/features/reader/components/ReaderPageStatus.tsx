/**
 * 页眉左侧在章首显示书名，其余页显示章节名。页脚两端显示阅读进度和设备状态。
 * 仿真模式在 WebView 的卷纸下方显示同一份信息。
 */

import * as Battery from 'expo-battery';
import { ChevronLeft } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type { ReaderPalette } from '@/theme/readerTheme';

export const PAGE_STATUS_HEIGHT = 26;
export const PAGE_HEADER_GAP = 6;

interface PageBarProps {
  palette: ReaderPalette;
  paddingHorizontal: number;
}

interface ReaderPageFooterProps extends PageBarProps {
  progress: string;
  clock: string;
  batteryLevel: number | null;
}

function formatClock(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/** 按电量比例填充的电池图形 */
function BatteryGauge({ level, color }: { level: number; color: string }) {
  const ratio = Math.max(0, Math.min(1, level));

  return (
    <View style={styles.batteryWrap}>
      <View style={[styles.batteryBody, { borderColor: color }]}>
        <View style={[styles.batteryFill, { backgroundColor: color, width: `${ratio * 100}%` }]} />
      </View>
      <View style={[styles.batteryTip, { backgroundColor: color }]} />
    </View>
  );
}

/** 阅读模式切换时复用同一份时钟和电量订阅。 */
export function useReaderDeviceStatus(enabled: boolean) {
  const [clock, setClock] = useState(() => formatClock(new Date()));
  const [batteryLevel, setBatteryLevel] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;

    // expo-battery 在 Android 上只在电量过低/恢复这两个事件里回调，
    // 平时不会推送逐格变化，所以这里主动轮询，避免页脚一直停留在进入阅读页时的数值。
    const refreshStatus = () => {
      setClock(formatClock(new Date()));
      Battery.getBatteryLevelAsync()
        .then((level) => {
          if (active && level >= 0) {
            setBatteryLevel(level);
          }
        })
        .catch(() => undefined);
    };

    refreshStatus();
    const timer = setInterval(refreshStatus, 30_000);

    const subscription = (() => {
      try {
        return Battery.addBatteryLevelListener((event) => {
          if (event.batteryLevel >= 0) {
            setBatteryLevel(event.batteryLevel);
          }
        });
      } catch {
        return null;
      }
    })();

    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refreshStatus();
      }
    });

    return () => {
      active = false;
      clearInterval(timer);
      subscription?.remove();
      appStateSubscription.remove();
    };
  }, [enabled]);

  return { clock, batteryLevel };
}

export function ReaderPageHeader({
  title,
  palette,
  paddingHorizontal,
  onBack,
}: PageBarProps & { title: string; onBack: () => void }) {
  return (
    <View style={[styles.header, { paddingHorizontal }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="返回"
        onPress={onBack}
        hitSlop={8}
        style={({ pressed }) => [styles.back, pressed && styles.pressed]}
      >
        <ChevronLeft size={16} color={palette.mutedText} />
      </Pressable>
      <AppText
        style={[styles.headerTitle, styles.left, { color: palette.mutedText }]}
        numberOfLines={1}
      >
        {title}
      </AppText>
    </View>
  );
}

export function ReaderPageFooter({
  progress,
  palette,
  paddingHorizontal,
  clock,
  batteryLevel,
}: ReaderPageFooterProps) {
  const textStyle = [styles.text, { color: palette.mutedText }];
  const batteryLabel = batteryLevel === null ? '' : `${Math.round(batteryLevel * 100)}%`;

  return (
    <View style={[styles.footer, { paddingHorizontal }]}>
      <AppText style={[...textStyle, styles.left]} numberOfLines={1}>
        {progress}
      </AppText>
      <View style={styles.right}>
        <AppText style={textStyle} numberOfLines={1}>
          {clock}
        </AppText>
        {batteryLevel === null ? null : (
          <BatteryGauge level={batteryLevel} color={palette.mutedText} />
        )}
        {batteryLabel ? (
          <AppText style={textStyle} numberOfLines={1}>
            {batteryLabel}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    height: PAGE_STATUS_HEIGHT + PAGE_HEADER_GAP,
    paddingBottom: PAGE_HEADER_GAP,
  },
  headerTitle: {
    fontSize: 12,
    lineHeight: 18,
  },
  back: {
    width: 24,
    height: PAGE_STATUS_HEIGHT,
    marginLeft: -6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.5,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: PAGE_STATUS_HEIGHT,
    gap: 10,
  },
  text: {
    fontSize: 11,
    lineHeight: 16,
  },
  left: {
    flex: 1,
    textAlign: 'left',
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  batteryWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  batteryBody: {
    width: 18,
    height: 9,
    borderWidth: 1,
    borderRadius: 2,
    padding: 1.5,
    justifyContent: 'center',
  },
  batteryFill: {
    height: '100%',
    borderRadius: 0.5,
  },
  batteryTip: {
    width: 2,
    height: 4,
    borderRadius: 1,
    marginLeft: 1,
  },
});
