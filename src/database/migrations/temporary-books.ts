import type { SqlDatabase } from '../sqlite';
import type { Migration } from './types';

/** 临时阅读会话使用隐藏的 books 记录，离开阅读器后再决定是否保留。 */
async function addTemporaryBookColumn(db: SqlDatabase): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(books)');

  if (!columns.some((column) => column.name === 'is_temporary')) {
    await db.execAsync('ALTER TABLE books ADD COLUMN is_temporary INTEGER NOT NULL DEFAULT 0');
  }
}

export const temporaryBooksMigration: Migration = {
  version: 19,
  name: 'temporary_books',
  statements: [],
  apply: addTemporaryBookColumn,
};
