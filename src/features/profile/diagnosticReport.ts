import type { loadDiagnosticDetails } from '@/services/diagnostics';
import { filterRuntimeLogs, logLabels, type LogFilter, type RuntimeLogList } from './runtimeLogs';

export const reportFields = [
  { key: 'app', label: '应用信息' },
  { key: 'device', label: '设备与系统' },
  { key: 'storage', label: '存储概览' },
  { key: 'settings', label: '设置摘要' },
] as const;

export type ReportFields = Record<(typeof reportFields)[number]['key'], boolean>;
type Details = Awaited<ReturnType<typeof loadDiagnosticDetails>>;

interface ReportSection {
  title: string;
  data: string[];
}

/** 预览和纯文本共用同一份分区，按整条记录筛选后再拆行，保留多行错误的详情。 */
export function buildDiagnosticReport(
  details: Details,
  fields: ReportFields,
  logs: RuntimeLogList | null,
  filter: LogFilter | null,
) {
  const sections: ReportSection[] = [];
  for (const { key, label } of reportFields) {
    if (fields[key]) sections.push({ title: label, data: details[key] });
  }

  if (logs && filter) {
    const entries = filterRuntimeLogs(logs.entries, filter);
    if (entries.length) {
      const data = entries.flatMap((entry) => entry.raw.split('\n'));
      if (logs.warning) data.unshift(logs.warning);
      sections.push({ title: `${logLabels[filter]}日志 · ${entries.length} 条`, data });
    }
  }

  if (!sections.length) return null;

  const summary = sections.map(({ title }) => title).join('、');
  sections.unshift({
    title: '阅读喵 · LegadoCat 诊断报告',
    data: [`生成时间: ${details.generatedAt}`],
  });
  const text = sections.map(({ title, data }) => [title, ...data].join('\n')).join('\n\n');
  return { sections, summary, text };
}
