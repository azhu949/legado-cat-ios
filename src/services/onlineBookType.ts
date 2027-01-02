import type { Repositories } from '@/database';
import type { Book } from '@/domain';
import { resolveOnlineBookType, storedOnlineBookType } from '@/engine/source/aggregateBook';
import { bookKindForType, fallbackBookType } from '@/engine/source/legadoConfig';

/** 只根据原书自身的详情、目录和首章修正历史记录。搜索结果不能改变已有版本。 */
export async function resolveShelfBooks<T extends Book>(
  repositories: Repositories,
  books: readonly T[],
  options: {
    firstUrls?: ReadonlyMap<string, string>;
    /** 备份和恢复只匹配版本，不在读取阶段回写原书架。 */
    readOnly?: boolean;
    sourceConfigs?: ReadonlyMap<string, string>;
  } = {},
): Promise<T[]> {
  const stored = books.map((book) =>
    book.format === 'online' ? storedOnlineBookType(book) : null,
  );
  const candidates = books.filter(
    (book, i) => book.format === 'online' && bookKindForType(stored[i], 0) === 'text',
  );
  const urls =
    options.firstUrls ??
    (await repositories.chapters.firstDataUrls(candidates.map((book) => book.id)));
  const fallbacks = new Map<string, Promise<number>>();
  return Promise.all(
    books.map(async (book, i) => {
      if (book.format !== 'online') return book;
      const first = urls.get(book.id);
      let type = resolveOnlineBookType(stored[i], first);
      if (type === book.sourceType && type !== null) return book;
      if (!options.readOnly && type !== null && bookKindForType(type, 0) === 'audio') {
        await repositories.books.correctSourceType(book, type, first);
      }
      if (type === null && book.sourceId) {
        let pending = fallbacks.get(book.sourceId);
        if (!pending) {
          pending = options.sourceConfigs
            ? Promise.resolve(fallbackBookType(options.sourceConfigs.get(book.sourceId)))
            : repositories.sources
                .getById(book.sourceId)
                .then((source) => fallbackBookType(source?.rawConfig));
          fallbacks.set(book.sourceId, pending);
        }
        type = await pending;
      }
      return { ...book, sourceType: type };
    }),
  );
}

export async function resolveShelfBook<T extends Book>(
  repositories: Repositories,
  book: T,
  firstChapterUrl?: string | null,
): Promise<T> {
  const urls =
    firstChapterUrl === undefined
      ? undefined
      : new Map(firstChapterUrl ? [[book.id, firstChapterUrl]] : []);
  return (await resolveShelfBooks(repositories, [book], { firstUrls: urls }))[0];
}
