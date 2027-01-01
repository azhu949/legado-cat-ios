/**
 * 阅读页工具栏配置：顶栏/底栏按钮的显示与排序。
 * 按钮池只包含阅读页现有按钮，配置随阅读设置持久化。
 */

export type ReaderToolbarGroup = 'top' | 'bottom';
export type ReaderTopToolbarAction =
  'refresh' | 'switchSource' | 'favorite' | 'bookmark' | 'replace';
export type ReaderBottomToolbarAction = 'catalog' | 'tts' | 'typesetting' | 'themeToggle';
export type ReaderToolbarAction = ReaderTopToolbarAction | ReaderBottomToolbarAction;

export const READER_TOOLBAR_LAYOUT_VERSION = 2;

export const READER_TOP_TOOLBAR_ACTIONS: readonly ReaderTopToolbarAction[] = [
  'refresh',
  'switchSource',
  'favorite',
  'bookmark',
  'replace',
];

export const READER_BOTTOM_TOOLBAR_ACTIONS: readonly ReaderBottomToolbarAction[] = [
  'catalog',
  'tts',
  'themeToggle',
  'typesetting',
];

export const READER_TOOLBAR_ACTION_LABELS: Record<ReaderToolbarAction, string> = {
  refresh: '刷新',
  switchSource: '换源',
  favorite: '收藏',
  bookmark: '书签',
  catalog: '目录',
  tts: '朗读',
  typesetting: '外观',
  themeToggle: '夜间/白天',
  replace: '净化',
};

export const READER_TOP_TOOLBAR_DEFAULT: readonly ReaderTopToolbarAction[] =
  READER_TOP_TOOLBAR_ACTIONS;

export const READER_BOTTOM_TOOLBAR_DEFAULT: readonly ReaderBottomToolbarAction[] =
  READER_BOTTOM_TOOLBAR_ACTIONS;

/** 换源在在线书顶栏单独显示，其他操作按用户保存的顺序放入「更多」。 */
export function getReaderMoreActions(actions: readonly ReaderTopToolbarAction[]) {
  return actions.filter((action) => action !== 'switchSource');
}

export function isReaderTopToolbarAction(value: unknown): value is ReaderTopToolbarAction {
  return (
    typeof value === 'string' && (READER_TOP_TOOLBAR_ACTIONS as readonly string[]).includes(value)
  );
}

export function isReaderBottomToolbarAction(value: unknown): value is ReaderBottomToolbarAction {
  return (
    typeof value === 'string' &&
    (READER_BOTTOM_TOOLBAR_ACTIONS as readonly string[]).includes(value)
  );
}

function uniqueValid<T extends string>(value: unknown, pool: readonly T[]): T[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set<T>();
  const result: T[] = [];

  for (const item of value) {
    if (
      typeof item === 'string' &&
      (pool as readonly string[]).includes(item) &&
      !seen.has(item as T)
    ) {
      seen.add(item as T);
      result.push(item as T);
    }
  }

  return result;
}

/** 顶栏按钮配置：未配置或数据损坏时回退默认顺序；允许全部隐藏（返回按钮固定保留） */
export function normalizeReaderTopToolbarActions(value: unknown): ReaderTopToolbarAction[] {
  if (!Array.isArray(value)) {
    return [...READER_TOP_TOOLBAR_DEFAULT];
  }

  return uniqueValid(value, READER_TOP_TOOLBAR_ACTIONS);
}

/** 底栏最右侧固定保留的按钮，不能隐藏或移动。 */
export const READER_FIXED_BOTTOM_TOOLBAR_ACTIONS: readonly ReaderBottomToolbarAction[] = [
  'typesetting',
];

/** 底栏按钮配置：未配置或数据损坏时回退默认顺序；至少保留一个按钮且外观固定保留 */
export function normalizeReaderBottomToolbarActions(value: unknown): ReaderBottomToolbarAction[] {
  if (!Array.isArray(value)) {
    return [...READER_BOTTOM_TOOLBAR_DEFAULT];
  }

  const result = uniqueValid(value, READER_BOTTOM_TOOLBAR_ACTIONS);

  if (result.length === 0) {
    return [...READER_BOTTOM_TOOLBAR_DEFAULT];
  }

  const movable = result.filter((action) => !READER_FIXED_BOTTOM_TOOLBAR_ACTIONS.includes(action));
  return [...movable, ...READER_FIXED_BOTTOM_TOOLBAR_ACTIONS];
}

/**
 * 归一化顶栏与底栏布局，并把旧版本底栏中的净化按钮迁移到顶栏书签之后。
 * 旧设置里净化按钮属于底栏，升级后需要保留用户原本的显示状态。
 */
export function normalizeReaderToolbarLayout(
  topValue: unknown,
  bottomValue: unknown,
  version?: unknown,
): { top: ReaderTopToolbarAction[]; bottom: ReaderBottomToolbarAction[] } {
  const top = normalizeReaderTopToolbarActions(topValue);
  const legacyReplaceInBottom = Array.isArray(bottomValue) && bottomValue.includes('replace');

  if (legacyReplaceInBottom && !top.includes('replace')) {
    const bookmarkIndex = top.indexOf('bookmark');

    if (bookmarkIndex >= 0) {
      top.splice(bookmarkIndex + 1, 0, 'replace');
    } else {
      top.push('replace');
    }
  }

  // 旧版夜间切换独立显示，隐藏「自动」不应连带隐藏它。新版允许单独隐藏。
  const legacy = typeof version !== 'number' || version < READER_TOOLBAR_LAYOUT_VERSION;
  if (legacy && Array.isArray(bottomValue) && !bottomValue.includes('themeToggle')) {
    const migrated = bottomValue.map((action) => (action === 'autoRead' ? 'themeToggle' : action));
    if (migrated.some(isReaderBottomToolbarAction) && !migrated.includes('themeToggle')) {
      migrated.push('themeToggle');
    }
    return { top, bottom: normalizeReaderBottomToolbarActions(migrated) };
  }

  return { top, bottom: normalizeReaderBottomToolbarActions(bottomValue) };
}
