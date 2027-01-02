import type { Book, BookStatus, BookWithProgress } from '@/domain';
import type { SqlDatabase, SqlParams } from '../sqlite';
import {
  BOOK_COLUMNS,
  BOOK_COLUMNS_ALIASED,
  mapBookRow,
  mapBookToParams,
  mapBookWithProgressRow,
  type BookRow,
  type BookWithProgressRow,
} from './mappers';
import type {
  BookCatalogInfo,
  BookInfoPatch,
  BookLocalSourcePatch,
  BookQuery,
  BookRepository,
  BookSortKey,
} from './types';

const DEFAULT_LIMIT = 200;

const SELECT_BOOK_WITH_PROGRESS = `
  SELECT ${BOOK_COLUMNS_ALIASED},
         p.percent AS percent,
         COALESCE(p.chapter_index, 0) AS progress_chapter_index,
         s.name AS source_name,
         COALESCE(
           (
             SELECT c.updated_at
             FROM chapters c
             WHERE c.book_id = b.id
             ORDER BY c.chapter_index DESC
             LIMIT 1
           ),
           b.updated_at
         ) AS latest_chapter_updated_at
  FROM books b
  LEFT JOIN reading_progress p ON p.book_id = b.id
  LEFT JOIN book_sources s ON s.id = b.source_id`;

/**
 * 排序白名单。
 * 只允许映射表内的固定 SQL 片段，绝不把外部输入拼进 ORDER BY。
 */
const ORDER_BY: Record<BookSortKey, string> = {
  lastReadAt: 'COALESCE(b.last_read_at, b.updated_at) DESC',
  addedAt: 'b.created_at DESC',
  title: 'b.title COLLATE NOCASE ASC',
  author: "COALESCE(b.author, '') COLLATE NOCASE ASC",
};

interface BookFilters {
  where: string;
  params: SqlParams;
}

function buildFilters(query: BookQuery): BookFilters {
  // 临时阅读会话只供阅读器使用，不能出现在书架列表或书架统计中。
  const clauses: string[] = ['b.is_temporary = 0'];
  const params: SqlParams = [];

  if (query.formats) {
    clauses.push(`b.format IN (${query.formats.map(() => '?').join(', ')})`);
    params.push(...query.formats);
  }

  if (query.keyword) {
    clauses.push("(b.title LIKE ? OR COALESCE(b.author, '') LIKE ?)");
    const pattern = `%${query.keyword}%`;
    params.push(pattern, pattern);
  }

  if (query.groupId !== undefined) {
    if (query.groupId === null) {
      clauses.push('b.group_id IS NULL');
    } else {
      clauses.push('b.group_id = ?');
      params.push(query.groupId);
    }
  }

  if (query.status && query.status !== 'all') {
    clauses.push('b.status = ?');
    params.push(query.status);
  }

  if (query.favoriteOnly) {
    clauses.push('b.is_favorite = 1');
  }

  if (query.onlyWithCatalog) {
    clauses.push('EXISTS (SELECT 1 FROM chapters c WHERE c.book_id = b.id)');
  }

  return {
    where: `WHERE ${clauses.join(' AND ')}`,
    params,
  };
}

function resolveOrderBy(sortKey: BookSortKey | undefined): string {
  return ORDER_BY[sortKey ?? 'lastReadAt'] ?? ORDER_BY.lastReadAt;
}

export function createBookRepository(db: SqlDatabase): BookRepository {
  return {
    async list(query: BookQuery = {}): Promise<Book[]> {
      const { where, params } = buildFilters(query);

      const rows = await db.getAllAsync<BookRow>(
        `SELECT ${BOOK_COLUMNS_ALIASED} FROM books b ${where} ORDER BY ${resolveOrderBy(
          query.sortKey,
        )} LIMIT ?`,
        [...params, query.limit ?? DEFAULT_LIMIT],
      );

      return rows.map(mapBookRow);
    },

    async listWithProgress(query: BookQuery = {}): Promise<BookWithProgress[]> {
      const { where, params } = buildFilters(query);

      const rows = await db.getAllAsync<BookWithProgressRow>(
        `${SELECT_BOOK_WITH_PROGRESS}
         ${where}
         ORDER BY ${resolveOrderBy(query.sortKey)}
         LIMIT ?`,
        [...params, query.limit ?? DEFAULT_LIMIT],
      );

      return rows.map(mapBookWithProgressRow);
    },

    async getLastReadWithProgress(): Promise<BookWithProgress | null> {
      // 同一毫秒读过多本时沿用索引中的 rowid 顺序，避免为取一条记录额外排序。
      const row = await db.getFirstAsync<BookWithProgressRow>(
        `${SELECT_BOOK_WITH_PROGRESS}
         WHERE b.is_temporary = 0 AND b.last_read_at IS NOT NULL
         ORDER BY b.last_read_at DESC, b.rowid ASC
         LIMIT 1`,
      );

      return row ? mapBookWithProgressRow(row) : null;
    },

    async getById(id: string): Promise<Book | null> {
      const row = await db.getFirstAsync<BookRow>(
        `SELECT ${BOOK_COLUMNS_ALIASED} FROM books b WHERE b.id = ? LIMIT 1`,
        [id],
      );

      return row ? mapBookRow(row) : null;
    },

    async getByIds(ids: string[]): Promise<Book[]> {
      const uniqueIds = Array.from(new Set(ids));

      if (uniqueIds.length === 0) {
        return [];
      }

      const books: Book[] = [];

      for (let index = 0; index < uniqueIds.length; index += 200) {
        const chunk = uniqueIds.slice(index, index + 200);
        const placeholders = chunk.map(() => '?').join(', ');
        const rows = await db.getAllAsync<BookRow>(
          `SELECT ${BOOK_COLUMNS_ALIASED} FROM books b WHERE b.id IN (${placeholders})`,
          chunk,
        );

        books.push(...rows.map(mapBookRow));
      }

      return books;
    },

    async listByOrigin(sourceId: string, originUrl: string): Promise<Book[]> {
      const rows = await db.getAllAsync<BookRow>(
        `SELECT ${BOOK_COLUMNS_ALIASED} FROM books b
         WHERE b.source_id = ? AND b.origin_url = ? AND b.is_temporary = 0`,
        [sourceId, originUrl],
      );
      return rows.map(mapBookRow);
    },

    async correctSourceType(book, type, firstChapterUrl) {
      await db.runAsync(
        `UPDATE books SET source_type = ?
          WHERE id = ? AND format = 'online' AND source_id IS ? AND origin_url IS ?
            AND toc_url IS ? AND source_type IS ?
            AND (? IS NULL OR EXISTS (
              SELECT 1 FROM chapters WHERE book_id = books.id AND chapter_index = 0 AND url = ?
            ))`,
        [
          type,
          book.id,
          book.sourceId,
          book.originUrl,
          book.tocUrl ?? null,
          book.sourceType ?? null,
          firstChapterUrl ?? null,
          firstChapterUrl ?? null,
        ],
      );
    },

    async getByOriginUrl(originUrl: string): Promise<Book | null> {
      const row = await db.getFirstAsync<BookRow>(
        `SELECT ${BOOK_COLUMNS_ALIASED} FROM books b
         WHERE b.origin_url = ? AND b.format = 'rss'
         LIMIT 1`,
        [originUrl],
      );

      return row ? mapBookRow(row) : null;
    },

    async renameRssOriginUrl(oldOriginUrl: string, nextOriginUrl: string): Promise<number> {
      const result = await db.runAsync(
        "UPDATE books SET origin_url = ?, updated_at = ? WHERE origin_url = ? AND format = 'rss'",
        [nextOriginUrl, Date.now(), oldOriginUrl],
      );

      return result.changes;
    },

    async updateOriginUrl(bookId: string, originUrl: string, updatedAt: number): Promise<void> {
      await db.runAsync('UPDATE books SET origin_url = ?, updated_at = ? WHERE id = ?', [
        originUrl,
        updatedAt,
        bookId,
      ]);
    },

    async fillSourceDetails(book: Book) {
      const result = await db.runAsync(
        `UPDATE books
         SET intro = ?, intro_edited = ?, source_summary = ?, serial_status = ?, source_update_time = ?,
             kind = ?, word_count = ?, latest_chapter_title = ?
         WHERE id = ? AND format = 'online' AND source_id = ? AND origin_url = ?
           AND intro_edited IS NULL AND updated_at = ?`,
        [
          book.intro,
          Number(book.introEdited),
          book.sourceSummary ?? null,
          book.serialStatus ?? null,
          book.sourceUpdateTime ?? null,
          book.kind ?? null,
          book.wordCount,
          book.latestChapterTitle,
          book.id,
          book.sourceId,
          book.originUrl,
          book.updatedAt,
        ],
      );
      return result.changes > 0;
    },

    async save(book: Book): Promise<void> {
      await db.runAsync(
        `INSERT INTO books (
          id, title, author, cover_url, intro, source_id, group_id, local_path, origin_url, source_type,
          kind, intro_edited, source_summary, serial_status, source_update_time, toc_url,
          format, status, total_chapters, latest_chapter_title, new_chapter_count, word_count,
          is_favorite, is_temporary, created_at, updated_at, last_read_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          author = excluded.author,
          cover_url = excluded.cover_url,
          intro = excluded.intro,
          source_id = excluded.source_id,
          group_id = excluded.group_id,
          local_path = excluded.local_path,
          origin_url = excluded.origin_url,
          source_type = excluded.source_type,
          kind = excluded.kind,
          intro_edited = excluded.intro_edited,
          source_summary = excluded.source_summary,
          serial_status = excluded.serial_status,
          source_update_time = excluded.source_update_time,
          toc_url = excluded.toc_url,
          format = excluded.format,
          status = excluded.status,
          total_chapters = excluded.total_chapters,
          latest_chapter_title = excluded.latest_chapter_title,
          new_chapter_count = excluded.new_chapter_count,
          word_count = excluded.word_count,
          is_favorite = excluded.is_favorite,
          is_temporary = excluded.is_temporary,
          updated_at = excluded.updated_at,
          last_read_at = excluded.last_read_at`,
        mapBookToParams(book),
      );
    },

    async updateCatalogInfo(bookId: string, info: BookCatalogInfo): Promise<void> {
      await db.runAsync(
        `UPDATE books
         SET total_chapters = ?,
             latest_chapter_title = ?,
             new_chapter_count = ?,
             word_count = COALESCE(?, word_count),
             title = COALESCE(?, title),
             author = COALESCE(?, author),
             cover_url = COALESCE(?, cover_url),
             intro = CASE WHEN intro_edited = 1 THEN intro ELSE COALESCE(?, intro) END,
             intro_edited = COALESCE(intro_edited, ?),
             source_type = COALESCE(?, source_type),
             kind = COALESCE(?, kind),
             source_summary = CASE WHEN (intro_edited IS NOT 1 OR source_summary IS NOT NULL) AND ?
                                   THEN ? ELSE source_summary END,
             serial_status = COALESCE(?, serial_status),
             source_update_time = COALESCE(?, source_update_time),
             toc_url = COALESCE(?, toc_url),
             updated_at = ?
         WHERE id = ?`,
        [
          info.totalChapters,
          info.latestChapterTitle,
          info.newChapterCount,
          info.wordCount,
          info.title ?? null,
          info.author ?? null,
          info.coverUrl ?? null,
          info.intro ?? null,
          info.introEdited == null ? null : Number(info.introEdited),
          info.sourceType ?? null,
          info.kind ?? null,
          Number(info.sourceSummary !== undefined),
          info.sourceSummary ?? null,
          info.serialStatus ?? null,
          info.sourceUpdateTime ?? null,
          info.tocUrl ?? null,
          Date.now(),
          bookId,
        ],
      );
    },

    async updateLocalSource(
      bookId: string,
      patch: BookLocalSourcePatch,
      updatedAt: number,
    ): Promise<void> {
      await db.runAsync(
        `UPDATE books
         SET format = ?,
             local_path = ?,
             total_chapters = ?,
             latest_chapter_title = ?,
             new_chapter_count = ?,
             word_count = ?,
             updated_at = ?
         WHERE id = ?`,
        [
          patch.format,
          patch.localPath,
          patch.totalChapters,
          patch.latestChapterTitle,
          patch.newChapterCount,
          patch.wordCount,
          updatedAt,
          bookId,
        ],
      );
    },

    async clearNewChapterCount(bookId: string): Promise<void> {
      await db.runAsync('UPDATE books SET new_chapter_count = 0 WHERE id = ?', [bookId]);
    },

    async updateFavorite(bookId: string, favorite: boolean): Promise<void> {
      await db.runAsync('UPDATE books SET is_favorite = ? WHERE id = ?', [
        favorite ? 1 : 0,
        bookId,
      ]);
    },

    async updateInfo(bookId: string, info: BookInfoPatch, updatedAt: number): Promise<void> {
      await db.runAsync(
        `UPDATE books
         SET title = ?, author = ?, cover_url = ?,
             intro_edited = CASE WHEN intro IS ? THEN intro_edited ELSE 1 END,
             source_summary = CASE WHEN intro IS ? THEN source_summary ELSE NULL END,
             intro = ?, updated_at = ?
         WHERE id = ?`,
        [
          info.title,
          info.author,
          info.coverUrl,
          info.intro,
          info.intro,
          info.intro,
          updatedAt,
          bookId,
        ],
      );
    },

    async updateStatus(bookId: string, status: BookStatus, updatedAt: number): Promise<void> {
      await db.runAsync('UPDATE books SET status = ?, updated_at = ? WHERE id = ?', [
        status,
        updatedAt,
        bookId,
      ]);
    },

    async updateGroup(
      bookIds: string[],
      groupId: string | null,
      updatedAt: number,
    ): Promise<number> {
      if (bookIds.length === 0) {
        return 0;
      }

      const ids = Array.from(new Set(bookIds));
      let changes = 0;

      for (let index = 0; index < ids.length; index += 200) {
        const chunk = ids.slice(index, index + 200);
        const placeholders = chunk.map(() => '?').join(', ');
        const result = await db.runAsync(
          `UPDATE books SET group_id = ?, updated_at = ? WHERE id IN (${placeholders})`,
          [groupId, updatedAt, ...chunk],
        );

        changes += result.changes;
      }

      return changes;
    },

    async touchRead(bookId: string, at: number): Promise<boolean> {
      // 完结与弃书是用户手动标记，阅读时保留；只有未读状态自动转为在读
      const result = await db.runAsync(
        `UPDATE books
         SET last_read_at = ?,
             status = CASE WHEN status IN ('finished', 'abandoned') THEN status ELSE 'reading' END,
             updated_at = ?
         WHERE id = ?`,
        [at, at, bookId],
      );
      return result.changes > 0;
    },

    async promoteTemporary(bookId: string): Promise<Book | null> {
      // 首次目录加载以时间戳判断摘要是否被编辑过。仅加架不应阻止补全或合并摘要。
      const row = await db.getFirstAsync<BookRow>(
        `UPDATE books SET is_temporary = 0 WHERE id = ? AND is_temporary = 1 RETURNING ${BOOK_COLUMNS}`,
        [bookId],
      );
      return row ? mapBookRow(row) : null;
    },

    async remove(id: string): Promise<void> {
      await db.runAsync('DELETE FROM books WHERE id = ?', [id]);
    },

    async count(): Promise<number> {
      const row = await db.getFirstAsync<{ count: number }>(
        'SELECT COUNT(*) AS count FROM books WHERE is_temporary = 0',
      );
      return row?.count ?? 0;
    },
  };
}
