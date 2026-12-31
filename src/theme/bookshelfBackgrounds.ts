import type { ColorSchemeName } from './colors';

// 每套插画共用一个持久化 ID，日夜可以各自选择。新插画按「我的」页的比例续接纸纹。
export const BOOKSHELF_ILLUSTRATIONS = [
  {
    id: 'maple',
    name: '枫影',
    light: require('../../assets/images/bookshelf-day.webp'),
    dark: require('../../assets/images/bookshelf-night.webp'),
  },
] as const;

export type BookshelfIllustration = (typeof BOOKSHELF_ILLUSTRATIONS)[number];
export type BackgroundChoice = BookshelfIllustration['id'] | 'plain' | 'photo';
export type BackgroundAction = BackgroundChoice | 'pick' | 'remove';
export interface BookshelfBackground {
  choice: BackgroundChoice;
  /** 暂时切换到插画或纯色时保留已选的照片，方便再次选用。 */
  photoUri: string;
}
export type BookshelfBackgrounds = Record<ColorSchemeName, BookshelfBackground>;

export const DEFAULT_BACKGROUND: BookshelfBackground = { choice: 'maple', photoUri: '' };

export function findIllustration(id: unknown): BookshelfIllustration {
  return BOOKSHELF_ILLUSTRATIONS.find((item) => item.id === id) ?? BOOKSHELF_ILLUSTRATIONS[0];
}
