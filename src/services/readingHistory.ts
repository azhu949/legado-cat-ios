import {
  createRepositories,
  getDatabase,
  type ReadingHistoryEntry,
  type ReadingHistoryQuery,
  type ReadingHistorySummary,
} from '@/database';
import { toAppError } from '@/utils/errors';

/**
 * 阅读历史服务。
 *
 * 记录写入由阅读器的 saveReadingProgress 统一完成（每本书一条，累加前台阅读时长）；
 * 页面通过这里读取列表和概览、删除选中记录或清空全部记录。
 */

export type { ReadingHistoryEntry, ReadingHistoryQuery, ReadingHistorySummary };

const DEFAULT_HISTORY_LIMIT = 200;

export async function loadReadingHistory(
  limit: number = DEFAULT_HISTORY_LIMIT,
  query?: ReadingHistoryQuery,
): Promise<ReadingHistoryEntry[]> {
  try {
    const db = await getDatabase();
    const repositories = createRepositories(db);
    return await repositories.history.list(limit, query);
  } catch (error) {
    throw toAppError(error, 'DATABASE_QUERY_FAILED', '读取阅读历史失败');
  }
}

export async function loadReadingHistorySummary(keyword: string): Promise<ReadingHistorySummary> {
  try {
    const db = await getDatabase();
    return await createRepositories(db).history.summary(keyword);
  } catch (error) {
    throw toAppError(error, 'DATABASE_QUERY_FAILED', '读取阅读统计失败');
  }
}

export async function removeReadingHistory(bookIds: readonly string[]): Promise<void> {
  try {
    const db = await getDatabase();
    const { history } = createRepositories(db);
    if (bookIds.length === 1) {
      await history.removeByBook(bookIds[0]);
    } else {
      await history.removeByBooks(bookIds);
    }
  } catch (error) {
    throw toAppError(error, 'DATABASE_QUERY_FAILED', '删除阅读记录失败');
  }
}

export async function clearReadingHistory(): Promise<void> {
  try {
    const db = await getDatabase();
    const repositories = createRepositories(db);
    await repositories.history.clear();
  } catch (error) {
    throw toAppError(error, 'DATABASE_QUERY_FAILED', '清空阅读历史失败');
  }
}
