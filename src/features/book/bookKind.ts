import type { Book } from '@/domain';
import { bookKindForType, type LegadoBookKind } from '@/engine/source/legadoConfig';

export const BOOK_KIND_LABELS = {
  text: '小说',
  audio: '有声书',
  image: '漫画',
  video: '视频',
  file: '文件',
  rss: '订阅',
} as const;

export const BOOK_KIND_OPTIONS = [
  { value: 'all', label: '全部类型' },
  { value: 'text', label: BOOK_KIND_LABELS.text },
  { value: 'audio', label: BOOK_KIND_LABELS.audio },
] as const;

export type BookKindFilter = (typeof BOOK_KIND_OPTIONS)[number]['value'];

/** 书源可声明媒体类型，混合书源也可为单本书指定 BookType。 */
export function sourceBookKind(type: unknown, kind?: LegadoBookKind): LegadoBookKind {
  return kind && kind !== 'text' ? kind : bookKindForType(type, 0);
}

export function shelfBookKind(book: Pick<Book, 'format' | 'sourceType'>) {
  if (book.format === 'rss') return 'rss';
  return book.format === 'online' ? sourceBookKind(book.sourceType) : 'text';
}

export function bookActionLabel(audio: boolean, started: boolean) {
  if (audio) return started ? '继续听书' : '开始听书';
  return started ? '继续阅读' : '开始阅读';
}
