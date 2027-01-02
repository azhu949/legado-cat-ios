import type { Book } from '@/domain';
import { storedOnlineBookType } from '@/engine/source/aggregateBook';
import { bookKindForType, fallbackBookType } from '@/engine/source/legadoConfig';
import {
  legadoBookUrl,
  type BackupBookRef,
  type LegacyBookItem,
  type ReadflowBackupBook,
} from './legado';

function groupBy<T>(items: readonly T[], key: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const id = key(item);
    const group = groups.get(id);
    if (group) group.push(item);
    else groups.set(id, [item]);
  }
  return groups;
}

function unique<T>(items?: readonly T[]) {
  return items?.length === 1 ? items[0] : undefined;
}

/** 新备份用包内 ID，旧版同址元数据只按唯一可确定的类型匹配。 */
function matchMetadata(item: LegacyBookItem, candidates: readonly ReadflowBackupBook[]) {
  if (item.readflowBookId) {
    const exact = candidates.find((meta) => meta.readflowBookId === item.readflowBookId);
    if (exact) return exact;
  }
  const legacy = candidates.filter((meta) => !meta.readflowBookId);
  if (!item.sourceType) return unique(legacy);
  const kind = bookKindForType(item.sourceType, 0);
  return (
    unique(
      legacy.filter((meta) => meta.sourceType && bookKindForType(meta.sourceType, 0) === kind),
    ) ?? (legacy.length === 1 && !legacy[0].sourceType ? legacy[0] : undefined)
  );
}

/** 在删除旧书架前统一决定版本、去重和原书 ID，避免把其他版本的手改正文带进来。 */
export function planShelfRestore(
  raw: readonly LegacyBookItem[],
  metadata: readonly ReadflowBackupBook[],
  books: readonly Book[],
  sources: ReadonlyMap<string, string>,
  configs: ReadonlyMap<string, string>,
) {
  const metaByUrl = groupBy(metadata, (meta) => meta.bookUrl);
  const byUrl = groupBy(books, legadoBookUrl);
  const seen = new Set<string>();
  const used = new Set<string>();
  const matches = [];
  for (const item of raw) {
    const meta = matchMetadata(item, metaByUrl.get(item.bookUrl) ?? []);
    const format = item.isLocal ? 'txt' : meta?.format === 'rss' ? 'rss' : 'online';
    const sourceId = format === 'online' ? (sources.get(item.origin) ?? null) : null;
    const candidates = (byUrl.get(item.bookUrl) ?? []).filter(
      (book) =>
        book.format === format && (!sourceId || !book.sourceId || book.sourceId === sourceId),
    );
    const sameSource = candidates.filter((book) => book.sourceId === sourceId);
    const previous = unique(sameSource) ?? unique(candidates);
    // 旧版 ReadFlow 固定写入 8，纯 Legado 备份显式给出的 8 仍是有效的文本类型。
    const legacyDefault =
      meta?.format === 'online' &&
      !meta.sourceType &&
      item.sourceType === 8 &&
      !item.kind &&
      !item.tocUrl;
    const sourceType =
      format === 'online'
        ? (storedOnlineBookType({
            sourceType:
              (legacyDefault ? null : item.sourceType) ?? meta?.sourceType ?? previous?.sourceType,
            originUrl: item.bookUrl,
            tocUrl: item.tocUrl,
          }) ?? fallbackBookType(sourceId ? configs.get(sourceId) : null))
        : null;
    const kind = bookKindForType(sourceType, 0);
    const key = JSON.stringify([
      format,
      format === 'online' ? item.origin : '',
      item.bookUrl,
      kind,
    ]);
    if (seen.has(key)) continue;
    seen.add(key);

    const sameVersion = (book: Book) => bookKindForType(book.sourceType, 0) === kind;
    const existing =
      unique(sameSource.filter(sameVersion)) ?? unique(candidates.filter(sameVersion));
    const existingBook = existing && !used.has(existing.id) ? existing : undefined;
    if (existingBook) used.add(existingBook.id);
    matches.push({ item, meta, format, sourceId, sourceType, existingBook } as const);
  }
  return matches;
}

type BookReference = BackupBookRef & { bookUrl?: string; bookName?: string; bookAuthor?: string };

/** 旧书签、时长和划线可能只有地址或书名。无法区分版本时跳过，避免覆盖另一版本。 */
export function createBackupBookMatcher(
  books: readonly Book[],
  byBackupId: ReadonlyMap<string, Book>,
) {
  const byUrl = groupBy(books, legadoBookUrl);
  const byTitle = groupBy(books, (book) => book.title);
  return (item: BookReference, allowLocalByName = false) => {
    const exact = item.readflowBookId && byBackupId.get(item.readflowBookId);
    if (exact) return !item.bookUrl || item.bookUrl === legadoBookUrl(exact) ? exact : undefined;
    const addressed = item.bookUrl ? byUrl.get(item.bookUrl) : undefined;
    if (addressed?.length === 1) return addressed[0];
    if (!item.bookName) return undefined;
    return unique(
      (addressed ?? byTitle.get(item.bookName))?.filter(
        (book) =>
          book.title === item.bookName &&
          (book.author ?? '') === (item.bookAuthor ?? '') &&
          (allowLocalByName || (book.format !== 'txt' && book.format !== 'epub')),
      ),
    );
  };
}

export type BackupBookMatcher = ReturnType<typeof createBackupBookMatcher>;
