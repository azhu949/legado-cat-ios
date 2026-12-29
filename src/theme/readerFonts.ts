/**
 * 阅读字体。
 *
 * 下载或导入的 TTF/OTF 由 WebView 以 @font-face 注册，族名固定为 READER_CUSTOM_FONT_FAMILY，
 * 切换字体时用新文件替换同一个族名。
 */

/** 本地字体在 WebView 里注册使用的字体族名 */
export const READER_CUSTOM_FONT_FAMILY = 'ReadFlowCustomFont';

/** 未导入字体时 WebView 使用的默认字体链（iOS 上即苹方） */
export const READER_DEFAULT_FONT_STACK =
  '-apple-system, "PingFang SC", "Noto Sans CJK SC", sans-serif';

/** 系统默认字体的标识 */
export const READER_SYSTEM_FONT_ID = 'system';

/** 可保存的导入字体数量上限 */
export const READER_FONT_LIMIT = 20;

/** 一条本地字体记录 */
export interface ReaderFontRecord {
  /** 应用内唯一标识，同时作为选中值 */
  id: string;
  /** 展示名称，默认取文件名 */
  name: string;
  /** 应用内字体文件地址 */
  uri: string;
}

/**
 * 传给 CSS 的字体栈。
 * 使用本地字体时带上默认链，字体加载失败时仍能正常阅读。
 */
export function getReaderFontStack(hasLocalFont: boolean): string {
  if (!hasLocalFont) {
    return READER_DEFAULT_FONT_STACK;
  }

  return `"${READER_CUSTOM_FONT_FAMILY}", ${READER_DEFAULT_FONT_STACK}`;
}
