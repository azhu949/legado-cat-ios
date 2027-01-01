import { useNavigationContainerRef } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { checkAndNotifyAppUpdate } from '@/features/profile/appUpdateAlerts';
import { loadBookshelfBackgrounds, loadProfileBackgrounds } from '@/services/bookshelfBackground';
import { runStartupBookshelfUpdate } from '@/services/bookshelfUpdate';
import { bootstrapDatabase } from '@/services/database';
import { loadNetworkSettings } from '@/services/networkSettings';
import { loadBookshelfPreferences, loadReaderSettings } from '@/services/preferences';
import { loadStartupSettings, resolveStartupShelfSortKey } from '@/services/startupSettings';
import { useAppStore } from '@/stores/appStore';
import { useBookshelfStore } from '@/stores/bookshelfStore';
import { useNetworkSettingsStore } from '@/stores/networkSettingsStore';
import { useReaderSettingsStore } from '@/stores/readerSettingsStore';
import { hydrateThemeMode } from '@/stores/themeStore';
import { getErrorMessage } from '@/utils/errors';

/**
 * 驱动数据库初始化，并把状态写入 appStore 供全局读取。
 */
export function useDatabaseBootstrap() {
  const navigation = useNavigationContainerRef();
  const status = useAppStore((state) => state.bootstrapStatus);
  const error = useAppStore((state) => state.bootstrapError);
  const setStatus = useAppStore((state) => state.setBootstrapStatus);
  const setError = useAppStore((state) => state.setBootstrapError);
  const setDatabaseInfo = useAppStore((state) => state.setDatabaseInfo);
  const startedRef = useRef(false);
  const startupUpdateCanceledRef = useRef(false);

  const run = useCallback(async () => {
    setStatus('initializing');
    setError(null);

    try {
      const result = await bootstrapDatabase();
      const [
        readerSettings,
        shelfPreferences,
        networkSettings,
        startupSettings,
        backgrounds,
        profileBackgrounds,
      ] = await Promise.all([
        loadReaderSettings(),
        loadBookshelfPreferences(),
        // 预热网络设置：书源请求与脚本里的 java.getWebViewUA() 都读这份内存副本
        loadNetworkSettings(),
        // 预热启动行为设置：根路径重定向在启动阶段就要决定进入哪个 Tab
        loadStartupSettings(),
        loadBookshelfBackgrounds(),
        loadProfileBackgrounds(),
        hydrateThemeMode(),
      ]);

      if (readerSettings) {
        useReaderSettingsStore.setState(readerSettings);
      }

      const initialSortKey = resolveStartupShelfSortKey(shelfPreferences, startupSettings);

      useBookshelfStore.setState({
        ...(shelfPreferences ?? {}),
        backgrounds,
        profileBackgrounds,
        sortKey: initialSortKey,
        sortCustomized: shelfPreferences?.sortCustomized ?? false,
      });

      useNetworkSettingsStore.setState({ settings: networkSettings, loaded: true });

      setDatabaseInfo({ version: result.toVersion, tableCount: result.tables.length });
      setStatus('ready');

      // 两种启动检查各自读取开关，切到后台后不再弹出更新提示。
      startupUpdateCanceledRef.current = false;
      const shouldCancel = () => startupUpdateCanceledRef.current;
      void runStartupBookshelfUpdate({ shouldCancel });
      void checkAndNotifyAppUpdate('startup', shouldCancel, navigation);
    } catch (unknownError) {
      setError(getErrorMessage(unknownError));
      setStatus('error');
    }
  }, [navigation, setDatabaseInfo, setError, setStatus]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        startupUpdateCanceledRef.current = true;
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (startedRef.current) {
      return;
    }

    startedRef.current = true;
    void run();
  }, [run]);

  return { status, error, retry: run };
}
