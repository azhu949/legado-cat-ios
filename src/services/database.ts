import { logger } from '@/utils/logger';

import { discardTemporaryBooks } from './bookshelf';
import { removeLegacySampleData } from './sampleData';

/** 启动时清理上次遗留的数据。两项互不依赖，单项失败不阻断启动。 */
export async function cleanupStartupData(): Promise<void> {
  // 进程中途退出时阅读器没有机会确认，启动时回收上次遗留的试读数据。
  try {
    await discardTemporaryBooks('all');
  } catch {
    logger.warn('清理试读记录失败');
  }

  try {
    const removed = await removeLegacySampleData();
    if (removed > 0) {
      logger.info(`已清理 ${removed} 本开发期示例书籍`);
    }
  } catch {
    logger.warn('清理开发期示例数据失败');
  }
}
