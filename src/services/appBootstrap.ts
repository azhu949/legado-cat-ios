import { initializeDatabase } from '@/database';
import { useAppStore } from '@/stores/appStore';
import { useBookshelfStore } from '@/stores/bookshelfStore';
import { useNetworkSettingsStore } from '@/stores/networkSettingsStore';
import { useReaderSettingsStore } from '@/stores/readerSettingsStore';
import { hydrateThemeMode } from '@/stores/themeStore';
import { isAppError } from '@/utils/errors';
import { logger } from '@/utils/logger';
import { loadBookshelfBackgrounds, loadProfileBackgrounds } from './bookshelfBackground';
import { cleanupStartupData } from './database';
import { loadNetworkSettings } from './networkSettings';
import { loadBookshelfPreferences, loadReaderSettings } from './preferences';
import {
  DEFAULT_STARTUP_SETTINGS,
  loadStartupSettings,
  resolveStartupShelfSortKey,
} from './startupSettings';

/** 沿用各加载器已有的默认值。意外抛错时只跳过当前项，不把临时值写回用户配置。 */
async function optional<T>(name: string, load: () => Promise<T>): Promise<T | undefined> {
  try {
    return await load();
  } catch {
    logger.warn(`启动时未能读取${name}，沿用默认设置`);
    return undefined;
  }
}

async function restorePreferences() {
  const [reader, shelf, network, startup, backgrounds, profileBackgrounds] = await Promise.all([
    optional('阅读设置', loadReaderSettings),
    optional('书架偏好', loadBookshelfPreferences),
    optional('网络设置', loadNetworkSettings),
    optional('启动设置', loadStartupSettings),
    optional('书架背景', loadBookshelfBackgrounds),
    optional('个人主页背景', loadProfileBackgrounds),
    optional('主题', hydrateThemeMode),
  ]);

  if (reader) useReaderSettingsStore.setState(reader);
  useBookshelfStore.setState({
    ...shelf,
    ...(backgrounds && { backgrounds }),
    ...(profileBackgrounds && { profileBackgrounds }),
    sortKey: resolveStartupShelfSortKey(shelf ?? null, startup ?? DEFAULT_STARTUP_SETTINGS),
    sortCustomized: shelf?.sortCustomized ?? false,
  });
  if (network) useNetworkSettingsStore.setState({ settings: network, loaded: true });
}

function startupErrorMessage(error: unknown): string {
  if (isAppError(error)) {
    switch (error.code) {
      case 'DATABASE_OPEN_FAILED':
        return '无法打开本地数据库，请检查设备可用空间后重试。';
      case 'DATABASE_MIGRATION_FAILED':
        // 保留数据库版本过高时的升级指引。
        return error.message;
      case 'DATABASE_INIT_FAILED':
        return '无法完成本地数据库检查，请重试。';
    }
  }
  return '未能完成启动，请重试。';
}

/** 仅实际完成初始化的调用返回 true，避免重试、重复挂载引发并行迁移或重复更新。 */
export async function bootstrapApp(): Promise<boolean> {
  const { bootstrapStatus } = useAppStore.getState();
  if (bootstrapStatus === 'initializing' || bootstrapStatus === 'ready') return false;

  useAppStore.setState({
    bootstrapStatus: 'initializing',
    bootstrapStage: 'database',
    bootstrapError: null,
  });
  const start = Date.now();
  const attempt = bootstrapStatus === 'error' ? '重试启动' : '应用启动';
  try {
    const result = await initializeDatabase();
    const databaseReady = Date.now();
    useAppStore.setState({ bootstrapStage: 'cleanup' });
    await cleanupStartupData();
    const cleanupDone = Date.now();
    useAppStore.setState({ bootstrapStage: 'preferences' });
    await restorePreferences();

    useAppStore.setState({
      databaseInfo: { version: result.toVersion, tableCount: result.tables.length },
      bootstrapStatus: 'ready',
    });
    logger.info(
      `${attempt}完成，数据库 ${databaseReady - start}ms，清理 ${cleanupDone - databaseReady}ms，设置 ${Date.now() - cleanupDone}ms`,
    );
    return true;
  } catch (error) {
    const { bootstrapStage } = useAppStore.getState();
    const reason = isAppError(error) ? error.code : 'UNKNOWN';
    logger.error(
      `${attempt}失败，阶段 ${bootstrapStage}，耗时 ${Date.now() - start}ms，原因 ${reason}`,
    );
    useAppStore.setState({ bootstrapStatus: 'error', bootstrapError: startupErrorMessage(error) });
    return false;
  }
}
