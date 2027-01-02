import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { createRepositories, getDatabase } from '@/database';
import { loadChapterCacheLimit } from '@/services/chapterCacheLimit';
import { loadNetworkSettings } from '@/services/networkSettings';
import { loadReaderSettings } from '@/services/preferences';
import { getStorageOverview } from '@/services/storage';
import { formatFileSize } from '@/utils/format';

export type DiagnosticExportResult = 'dismissed' | 'unavailable';

function padNumber(value: number): string {
  return `${value}`.padStart(2, '0');
}

function formatDateTime(date: Date): string {
  return `${date.getFullYear()}-${padNumber(date.getMonth() + 1)}-${padNumber(date.getDate())} ${padNumber(
    date.getHours(),
  )}:${padNumber(date.getMinutes())}:${padNumber(date.getSeconds())}`;
}

async function loadStorageSummary(): Promise<string[]> {
  const lines: string[] = [];

  try {
    const overview = await getStorageOverview();

    lines.push(`应用已用空间: ${formatFileSize(overview.totalBytes)}`);
    lines.push(`数据库: ${formatFileSize(overview.database.bytes)}`);
    lines.push(
      `可清理正文缓存（在线书）: ${overview.chapterCache.chapters} 章 / ${overview.chapterCache.books} 本 / ${formatFileSize(overview.chapterCache.bytes)}`,
    );
    lines.push(
      `导入书正文: ${overview.chapterCache.localChapters} 章 / ${overview.chapterCache.localBooks} 本 / ${formatFileSize(overview.chapterCache.localBytes)}`,
    );

    overview.files.forEach((group) => {
      lines.push(`${group.label}: ${group.count} 项 / ${formatFileSize(group.bytes)}`);
    });

    lines.push(`网页缓存: ${formatFileSize(overview.webCacheBytes)}`);
    lines.push('数据表行数:');

    overview.database.tables.forEach((table) => {
      lines.push(`  ${table.label}(${table.name}): ${table.rows}`);
    });
  } catch {
    lines.push('存储概览读取失败');
  }
  return lines;
}

async function loadSettingsSummary(): Promise<string[]> {
  const lines: string[] = [];

  try {
    const [networkSettings, readerSettings, chapterCacheLimit] = await Promise.all([
      loadNetworkSettings(),
      loadReaderSettings(),
      loadChapterCacheLimit(),
    ]);

    lines.push(
      `网络: 请求超时 ${networkSettings.requestTimeoutSeconds} 秒，搜索并发 ${networkSettings.searchConcurrency}，自定义 UA ${networkSettings.userAgent.trim() ? '是' : '否'}`,
    );
    lines.push(
      `正文缓存上限: ${chapterCacheLimit > 0 ? formatFileSize(chapterCacheLimit) : '不限'}`,
    );

    if (readerSettings) {
      lines.push(
        `阅读: 翻页模式 ${readerSettings.mode}，字号 ${readerSettings.fontSize}pt，行距 ${readerSettings.lineHeight}，主题 ${readerSettings.theme}，中文排版 ${readerSettings.chineseTypography ? '开' : '关'}，按页朗读 ${readerSettings.readAloudByPage ? '开' : '关'}`,
      );
      lines.push(
        `自动缓存: ${readerSettings.autoCacheEnabled ? '开' : '关'}，后续预读 ${readerSettings.autoCacheCount} 章，前向预读 ${readerSettings.autoCachePreviousCount} 章`,
      );
    } else {
      lines.push('阅读设置: 尚未保存（使用默认值）');
    }
  } catch {
    lines.push('设置摘要读取失败');
  }

  try {
    const db = await getDatabase();
    const repositories = createRepositories(db);
    const settings = await repositories.settings.getAll();

    lines.push(`已保存设置项: ${settings.length} 项`);
  } catch {
    lines.push('设置项统计失败');
  }
  return lines;
}

/** 仅在打开预览时收集一次。日志沿用页面快照，不在分享时重新采集。 */
export async function loadDiagnosticDetails() {
  const [storage, settings] = await Promise.all([loadStorageSummary(), loadSettingsSummary()]);
  return {
    generatedAt: formatDateTime(new Date()),
    app: [
      `应用版本: ${Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '未知'}`,
      `构建号: ${Application.nativeBuildVersion ?? '未知'}`,
      `应用标识: ${Application.applicationId ?? '未知'}`,
      `运行模式: ${__DEV__ ? '开发' : '生产'}`,
    ],
    device: [
      `平台: ${Platform.OS} ${String(Platform.Version)}`,
      `系统: ${`${Device.osName ?? '未知'} ${Device.osVersion ?? ''}`.trim()}`,
      `机型: ${Device.modelName ?? '未知'}`,
      `CPU 架构: ${Device.supportedCpuArchitectures?.join(', ') || '未知'}`,
    ],
    storage,
    settings,
  };
}

/** 只写出用户确认过的预览文本。系统分享关闭也可能代表取消。 */
export async function exportDiagnosticReport(report: string): Promise<DiagnosticExportResult> {
  const available = await Sharing.isAvailableAsync();

  if (!available) {
    return 'unavailable';
  }

  const file = new File(Paths.cache, `legadocat-diagnostics-${Date.now()}.txt`);
  file.create({ overwrite: false });
  try {
    await file.write(report);
    await Sharing.shareAsync(file.uri, { mimeType: 'text/plain' });
    return 'dismissed';
  } finally {
    try {
      if (file.exists) file.delete();
    } catch {
      // 缓存回收失败不应把已关闭的分享误报为失败。
    }
  }
}
