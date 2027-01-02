import { useNavigationContainerRef } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { checkAndNotifyAppUpdate } from '@/features/profile/appUpdateAlerts';
import { bootstrapApp } from '@/services/appBootstrap';
import { runStartupBookshelfUpdate } from '@/services/bookshelfUpdate';
import { useAppStore } from '@/stores/appStore';
import { logger } from '@/utils/logger';

/**
 * 驱动启动流程。切到后台或根布局卸载后不再触发本轮的更新提示。
 */
export function useDatabaseBootstrap() {
  const navigation = useNavigationContainerRef();
  const status = useAppStore((state) => state.bootstrapStatus);
  const error = useAppStore((state) => state.bootstrapError);
  const startupUpdateCanceledRef = useRef(false);

  const run = useCallback(async () => {
    const shouldCancel = () => startupUpdateCanceledRef.current;
    if (!(await bootstrapApp()) || shouldCancel()) return;

    void runStartupBookshelfUpdate({ shouldCancel }).catch(() => {
      logger.warn('启动时检查书架更新失败');
    });
    void checkAndNotifyAppUpdate('startup', shouldCancel, navigation);
  }, [navigation]);

  useEffect(() => {
    startupUpdateCanceledRef.current = AppState.currentState === 'background';
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        startupUpdateCanceledRef.current = true;
      }
    });

    void run();
    return () => {
      startupUpdateCanceledRef.current = true;
      subscription.remove();
    };
  }, [run]);

  return { status, error, retry: run };
}
