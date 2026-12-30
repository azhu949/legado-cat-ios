import type { Migration } from './types';

/** 旧书不从简介回填，收到对应的详情字段后再保存。 */
export const bookSourceDetailsMigration: Migration = {
  version: 17,
  name: 'book_source_details',
  statements: [],
  async apply(db) {
    const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(books)');
    const existing = new Set(columns.map((column) => column.name));
    for (const column of ['source_summary', 'serial_status', 'source_update_time']) {
      if (!existing.has(column)) {
        await db.execAsync('ALTER TABLE books ADD COLUMN ' + column + ' TEXT');
      }
    }
  },
};

/** 已运行过版本 17 的安装也要补上标记，NULL 表示尚未核实的旧书。 */
export const bookIntroEditedMigration: Migration = {
  version: 18,
  name: 'book_intro_edited',
  statements: [],
  async apply(db) {
    const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(books)');
    if (!columns.some((column) => column.name === 'intro_edited')) {
      await db.execAsync('ALTER TABLE books ADD COLUMN intro_edited INTEGER');
    }
  },
};
