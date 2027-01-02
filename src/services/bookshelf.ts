import { File } from 'expo-file-system';

import { createRepositories, getDatabase, type BookQuery, type Repositories } from '@/database';
import type { Book, BookGroup, BookStatus, BookWithProgress, ReadingProgress } from '@/domain';
import { resolveShelfBook, resolveShelfBooks } from './onlineBookType';
import { AppError, toAppError } from '@/utils/errors';

import { deleteBookCoverFile } from './bookCover';
import {
  dispatchSourceCallbacks,
  notifySourceCallback,
  SOURCE_CALLBACK_EVENTS,
  type SourceCallbackInput,
} from './sourceCallback';

/**
 * 书架与阅读器共用的数据服务。
 * 页面只调用这里，不直接接触 Repository 或 SQL。
 */

async function withRepositories<T>(task: (repositories: Repositories) => Promise<T>): Promise<T> {
  const db = await getDatabase();
  return task(createRepositories(db));
}

export interface BookshelfData {
  books: BookWithProgress[];
  groups: BookGroup[];
  continueBook: BookWithProgress | null;
}

export async function loadBookshelf({
  includeContinueBook = false,
  ...query
}: BookQuery & { includeContinueBook?: boolean } = {}): Promise<BookshelfData> {
  try {
    return await withRepositories(async (repositories) => {
      const [books, groups, continueBook] = await Promise.all([
        repositories.books.listWithProgress(query),
        repositories.groups.list(),
        includeContinueBook ? repositories.books.getLastReadWithProgress() : null,
      ]);

      const resolved = await resolveShelfBooks(repositories, books);
      return {
        books: resolved,
        groups,
        continueBook: continueBook
          ? (resolved.find((book) => book.id === continueBook.id) ??
            (await resolveShelfBook(repositories, continueBook)))
          : null,
      };
    });
  } catch (error) {
    throw toAppError(error, 'DATABASE_QUERY_FAILED', '读取书架数据失败');
  }
}

/**
 * 设置书籍收藏标记。书架与阅读器共用，不触碰阅读进度与排序时间。
 */
export async function setBookFavorite(bookId: string, favorite: boolean): Promise<void> {
  try {
    await withRepositories((repositories) => repositories.books.updateFavorite(bookId, favorite));
  } catch (error) {
    throw toAppError(error, 'DATABASE_QUERY_FAILED', '更新收藏状态失败');
  }
}

/** 将阅读器里的临时书籍正式保留到书架，并补发加入书架回调。 */
export async function promoteTemporaryBook(bookId: string): Promise<Book | null> {
  try {
    const promoted = await withRepositories(({ books }) => books.promoteTemporary(bookId));

    if (promoted?.sourceId) {
      notifySourceCallback({
        sourceId: promoted.sourceId,
        event: SOURCE_CALLBACK_EVENTS.addBookShelf,
        book: promoted,
      });
    }

    return promoted;
  } catch (error) {
    throw toAppError(error, 'DATABASE_QUERY_FAILED', '加入书架失败');
  }
}

/** 仅删除仍处于试读状态的记录。外键级联清理目录、正文、进度、书签和历史。 */
export async function discardTemporaryBooks(target: { bookId: string } | 'all'): Promise<void> {
  try {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{ cover_url: string | null }>(
      `DELETE FROM books WHERE is_temporary = 1${target === 'all' ? '' : ' AND id = ?'}
       RETURNING cover_url`,
      target === 'all' ? [] : [target.bookId],
    );
    for (const row of rows) await deleteBookCoverFile(row.cover_url);
  } catch (error) {
    throw toAppError(error, 'DATABASE_QUERY_FAILED', '清理试读记录失败');
  }
}

/** 只读已保存的目录，不触发书源请求或加载正文、书签。 */
export function loadShelfChapters(bookId: string) {
  return withRepositories((repositories) => repositories.chapters.listByBook(bookId));
}

export interface BookOverview {
  book: Book;
  /** 尚未开始阅读时为 null */
  progress: ReadingProgress | null;
}

/** 书籍详情页数据：基础信息 + 上次阅读进度，不读取章节目录 */
export async function loadBookOverview(bookId: string): Promise<BookOverview> {
  try {
    return await withRepositories(async (repositories) => {
      const book = await repositories.books.getById(bookId);

      if (!book) {
        throw new AppError('NOT_FOUND', '书籍不存在或已被删除');
      }

      const progress = await repositories.progress.get(bookId);
      return { book: await resolveShelfBook(repositories, book), progress };
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw toAppError(error, 'DATABASE_QUERY_FAILED', '读取书籍详情失败');
  }
}

export interface BookInfoInput {
  title: string;
  author: string | null;
  coverUrl: string | null;
  intro: string | null;
}

function normalizeOptionalText(value: string | null): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : null;
}

/** 更新书名、作者、封面与简介；空字符串按清除处理 */
export async function updateBookInfo(bookId: string, input: BookInfoInput): Promise<void> {
  const title = input.title.trim();

  if (!title) {
    throw new AppError('VALIDATION_FAILED', '书名不能为空');
  }

  try {
    await withRepositories((repositories) =>
      repositories.books.updateInfo(
        bookId,
        {
          title,
          author: normalizeOptionalText(input.author),
          coverUrl: normalizeOptionalText(input.coverUrl),
          intro: normalizeOptionalText(input.intro),
        },
        Date.now(),
      ),
    );
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw toAppError(error, 'DATABASE_QUERY_FAILED', '更新书籍信息失败');
  }
}

/** 切换阅读状态，不改变最近阅读时间 */
export async function setBookStatus(bookId: string, status: BookStatus): Promise<void> {
  try {
    await withRepositories((repositories) =>
      repositories.books.updateStatus(bookId, status, Date.now()),
    );
  } catch (error) {
    throw toAppError(error, 'DATABASE_QUERY_FAILED', '更新阅读状态失败');
  }
}

/** IN 查询的单批参数数量，避免超出 SQLite 变量上限 */
const DELETE_CHUNK_SIZE = 200;

function chunkBookIds(bookIds: string[]): string[][] {
  const chunks: string[][] = [];

  for (let index = 0; index < bookIds.length; index += DELETE_CHUNK_SIZE) {
    chunks.push(bookIds.slice(index, index + DELETE_CHUNK_SIZE));
  }

  return chunks;
}

/**
 * 批量删除书籍及其章节目录、正文缓存、阅读进度、书签与历史记录，
 * 并清理导入时复制到文档目录的本地文件。所有数据库写入共用一个事务。
 */
export async function deleteBooks(bookIds: string[]): Promise<void> {
  const uniqueIds = Array.from(new Set(bookIds));

  if (uniqueIds.length === 0) {
    return;
  }

  try {
    const db = await getDatabase();
    const repositories = createRepositories(db);
    const localPaths: string[] = [];
    // 删除前取出在线书，删除完成后按 delBookShelf 派发回调（回调失败不影响删除结果）
    const onlineBooks: Book[] = [];

    for (const ids of chunkBookIds(uniqueIds)) {
      const books = await repositories.books.getByIds(ids);

      onlineBooks.push(
        ...books.filter(
          (book) => book.format === 'online' && Boolean(book.sourceId) && !book.isTemporary,
        ),
      );
    }

    await db.withTransactionAsync(async () => {
      for (const ids of chunkBookIds(uniqueIds)) {
        const placeholders = ids.map(() => '?').join(', ');
        const rows = await db.getAllAsync<{
          local_path: string | null;
          cover_url: string | null;
        }>(`SELECT local_path, cover_url FROM books WHERE id IN (${placeholders})`, ids);

        for (const row of rows) {
          if (row.local_path) {
            localPaths.push(row.local_path);
          }

          // 只清理应用内的封面文件，在线书封面是远程地址
          if (row.cover_url && !/^https?:\/\//i.test(row.cover_url)) {
            localPaths.push(row.cover_url);
          }
        }

        await db.runAsync(
          `DELETE FROM chapter_contents WHERE chapter_id IN (SELECT id FROM chapters WHERE book_id IN (${placeholders}))`,
          ids,
        );
        await db.runAsync(`DELETE FROM chapters WHERE book_id IN (${placeholders})`, ids);
        await db.runAsync(`DELETE FROM reading_progress WHERE book_id IN (${placeholders})`, ids);
        await db.runAsync(`DELETE FROM bookmarks WHERE book_id IN (${placeholders})`, ids);
        await db.runAsync(`DELETE FROM reading_history WHERE book_id IN (${placeholders})`, ids);
        await db.runAsync(`DELETE FROM books WHERE id IN (${placeholders})`, ids);
      }
    });

    for (const localPath of localPaths) {
      try {
        const file = new File(localPath);

        if (file.exists) {
          file.delete();
        }
      } catch {
        // 本地文件可能已被系统清理，忽略
      }
    }

    const callbackInputs: SourceCallbackInput[] = onlineBooks.flatMap((book) =>
      book.sourceId
        ? [{ sourceId: book.sourceId, event: SOURCE_CALLBACK_EVENTS.delBookShelf, book }]
        : [],
    );

    if (callbackInputs.length > 0) {
      void dispatchSourceCallbacks(callbackInputs).catch(() => undefined);
    }
  } catch (error) {
    throw toAppError(error, 'DATABASE_QUERY_FAILED', '删除书籍失败');
  }
}

/** 删除单本书，复用批量删除以保证清理逻辑一致 */
export async function deleteBook(bookId: string): Promise<void> {
  await deleteBooks([bookId]);
}
