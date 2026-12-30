import type { Chapter } from '@/domain';

export interface CatalogListItem {
  key: string;
  kind: 'volume' | 'chapter';
  title: string;
  subtitle: string | null;
  chapterIndex: number | null;
  cached: boolean;
  level: number;
  hasChildren: boolean;
}

// 保留书源的原标题。已有章号时，副标题只显示更新时间。
const NUMBERED_TITLE =
  /^\s*(?:第\s*[\d０-９零〇一二三四五六七八九十百千万两廿壹贰叁肆伍陆柒捌玖拾佰仟]+\s*[章节回集话篇卷部]|chapter\s+\d+|[\d０-９]+(?:[.．、:：\s]|$))/i;

/** 只增加展示行。章节始终以原数组序号跳转，折叠和搜索都不重排正文。 */
export function buildCatalogItems(
  chapters: readonly Pick<
    Chapter,
    'id' | 'title' | 'volume' | 'chapterUpdatedAt' | 'isCached' | 'tocLevel' | 'tocHeadings'
  >[],
  showOnlineVolumes = true,
): CatalogListItem[] {
  const items: CatalogListItem[] = [];
  let currentVolume: string | null = null;
  const heading = (key: string, title: string, level: number) => {
    items.push({
      key,
      kind: 'volume',
      title,
      subtitle: null,
      chapterIndex: null,
      cached: false,
      level,
      hasChildren: false,
    });
  };
  chapters.forEach((chapter, index) => {
    if (showOnlineVolumes && chapter.volume && chapter.volume !== currentVolume) {
      currentVolume = chapter.volume;
      heading('volume-' + index, chapter.volume, 0);
    }
    const level = chapter.tocLevel ?? 0;
    const headings = chapter.tocHeadings ?? [];
    headings.forEach((title, i) =>
      heading('heading-' + index + '-' + i, title, Math.max(0, level - headings.length + i)),
    );
    const parts = NUMBERED_TITLE.test(chapter.title) ? [] : [`第 ${index + 1} 章`];
    const updated = chapter.chapterUpdatedAt?.trim();
    if (updated) parts.push(updated);
    items.push({
      key: chapter.id,
      kind: 'chapter',
      title: chapter.title,
      subtitle: parts.join(' · ') || null,
      chapterIndex: index,
      cached: chapter.isCached,
      level,
      hasChildren: false,
    });
  });
  for (let i = 0; i < items.length - 1; i++)
    items[i].hasChildren = items[i + 1].level > items[i].level;
  return items;
}

export function filterCatalogItems(
  items: CatalogListItem[],
  collapsed: ReadonlySet<string>,
  query: string,
  descending = false,
): CatalogListItem[] {
  // 搜索和倒序以章节为单位，临时展开全部，恢复正序后保留原来的折叠选择。
  if (query || descending) {
    const matches = items.filter(
      (item) => item.kind === 'chapter' && item.title.toLowerCase().includes(query),
    );
    return descending ? matches.reverse() : matches;
  }
  if (!collapsed.size) return items;
  let hiddenBelow = Infinity;
  return items.filter((item) => {
    if (item.level > hiddenBelow) return false;
    hiddenBelow = item.hasChildren && collapsed.has(item.key) ? item.level : Infinity;
    return true;
  });
}

export function toggleCatalogBranch(current: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(current);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

/** 定位时只展开目标章的上级，其他分支保持原来的折叠状态。 */
export function revealCatalogChapter(
  items: readonly CatalogListItem[],
  collapsed: ReadonlySet<string>,
  chapterIndex: number,
): Set<string> {
  const next = new Set(collapsed);
  const index = items.findIndex((item) => item.chapterIndex === chapterIndex);
  if (index < 0) return next;
  let level = items[index].level;
  for (let i = index - 1; i >= 0 && level > 0; i--) {
    if (items[i].level < level) {
      next.delete(items[i].key);
      level = items[i].level;
    }
  }
  return next;
}

/** 显示与滚动定位共用行高，混排卷名、单行章名和带副标题的章节时不会累积偏差。 */
export function buildCatalogLayout(items: readonly CatalogListItem[], fontScale: number) {
  const volume = Math.max(44, Math.ceil(20 * fontScale) + 16);
  const title = Math.ceil(21 * fontScale);
  const single = Math.max(48, title + 20);
  const double = Math.max(60, title + Math.ceil(16 * fontScale) + 18);
  let offset = 0;
  return items.map((item, index) => {
    const length = item.kind === 'volume' ? volume : item.subtitle ? double : single;
    const row = { index, length, offset };
    offset += length;
    return row;
  });
}
