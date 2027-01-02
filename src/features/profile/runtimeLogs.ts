import type { RuntimeLogLevel, RuntimeLogSnapshot } from '@/utils/logger';

export type LogFilter = 'ALL' | RuntimeLogLevel;
export const logFilters = ['ALL', 'ERROR', 'WARN', 'INFO'] as const;
export type RuntimeLogList = ReturnType<typeof parseRuntimeLogs> &
  Pick<RuntimeLogSnapshot, 'bytes' | 'warning'>;

export const logLabels = {
  ALL: '全部',
  ERROR: '异常',
  WARN: '警告',
  INFO: '信息',
} as const;

export interface RuntimeLogEntry {
  id: number;
  level: RuntimeLogLevel | null;
  timestamp: string;
  message: string;
  detail: string;
  raw: string;
}

const LOG_HEADER = /^\[([^\]]+)\]\s+\[(INFO|WARN|ERROR)\]\s?(.*)$/;

export function filterRuntimeLogs(entries: RuntimeLogEntry[], filter: LogFilter) {
  return filter === 'ALL' ? entries : entries.filter((entry) => entry.level === filter);
}

/** 先按日志头合并续行，再倒序展示。裁剪后留下的无头片段只计入「全部」。 */
export function parseRuntimeLogs(lines: readonly string[]) {
  const entries: RuntimeLogEntry[] = [];
  const counts: Record<LogFilter, number> = { ALL: 0, INFO: 0, WARN: 0, ERROR: 0 };

  for (const [id, line] of lines.entries()) {
    const header = line.match(LOG_HEADER);
    const previous = entries[entries.length - 1];
    if (!header && previous) {
      previous.detail += (id === previous.id + 1 ? '' : '\n') + line;
      previous.raw += '\n' + line;
      continue;
    }

    const level = header ? (header[2] as RuntimeLogLevel) : null;
    if (level) counts[level]++;
    entries.push({
      id,
      level,
      timestamp: header?.[1] ?? '',
      message: header?.[3] ?? line,
      detail: '',
      raw: line,
    });
  }
  counts.ALL = entries.length;
  return { entries: entries.reverse(), counts };
}
