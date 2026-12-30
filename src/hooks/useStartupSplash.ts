import { useFocusEffect, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect } from 'react';

import { useAppStore, type BootstrapStatus } from '@/stores/appStore';

// 只遮住短暂的首屏读取。数据较多时，交给页面自己的加载提示。
const TAB_LOAD_TIMEOUT_MS = 800;

function hideSplash() {
  if (useAppStore.getState().splashHidden) return;
  useAppStore.setState({ splashHidden: true });
  void SplashScreen.hideAsync().catch(() => {
    // 原生启动屏已关闭时无需重复处理。
  });
}

function hideAfterRender() {
  const frame = requestAnimationFrame(hideSplash);
  return () => cancelAnimationFrame(frame);
}

/** 根入口和旧设置链接只做重定向。数据库失败和直接打开的详情页自行结束启动。 */
export function useStartupSplash(status: BootstrapStatus) {
  const [root] = useSegments();
  const hidden = useAppStore((state) => state.splashHidden);

  useEffect(() => {
    if (hidden) return;
    if (status === 'error') return hideAfterRender();
    if (status !== 'ready' || !root || root === 'settings') return;
    if (root !== '(tabs)') return hideAfterRender();

    const timer = setTimeout(hideSplash, TAB_LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [hidden, root, status]);

  return !hidden;
}

/** 只让当前选中的 Tab 在首批本地数据或错误提示已渲染后收起启动屏。 */
export function useStartupTabReady(ready: boolean) {
  useFocusEffect(
    useCallback(() => {
      if (ready && !useAppStore.getState().splashHidden) return hideAfterRender();
    }, [ready]),
  );
}
