import type { SourceSearchBook } from '@/engine/source/legadoSearch';

// 只留最近一次点击的搜索结果，避免把长简介和封面数据拼进路由地址。
let lastSelection: { sourceId: string; book: SourceSearchBook } | undefined;

export function previewBookParams(sourceId: string, book: SourceSearchBook & { bookUrl: string }) {
  lastSelection = { sourceId, book };
  return { sourceId, bookUrl: book.bookUrl, title: book.name, bookType: book.type };
}

export function getPreviewBook(sourceId: string, bookUrl: string, type: number | null) {
  return lastSelection?.sourceId === sourceId &&
    lastSelection.book.bookUrl === bookUrl &&
    (lastSelection.book.type ?? null) === type
    ? lastSelection.book
    : null;
}
