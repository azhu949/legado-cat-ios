import { useFocusEffect, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect } from 'react';

import { useAppStore, type BootstrapStatus } from '@/stores/appStore';

// 只遮住短暂的首屏读取。数据较多时，交给页面自己的加载提示。
const TAB_LOAD_TIMEOUT_MS = 800;

let nativeSplashHidden = false;

/** 慢启动或失败时先交给应用内反馈层，首屏就绪前仍保留这层遮挡。 */
export function hideNativeSplash() {
  if (nativeSplashHidden) return;
  nativeSplashHidden = true;
  void SplashScreen.hideAsync().catch(() => {
    nativeSplashHidden = false;
  });
}

function finishStartup() {
  const { bootstrapStatus, splashHidden } = useAppStore.getState();
  if (splashHidden || bootstrapStatus !== 'ready') return;
  useAppStore.setState({ splashHidden: true });
  hideNativeSplash();
}

function hideAfterRender() {
  const frame = requestAnimationFrame(finishStartup);
  return () => cancelAnimationFrame(frame);
}

/** 根入口和旧设置链接只做重定向。直接打开的详情页在自身渲染后结束启动。 */
export function useStartupSplash(status: BootstrapStatus) {
  const [root] = useSegments();
  const hidden = useAppStore((state) => state.splashHidden);

  useEffect(() => {
    if (hidden || status !== 'ready' || !root || root === 'settings') return;
    if (root !== '(tabs)') return hideAfterRender();

    const timer = setTimeout(finishStartup, TAB_LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [hidden, root, status]);

  return !hidden;
}

/** 只让当前选中的 Tab 在首批本地数据或错误提示已渲染后收起启动屏。 */
export function useStartupTabReady(ready: boolean) {
  const initialized = useAppStore((state) => state.bootstrapStatus === 'ready');
  useFocusEffect(
    useCallback(() => {
      if (initialized && ready && !useAppStore.getState().splashHidden) return hideAfterRender();
    }, [initialized, ready]),
  );
}
