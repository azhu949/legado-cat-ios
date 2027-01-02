import type { Book } from '@/domain';
import { createId } from '@/utils/id';
import type { SqlDatabase } from '../sqlite';
import type {
  ReadingHistoryRecordInput,
  ReadingHistoryRepository,
  ReadingHistorySummary,
} from './types';

interface ReadingHistoryJoinedRow {
  id: string;
  book_id: string;
  chapter_id: string | null;
  chapter_title: string | null;
  read_at: number;
  duration_seconds: number;
  book_title: string;
  book_author: string | null;
  book_cover_url: string | null;
  book_format: Book['format'];
  total_chapters: number;
}

const DEFAULT_HISTORY_LIMIT = 200;

// idx_reading_history_book 保证每本书只有一行。概览和分页必须排除同一批试读书籍。
const HISTORY_FROM = `FROM reading_history h
  INNER JOIN books b ON b.id = h.book_id AND b.is_temporary = 0`;

function historyFilter(keyword = '') {
  const term = keyword.trim();
  // 按字面匹配，包括书名中的 % 和 _。
  return term
    ? {
        condition: `instr(lower(b.title), lower(?)) > 0
          OR instr(lower(b.author), lower(?)) > 0
          OR instr(lower(h.chapter_title), lower(?)) > 0`,
        params: [term, term, term],
      }
    : { condition: '', params: [] };
}

export function createReadingHistoryRepository(db: SqlDatabase): ReadingHistoryRepository {
  return {
    async list(limit = DEFAULT_HISTORY_LIMIT, { keyword, sort, offset = 0 } = {}) {
      const { condition, params } = historyFilter(keyword);
      const order = sort === 'duration' ? 'h.duration_seconds DESC, ' : '';
      const rows = await db.getAllAsync<ReadingHistoryJoinedRow>(
        `SELECT h.id, h.book_id, h.chapter_id, h.chapter_title, h.read_at, h.duration_seconds,
                b.title AS book_title, b.author AS book_author, b.cover_url AS book_cover_url,
                b.format AS book_format, b.total_chapters
           ${HISTORY_FROM}
           ${condition ? `WHERE ${condition}` : ''}
          ORDER BY ${order}h.read_at DESC, h.id DESC
          LIMIT ? OFFSET ?`,
        [...params, Math.max(1, Math.round(limit)), Math.max(0, Math.round(offset))],
      );

      return rows.map((row) => ({
        id: row.id,
        bookId: row.book_id,
        chapterId: row.chapter_id,
        chapterTitle: row.chapter_title,
        readAt: row.read_at,
        durationSeconds: row.duration_seconds,
        bookTitle: row.book_title,
        bookAuthor: row.book_author,
        bookCoverUrl: row.book_cover_url,
        bookFormat: row.book_format,
        totalChapters: row.total_chapters,
      }));
    },

    async summary(keyword) {
      const { condition, params } = historyFilter(keyword);
      const row = await db.getFirstAsync<ReadingHistorySummary>(
        `SELECT COUNT(*) AS bookCount, COALESCE(SUM(h.duration_seconds), 0) AS durationSeconds,
                ${condition ? `COUNT(CASE WHEN ${condition} THEN 1 END)` : 'COUNT(*)'} AS matchedCount
           ${HISTORY_FROM}`,
        params,
      );
      return row ?? { bookCount: 0, durationSeconds: 0, matchedCount: 0 };
    },

    async record(input: ReadingHistoryRecordInput): Promise<void> {
      const addedSeconds = Math.max(0, Math.round(input.durationSeconds));

      await db.runAsync(
        `INSERT INTO reading_history (id, book_id, chapter_id, chapter_title, read_at, duration_seconds)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(book_id) DO UPDATE SET
           chapter_id = excluded.chapter_id,
           chapter_title = excluded.chapter_title,
           read_at = excluded.read_at,
           duration_seconds = MAX(0, reading_history.duration_seconds) + MAX(0, excluded.duration_seconds)`,
        [
          createId('history'),
          input.bookId,
          input.chapterId,
          input.chapterTitle,
          input.readAt,
          addedSeconds,
        ],
      );
    },

    async removeByBook(bookId: string): Promise<void> {
      await db.runAsync('DELETE FROM reading_history WHERE book_id = ?', [bookId]);
    },

    async removeByBooks(bookIds) {
      if (!bookIds.length) return;
      // 跨页选择可能超过 SQLite 的绑定参数上限，分批删除仍须一起成功或回滚。
      await db.withExclusiveTransactionAsync(async (tx) => {
        const batchSize = 500;
        for (let start = 0; start < bookIds.length; start += batchSize) {
          const ids = bookIds.slice(start, start + batchSize);
          const placeholders = ids.map(() => '?').join(',');
          await tx.runAsync(`DELETE FROM reading_history WHERE book_id IN (${placeholders})`, ids);
        }
      });
    },

    async clear(): Promise<void> {
      await db.runAsync('DELETE FROM reading_history');
    },
  };
}
