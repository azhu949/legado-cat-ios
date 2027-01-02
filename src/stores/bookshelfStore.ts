import { create } from 'zustand';

import { changeBookshelfBackground, changeProfileBackground } from '@/services/bookshelfBackground';
import { queueBookshelfPreferencesSave, type PersistedShelfLayout } from '@/services/preferences';
import type { ColorSchemeName } from '@/theme';
import {
  DEFAULT_BACKGROUND,
  type BackgroundAction,
  type BookshelfBackgrounds,
} from '@/theme/bookshelfBackgrounds';
import type { BookSortKey } from '@/types';

/**
 * 书架界面偏好。只保存视图状态，不保存书籍数据本身。
 */

export type BookshelfViewMode = 'grid' | 'list';
export type BookshelfLayout = PersistedShelfLayout;

export type BookshelfSortKey = BookSortKey;

export const BOOKSHELF_SORT_LABELS: Record<BookshelfSortKey, string> = {
  lastReadAt: '最近阅读',
  addedAt: '最近添加',
  title: '书名',
  author: '作者',
};

export const BOOKSHELF_SORT_ORDER: readonly BookshelfSortKey[] = [
  'lastReadAt',
  'addedAt',
  'title',
  'author',
];

/** 表示不按分组筛选 */
export const BOOKSHELF_GROUP_ALL = 'all';

export interface BookshelfState {
  backgrounds: BookshelfBackgrounds;
  profileBackgrounds: BookshelfBackgrounds;
  changingBackground: ColorSchemeName | null;
  changingProfileBackground: ColorSchemeName | null;
  changeBackground: (scheme: ColorSchemeName, action: BackgroundAction) => Promise<void>;
  changeProfileBackground: (scheme: ColorSchemeName, action: BackgroundAction) => Promise<void>;
  viewMode: BookshelfViewMode;
  /** 页面布局与网格、列表视图独立切换。 */
  shelfLayout: BookshelfLayout;
  sortKey: BookshelfSortKey;
  /** true 表示书架单独指定了排序，即使排序值与默认值相同也不跟随。 */
  sortCustomized: boolean;
  activeGroupId: string;
  keyword: string;
  /** 只看收藏书籍 */
  favoriteOnly: boolean;
  setViewMode: (mode: BookshelfViewMode) => void;
  setShelfLayout: (layout: BookshelfLayout) => void;
  setSortKey: (key: BookshelfSortKey) => void;
  followDefaultSort: (key: BookshelfSortKey) => void;
  setActiveGroup: (groupId: string) => void;
  setKeyword: (keyword: string) => void;
  setFavoriteOnly: (value: boolean) => void;
  resetFilters: () => void;
}

export const useBookshelfStore = create<BookshelfState>((set, get) => ({
  backgrounds: { light: DEFAULT_BACKGROUND, dark: DEFAULT_BACKGROUND },
  profileBackgrounds: { light: DEFAULT_BACKGROUND, dark: DEFAULT_BACKGROUND },
  changingBackground: null,
  changingProfileBackground: null,
  changeBackground: async (scheme, action) => {
    if (get().changingBackground) return;
    set({ changingBackground: scheme });
    try {
      const background = await changeBookshelfBackground(scheme, action);
      if (background !== null) {
        set((state) => ({ backgrounds: { ...state.backgrounds, [scheme]: background } }));
      }
    } finally {
      set({ changingBackground: null });
    }
  },
  changeProfileBackground: async (scheme, action) => {
    if (get().changingProfileBackground) return;
    set({ changingProfileBackground: scheme });
    try {
      const background = await changeProfileBackground(scheme, action);
      if (background !== null) {
        set((state) => ({
          profileBackgrounds: { ...state.profileBackgrounds, [scheme]: background },
        }));
      }
    } finally {
      set({ changingProfileBackground: null });
    }
  },
  viewMode: 'grid',
  shelfLayout: 'classic',
  sortKey: 'lastReadAt',
  sortCustomized: false,
  activeGroupId: BOOKSHELF_GROUP_ALL,
  keyword: '',
  favoriteOnly: false,

  setViewMode: (viewMode) => set({ viewMode }),
  setShelfLayout: (shelfLayout) => set({ shelfLayout }),
  setSortKey: (sortKey) => set({ sortKey, sortCustomized: true }),
  followDefaultSort: (sortKey) => set({ sortKey, sortCustomized: false }),
  setActiveGroup: (activeGroupId) => set({ activeGroupId }),
  setKeyword: (keyword) => set({ keyword }),
  setFavoriteOnly: (favoriteOnly) => set({ favoriteOnly }),
  resetFilters: () => set({ activeGroupId: BOOKSHELF_GROUP_ALL, keyword: '', favoriteOnly: false }),
}));

/**
 * 视图模式、布局、排序与收藏筛选变化后写入数据库。
 * 分组筛选与搜索关键词只在当前会话有效，不持久化。
 */
useBookshelfStore.subscribe((state, previous) => {
  if (
    state.viewMode === previous.viewMode &&
    state.shelfLayout === previous.shelfLayout &&
    state.sortKey === previous.sortKey &&
    state.sortCustomized === previous.sortCustomized &&
    state.favoriteOnly === previous.favoriteOnly
  ) {
    return;
  }

  queueBookshelfPreferencesSave({
    viewMode: state.viewMode,
    shelfLayout: state.shelfLayout,
    sortKey: state.sortKey,
    favoriteOnly: state.favoriteOnly,
    sortCustomized: state.sortCustomized,
  });
});
