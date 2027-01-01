import { createRepositories, getDatabase } from '@/database';

const key = (sourceId: string) => 'explore.pinnedGroups.' + sourceId;

/** null 跟随书源默认布局，空数组则是用户明确选择不显示任何行。 */
export async function loadExplorePins(sourceId: string): Promise<string[] | null> {
  const { settings } = createRepositories(await getDatabase());
  const raw = await settings.get(key(sourceId));
  if (raw == null) return null;
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.every((id) => typeof id === 'string')) {
    throw new Error('顶部筛选设置格式异常');
  }
  return [...new Set<string>(parsed)];
}

export async function saveExplorePins(sourceId: string, ids: readonly string[] | null) {
  const { settings } = createRepositories(await getDatabase());
  if (ids === null) await settings.remove(key(sourceId));
  else await settings.set(key(sourceId), JSON.stringify(ids));
}
