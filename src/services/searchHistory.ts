import { createRepositories, getDatabase } from '@/database';
import type { BookKindFilter } from '@/features/book/bookKind';

/**
 * 书城搜索历史与类型偏好。
 *
 * 搜索结果本身是临时的，但关键词需要在重新加载应用后保留，
 * 所以放进 app_settings，不额外建表；历史记录不设条数上限。
 */

const HISTORY_KEY = 'bookstore.searchHistory';
const KIND_KEY = 'bookstore.searchKind';
let pendingKindSave = Promise.resolve();

export async function loadSearchKind(): Promise<BookKindFilter> {
  try {
    await pendingKindSave;
    const { settings } = createRepositories(await getDatabase());
    const kind = await settings.get(KIND_KEY);
    return kind === 'text' || kind === 'audio' ? kind : 'all';
  } catch {
    return 'all';
  }
}

/** 快速切换时按选择顺序写入，清空历史不影响分类。 */
export function saveSearchKind(kind: BookKindFilter): Promise<void> {
  pendingKindSave = pendingKindSave
    .then(async () => {
      const { settings } = createRepositories(await getDatabase());
      await settings.set(KIND_KEY, kind);
    })
    .catch(() => {
      // 保存失败时仍保留当前页面的选择。
    });
  return pendingKindSave;
}

function normalize(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

export async function loadSearchHistory(): Promise<string[]> {
  try {
    const db = await getDatabase();
    const repositories = createRepositories(db);
    const value = await repositories.settings.get(HISTORY_KEY);

    if (!value) {
      return [];
    }

    return normalize(JSON.parse(value));
  } catch {
    return [];
  }
}

export async function saveSearchHistory(history: string[]): Promise<void> {
  try {
    const db = await getDatabase();
    const repositories = createRepositories(db);

    await repositories.settings.set(HISTORY_KEY, JSON.stringify(normalize(history)));
  } catch {
    // 历史记录不是关键数据，写入失败不影响搜索
  }
}
