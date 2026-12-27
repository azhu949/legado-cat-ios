import * as Brightness from 'expo-brightness';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { SYSTEM_BRIGHTNESS, useReaderSettingsStore } from '@/stores/readerSettingsStore';

function applyManualBrightness(value: number) {
  if (value > SYSTEM_BRIGHTNESS) {
    // 旧偏好可能低于当前滑杆下限，保留原有的屏幕亮度保护。
    void Brightness.setBrightnessAsync(Math.max(0.05, value)).catch(() => undefined);
  }
}

/** 只在阅读页聚焦且手动调光时接管亮度。滑动期间只保存一次接管前的亮度。 */
export function useReaderBrightness() {
  const manual = useReaderSettingsStore((state) => state.brightness > SYSTEM_BRIGHTNESS);

  useFocusEffect(
    useCallback(() => {
      if (!manual) {
        return;
      }

      let active = true;
      let release: (() => void) | undefined;

      async function start() {
        // Android 只覆盖当前窗口，iOS 需要先记下手动调节前的实际亮度。
        const original = Platform.OS === 'android' ? null : await Brightness.getBrightnessAsync();
        const current = useReaderSettingsStore.getState().brightness;
        if (!active || current === SYSTEM_BRIGHTNESS) {
          return;
        }

        applyManualBrightness(current);
        const unsubscribe = useReaderSettingsStore.subscribe((state, previous) => {
          if (state.brightness !== previous.brightness) {
            applyManualBrightness(state.brightness);
          }
        });

        release = () => {
          unsubscribe();
          const restore =
            original === null
              ? Brightness.restoreSystemBrightnessAsync()
              : Brightness.setBrightnessAsync(original);
          void restore.catch(() => undefined);
        };
      }

      void start().catch(() => undefined);
      return () => {
        active = false;
        release?.();
      };
    }, [manual]),
  );
}

/** 系统亮度只用于面板显示，不写入阅读偏好。 */
export function useSystemBrightness(enabled: boolean) {
  const [brightness, setBrightness] = useState(1);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    // 系统通知可能比首次读取更早返回，避免较旧的读数覆盖新值。
    let revision = 0;
    const refresh = () => {
      const request = ++revision;
      Brightness.getBrightnessAsync()
        .then((value) => {
          if (request === revision) {
            setBrightness(value);
          }
        })
        .catch(() => undefined);
    };

    refresh();
    const subscription =
      Platform.OS === 'ios'
        ? Brightness.addBrightnessListener(({ brightness }) => {
            revision += 1;
            setBrightness(brightness);
          })
        : Platform.OS === 'android'
          ? AppState.addEventListener('focus', refresh)
          : undefined;

    return () => {
      revision += 1;
      subscription?.remove();
    };
  }, [enabled]);

  return brightness;
}
