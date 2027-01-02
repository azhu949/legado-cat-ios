import type { ReadingHistoryEntry, ReadingHistoryQuery } from '@/services/readingHistory';

export type HistorySort = NonNullable<ReadingHistoryQuery['sort']>;

interface HistorySection {
  title: string;
  entries: ReadingHistoryEntry[];
}

/** 按最后一次阅读所在的本地自然日分组，跨夏令时也以午夜为界。 */
export function groupReadingHistory(
  entries: ReadingHistoryEntry[],
  sort: HistorySort,
  now: number,
): HistorySection[] {
  if (sort === 'duration') return [{ title: '阅读时长从长到短', entries }];

  const date = new Date(now);
  const midnight = (daysAgo: number) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate() - daysAgo).getTime();
  const today = midnight(0);
  const yesterday = midnight(1);
  const week = midnight(6);
  const sections: HistorySection[] = [];
  for (const entry of entries) {
    const { readAt } = entry;
    const title =
      readAt >= today ? '今天' : readAt >= yesterday ? '昨天' : readAt >= week ? '近七天' : '更早';
    const last = sections[sections.length - 1];
    if (last?.title === title) {
      last.entries.push(entry);
    } else {
      sections.push({ title, entries: [entry] });
    }
  }
  return sections;
}

export function formatHistoryDuration(seconds: number): string {
  if (seconds <= 0) return '未记录时长';
  if (seconds < 60) return '不足 1 分钟';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} 分钟`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} 小时 ${rest} 分钟` : `${hours} 小时`;
}
