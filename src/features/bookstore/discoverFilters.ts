import type { ExploreButtonItem, ExploreFilterBar, ExploreFilterItem } from './exploreFilterBar';

export function discoverLabel(value: string): string {
  const text = value
    .replace(
      /[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2B00}-\u{2BFF}\u{200D}]/gu,
      '',
    )
    .replace(/\s+/g, ' ')
    .trim();
  return text || value.trim();
}

/** 空列表只能说明本次没取到书，不能据此判断账号状态或同步结果。 */
export function discoverEmptyBooks(category: string) {
  const label = discoverLabel(category);
  if (label.endsWith('书架')) {
    return {
      title: `「${label}」暂未返回书籍`,
      description: '请确认已登录书源对应的账号，并检查该账号的在线书架中是否有书。',
    };
  }
  return { title: '该分类下暂无书籍' };
}

export interface DiscoverGroup {
  /** 持久化用原始 InfoMap 键。排序、动态 viewName 及其他条目的增删都不影响选择。 */
  id: string;
  label: string;
  item: ExploreFilterItem | null;
}

const ROUTE = /^(?:切换|选择)?(?:书源)?线路$/;
const MANAGEMENT = /^(?:更新配置|更新书源|书源设置|切换线路|选择线路|登录书源|书源登录)$/;
const SEARCH_TEXT =
  /^(?:搜索(?:关键[词字]|书名或作者|内容|框)?|关键[词字]|书名或作者|keyword|search)$/i;
const SEARCH_ACTION = /^(?:搜索|搜书|开始搜索|搜索书籍|search)$/i;
const SORT = /^(?:排序|排序方式|排序规则|sort|order)$/i;

function matches(item: ExploreFilterItem | ExploreButtonItem, pattern: RegExp) {
  if (pattern.test(discoverLabel(item.entry.title))) return true;
  const label = discoverLabel(item.label);
  if (!pattern.test(label)) return false;
  // viewName 常回显选中值，不能把“线路”等候选值当成组名。
  return (
    item.kind === 'button' ||
    (label !== discoverLabel(item.value) &&
      !item.chars.some((char) => discoverLabel(char) === label))
  );
}

/** 只对明确的控件分流。即使名称含“线路”或“设置”，带地址的分类也原样保留。 */
export function splitDiscoverControls(bar: ExploreFilterBar) {
  const management: ExploreFilterBar = { categories: [], filters: [], buttons: [] };
  const controls: ExploreFilterBar = { categories: bar.categories, filters: [], buttons: [] };
  for (const item of bar.filters) {
    const isRoute = item.type?.toLowerCase() !== 'text' && matches(item, ROUTE);
    (isRoute ? management : controls).filters.push(item);
  }
  for (const button of bar.buttons) {
    const isManagement = button.entry.browserTemplate || matches(button, MANAGEMENT);
    (isManagement ? management : controls).buttons.push(button);
  }
  return { management, controls };
}

export function discoverFilters(bar: ExploreFilterBar) {
  const { management, controls } = splitDiscoverControls(bar);
  const groups: DiscoverGroup[] = [];
  let search: ExploreFilterItem | undefined;
  let sort: ExploreFilterItem | undefined;

  for (const item of controls.filters) {
    const text = item.type?.toLowerCase() === 'text';
    if (!search && text && matches(item, SEARCH_TEXT)) {
      search = item;
    } else if (!sort && !text && item.options.length && matches(item, SORT)) {
      sort = item;
    } else {
      groups.push({ id: 'filter:' + item.infoMapKey, label: discoverLabel(item.infoMapKey), item });
    }
  }

  if (bar.categories.length > 1) {
    groups.push({
      id: 'categories',
      label: groups.some((group) => group.label === '分类') ? '栏目' : '分类',
      item: null,
    });
  }

  const searchButton = controls.buttons.find((button) => matches(button, SEARCH_ACTION));
  const actions = controls.buttons.filter((button) => button !== searchButton);

  // 常用维度默认全部显示，不足三行时按书源顺序补齐。自由输入字段可手动置顶。
  const priority = ['频道', '平台', '分类', '类型'];
  const rank = (group: DiscoverGroup) => {
    const index = priority.indexOf(group.label);
    return index < 0 ? priority.length : index;
  };
  const ordered = [...groups].sort((a, b) => rank(a) - rank(b));
  const defaults = new Set<string>();
  for (const group of ordered) {
    if (defaults.size >= 3 && !priority.includes(group.label)) break;
    if (!group.item || group.item.options.length) defaults.add(group.id);
  }
  return {
    groups: ordered,
    defaults: [...defaults],
    search,
    searchButton,
    sort,
    actions,
    management,
  };
}

export type DiscoverFilters = ReturnType<typeof discoverFilters>;

/** 只格式化展示值，空串、前后空格和仅装饰符不同的候选均按原值选取。 */
export function discoverOptionLabels(item: ExploreFilterItem): string[] {
  const labels = item.options.map((option) => discoverLabel(option.label) || '空值');
  const counts = new Map<string, number>();
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  return labels.map((label, index) =>
    counts.get(label) === 1 ? label : label + ' (' + (index + 1) + ')',
  );
}

export function discoverValue(item: ExploreFilterItem) {
  const index = item.options.findIndex((option) => option.selected);
  return index < 0 ? item.value || '空值' : discoverOptionLabels(item)[index];
}
