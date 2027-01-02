import { create } from 'zustand';

import type { LegadoBookKind } from '@/engine/source/legadoConfig';

/**
 * 书架后台更新状态。
 *
 * 启动自动更新完成后递增 refreshTick，书架页据此在当前页面内重新查询，
 * 让新章角标与更新后的目录及时出现。
 */
export interface BookshelfUpdateState {
  refreshTick: number;
  bumpRefreshTick: () => void;
  /** 仅供本次运行中仍持有临时书籍 ID 的页面和排队任务使用。 */
  mergedBooks: ReadonlyMap<string, string>;
  /** 同一次运行中再次从旧的搜索结果加架时，仍能按已解析的地址查重。 */
  relocatedUrls: ReadonlyMap<string, string>;
}

export const useBookshelfUpdateStore = create<BookshelfUpdateState>((set) => ({
  refreshTick: 0,
  bumpRefreshTick: () => set((state) => ({ refreshTick: state.refreshTick + 1 })),
  mergedBooks: new Map(),
  relocatedUrls: new Map(),
}));

export function resolveShelfBookUrl(sourceId: string, url: string, kind: LegadoBookKind) {
  return (
    useBookshelfUpdateStore.getState().relocatedUrls.get(JSON.stringify([sourceId, url, kind])) ??
    url
  );
}

export function useShelfBookUrl(sourceId: string, url: string, kind: LegadoBookKind) {
  const key = JSON.stringify([sourceId, url, kind]);
  return useBookshelfUpdateStore((state) => state.relocatedUrls.get(key) ?? url);
}

/** 只在事务提交后发布换址，避免页面或排队任务提前切换到未保存的书籍。 */
export function recordShelfBookRelocation(
  sourceId: string,
  oldUrl: string,
  newUrl: string,
  bookId: string,
  kind: LegadoBookKind,
  oldId?: string,
) {
  if (oldUrl === newUrl && (!oldId || oldId === bookId)) return;
  useBookshelfUpdateStore.setState((state) => {
    const key = JSON.stringify([sourceId, oldUrl, kind]);
    if (state.relocatedUrls.get(key) === newUrl && !oldId) return state;
    const relocatedUrls = new Map(state.relocatedUrls);
    if (oldUrl !== newUrl) relocatedUrls.set(key, newUrl);
    const mergedBooks =
      oldId && oldId !== bookId ? new Map(state.mergedBooks).set(oldId, bookId) : state.mergedBooks;
    return { relocatedUrls, mergedBooks, refreshTick: state.refreshTick + 1 };
  });
}

export function resolveShelfBookId(bookId: string) {
  return useBookshelfUpdateStore.getState().mergedBooks.get(bookId) ?? bookId;
}

export function useShelfBookId(bookId: string) {
  return useBookshelfUpdateStore((state) => state.mergedBooks.get(bookId) ?? bookId);
}
