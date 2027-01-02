import Constants from 'expo-constants';
import { File, Paths, type DownloadProgress } from 'expo-file-system';
import { parse } from 'node-html-parser';

import { createRepositories, getDatabase } from '@/database';
import { AppError, toAppError } from '@/utils/errors';
import { createId } from '@/utils/id';
import appConfig from '../../app.json';

export const APP_VERSION = Constants.expoConfig?.version ?? appConfig.expo.version;
const REPOSITORY = 'azhu949/legado-cat-ios';
export const GITHUB_URL = `https://github.com/${REPOSITORY}`;
const RELEASES_URL = `${GITHUB_URL}/releases`;
export const LATEST_RELEASE_URL = `${RELEASES_URL}/latest`;
const TAG_PREFIX = `${RELEASES_URL}/tag/`;
const DOWNLOAD_PREFIX = `${RELEASES_URL}/download/`;
const RELEASES_API_URL = `https://api.github.com/repos/${REPOSITORY}/releases`;
const RAW_CHANGELOG_PREFIX = `https://raw.githubusercontent.com/${REPOSITORY}`;
const FALLBACK_PROXY_PREFIX = 'https://gh-proxy.com/';
const REMINDERS_KEY = 'preferences.appUpdateReminder';
const LAST_NOTIFIED_KEY = 'appUpdate.lastNotifiedVersion';

export interface AppUpdateNotes {
  version: string;
  date: string | null;
  sections: readonly AppUpdateNotesSection[];
  source: 'github' | 'fallback';
}

export interface AppUpdateNotesSection {
  title: string;
  items: readonly string[];
}

export interface AppUpdateVersion {
  version: string;
  date: string | null;
}

export async function loadUpdateReminder(): Promise<boolean> {
  const { settings } = createRepositories(await getDatabase());
  return (await settings.get(REMINDERS_KEY)) !== 'false';
}

export async function saveUpdateReminder(enabled: boolean): Promise<void> {
  const { settings } = createRepositories(await getDatabase());
  await settings.set(REMINDERS_KEY, String(enabled));
}

export async function markUpdateNotified(version: string): Promise<void> {
  const { settings } = createRepositories(await getDatabase());
  await settings.set(LAST_NOTIFIED_KEY, version);
}

export type AppUpdateProgress =
  ({ stage: 'direct' | 'fallback' } & DownloadProgress) | { stage: 'checksum' | 'verifying' };

function ipaFilename(version: string): string {
  return `LegadoCat-${version}-unsigned.ipa`;
}

export async function downloadAppUpdate(
  version: string,
  onProgress?: (progress: AppUpdateProgress) => void,
  signal?: AbortSignal,
): Promise<File> {
  versionParts(version);

  const tag = `v${version}`;
  const filename = ipaFilename(version);
  const destination = new File(Paths.cache, filename);
  const url = `${DOWNLOAD_PREFIX}${tag}/${filename}`;
  const checkCanceled = () => {
    if (signal?.aborted) throw new AppError('CANCELLED', '已取消下载');
  };

  checkCanceled();
  onProgress?.({ stage: 'direct', bytesWritten: 0, totalBytes: -1 });
  try {
    return await File.downloadFileAsync(url, destination, {
      idempotent: true,
      signal,
      onProgress: (progress) => onProgress?.({ stage: 'direct', ...progress }),
    });
  } catch {
    // 直连失败时，只有从 GitHub 独立取得校验值才允许使用代理。
    checkCanceled();
  }

  // 并发下载时，未校验的文件不能覆盖正在分享的 IPA。
  const temporary = new File(Paths.cache, `${filename}.${createId()}.part`);
  try {
    onProgress?.({ stage: 'checksum' });
    const expected = await fetchReleaseSha256(tag, filename, signal);
    checkCanceled();
    onProgress?.({ stage: 'fallback', bytesWritten: 0, totalBytes: -1 });
    await File.downloadFileAsync(toFallbackUrl(url), temporary, {
      signal,
      onProgress: (progress) => onProgress?.({ stage: 'fallback', ...progress }),
    });
    checkCanceled();
    onProgress?.({ stage: 'verifying' });
    const actual = await temporary.digest('SHA-256').catch((error) => {
      throw new AppError('VALIDATION_FAILED', '无法校验 IPA，请前往发布页手动下载。', error);
    });
    checkCanceled();
    if (actual !== expected) {
      throw new AppError('VALIDATION_FAILED', 'IPA 完整性校验失败，请前往发布页手动下载。');
    }
    await temporary.move(destination, { overwrite: true });
    return destination;
  } catch (error) {
    try {
      if (temporary.exists) temporary.delete();
    } catch {
      // 清理失败也不能返回临时文件，保留原始下载或校验错误。
    }
    checkCanceled();
    throw toAppError(error, 'NETWORK_ERROR', '无法下载 IPA，请稍后重试或前往发布页手动下载。');
  }
}

async function fetchReleaseSha256(
  tag: string,
  filename: string,
  signal?: AbortSignal,
): Promise<string> {
  const url = `${RELEASES_API_URL}/tags/${tag}`;
  const response = await fetchWithTimeout(url, {
    signal,
    credentials: 'omit',
    headers: { Accept: 'application/vnd.github+json', 'Cache-Control': 'no-cache' },
  });
  if (!response.ok || response.url !== url) {
    throw new AppError('NETWORK_ERROR', '无法从 GitHub 获取 IPA 校验信息，请前往发布页手动下载。');
  }

  const release: { tag_name: string; assets: { name: string; digest?: string | null }[] } =
    await response.json();
  const digest =
    release.tag_name === tag && Array.isArray(release.assets)
      ? release.assets.find((asset) => asset?.name === filename)?.digest
      : undefined;
  const match = typeof digest === 'string' && /^sha256:([0-9a-fA-F]{64})$/.exec(digest);
  if (!match) {
    throw new AppError(
      'VALIDATION_FAILED',
      'GitHub 未提供有效的 IPA 校验值，请前往发布页手动下载。',
    );
  }
  return match[1].toLowerCase();
}

export async function fetchAppUpdateNotes(version: string): Promise<AppUpdateNotes> {
  versionParts(version);

  let lastError: unknown;
  for (const ref of [`v${version}`, 'master']) {
    try {
      const changelog = await fetchChangelog(ref);
      const parsed = parseChangelogSection(changelog.text, version);
      return { ...parsed, source: changelog.source };
    } catch (error) {
      lastError = error;
    }
  }

  throw toAppError(lastError, 'NETWORK_ERROR', '无法获取更新日志，请稍后重试或前往发布页查看。');
}

export async function fetchAppUpdateVersions(): Promise<readonly AppUpdateVersion[]> {
  const changelog = await fetchChangelog('master');
  const versions = parseChangelogVersions(changelog.text);
  if (!versions.some(({ version }) => newerVersion(version, APP_VERSION))) return versions;

  // master 的日志可能先于构建上线。无法核实发布状态时仍可查看已安装版本及历史记录。
  const latest = (await checkForAppUpdate(false).catch(() => null)) ?? APP_VERSION;
  return versions.filter(({ version }) => !newerVersion(version, latest));
}

export function formatAppUpdateNotes(notes: AppUpdateNotes): string {
  const heading = `v${notes.version}${notes.date ? ` · ${notes.date}` : ''}`;
  const sections = notes.sections.map(({ title, items }) => {
    const body = items.length > 0 ? items.map((item) => `- ${item}`).join('\n') : '- 无';
    return `### ${title}\n${body}`;
  });
  return [heading, ...sections].join('\n\n');
}

export function getReleasePageUrl(version?: string): string {
  return version ? `${TAG_PREFIX}v${version}` : LATEST_RELEASE_URL;
}

// 发布流程以 v主版本.次版本.修订号 打标签。无法识别时不能误报为已是最新版。
function versionParts(version: string): number[] {
  const parts = version.split('.').map(Number);
  if (!/^\d+\.\d+\.\d+$/.test(version) || !parts.every(Number.isSafeInteger)) {
    throw new AppError('VALIDATION_FAILED', '无法识别版本号，请前往发布页查看。');
  }
  return parts;
}

interface GitHubRelease {
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
  published_at: string | null;
  assets: { name: string; state: string; size: number }[];
}

async function fetchNewerVersion(): Promise<string | null> {
  const url = `${RELEASES_API_URL}/latest`;
  let release: GitHubRelease;
  try {
    const response = await fetchWithTimeout(url, {
      credentials: 'omit',
      headers: { Accept: 'application/vnd.github+json', 'Cache-Control': 'no-cache' },
    });
    if (!response.ok || response.url !== url) throw new Error('GitHub Release API unavailable');
    release = await response.json();
  } catch {
    // API 可能被限流。仅从 GitHub 正式发布页及其附件列表核实，不能用更新日志推断。
    return fetchNewerVersionFromPage().catch((error) => {
      throw toAppError(error, 'NETWORK_ERROR', '无法核实发布信息，请稍后重试或前往发布页查看。');
    });
  }

  if (release?.draft === true || release?.prerelease === true || release?.published_at === null) {
    return null;
  }
  if (
    release?.draft !== false ||
    release.prerelease !== false ||
    typeof release.published_at !== 'string' ||
    !Number.isFinite(Date.parse(release.published_at)) ||
    typeof release.tag_name !== 'string' ||
    !release.tag_name.startsWith('v') ||
    !Array.isArray(release.assets)
  ) {
    throw new AppError('VALIDATION_FAILED', '无法识别最新发布信息，请前往发布页查看。');
  }

  const version = newerVersion(release.tag_name.slice(1), APP_VERSION);
  if (!version) return null;
  const filename = ipaFilename(version);
  const asset = release.assets.find((item) => item?.name === filename);
  return asset?.state === 'uploaded' && Number.isSafeInteger(asset.size) && asset.size > 0
    ? version
    : null;
}

async function fetchNewerVersionFromPage(): Promise<string | null> {
  const options = { credentials: 'omit', headers: { 'Cache-Control': 'no-cache' } } as const;
  const page = await fetchWithTimeout(LATEST_RELEASE_URL, { ...options, method: 'HEAD' });
  const prefix = `${TAG_PREFIX}v`;
  if (!page.ok || !page.url.startsWith(prefix)) {
    throw new AppError('NETWORK_ERROR', '无法获取最新版本，请稍后重试或前往发布页查看。');
  }

  const version = newerVersion(page.url.slice(prefix.length).replace(/\/$/, ''), APP_VERSION);
  if (!version) return null;

  const url = `${RELEASES_URL}/expanded_assets/v${version}`;
  const response = await fetchWithTimeout(url, options);
  if (!response.ok || response.url !== url) {
    throw new AppError('NETWORK_ERROR', '无法获取发布附件，请稍后重试或前往发布页查看。');
  }

  // 只检查同一附件行中的下载路径、摘要和大小，不访问 IPA 下载地址。
  const href = `/${REPOSITORY}/releases/download/v${version}/${ipaFilename(version)}`;
  const rows = parse(await response.text()).querySelectorAll('li');
  if (!rows.some((row) => row.querySelector('a[href]'))) {
    throw new AppError('VALIDATION_FAILED', '无法识别发布附件，请前往发布页查看。');
  }
  const row = rows.find((item) => item.querySelector('a')?.getAttribute('href') === href);
  if (!row) return null;
  const text = row.text;
  if (!/\bsha256:[a-f0-9]{64}\b/i.test(text)) return null;
  const size = text.match(/\b(\d+(?:\.\d+)?)\s+(?:[KMGT]?B|Bytes?)\b/i);
  return size && Number(size[1]) > 0 ? version : null;
}

interface FetchedChangelog {
  text: string;
  source: 'github' | 'fallback';
}

interface ParsedChangelogSection {
  version: string;
  date: string | null;
  sections: readonly AppUpdateNotesSection[];
}

async function fetchChangelog(ref: string): Promise<FetchedChangelog> {
  const url = `${RAW_CHANGELOG_PREFIX}/${ref}/CHANGELOG.md`;
  return fetchTextWithFallback(url, '无法获取更新日志，请稍后重试或前往发布页查看。');
}

async function fetchTextWithFallback(url: string, message: string): Promise<FetchedChangelog> {
  try {
    const response = await fetchWithTimeout(url, {
      credentials: 'omit',
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return { text: await response.text(), source: 'github' };
  } catch (directError) {
    try {
      const response = await fetchWithTimeout(toFallbackUrl(url), {
        credentials: 'omit',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return { text: await response.text(), source: 'fallback' };
    } catch (fallbackError) {
      throw new AppError('NETWORK_ERROR', message, fallbackError ?? directError);
    }
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeout = 10000,
): Promise<Response> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (init.signal?.aborted) abort();
  init.signal?.addEventListener('abort', abort);
  const timer = setTimeout(abort, timeout);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener('abort', abort);
  }
}

function toFallbackUrl(url: string): string {
  return `${FALLBACK_PROXY_PREFIX}${url}`;
}

function parseChangelogSection(markdown: string, version: string): ParsedChangelogSection {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const heading = new RegExp(`^##\\s+\\[?${escapeRegExp(version)}\\]?\\s*(?:-\\s*(.*))?$`);
  const start = lines.findIndex((line) => heading.test(line.trim()));
  if (start === -1) {
    throw new AppError('NOT_FOUND', `CHANGELOG 中没有 v${version} 的记录，请前往发布页查看。`);
  }

  const match = lines[start].trim().match(heading);
  const date = match?.[1]?.trim() || null;
  const end = lines.findIndex((line, index) => index > start && /^##\s+/.test(line.trim()));
  const sectionLines = lines.slice(start + 1, end === -1 ? lines.length : end);
  const sections: AppUpdateNotesSection[] = [];
  let current: { title: string; items: string[] } | null = null;

  for (const rawLine of sectionLines) {
    const line = rawLine.trim();
    if (!line) continue;

    const subsection = line.match(/^###\s+(.+)$/);
    if (subsection) {
      current = { title: cleanMarkdownText(subsection[1]), items: [] };
      sections.push(current);
      continue;
    }

    if (!current) continue;
    const item = line.match(/^[-*+]\s+(.+)$/);
    if (item) {
      current.items.push(cleanMarkdownText(item[1]));
    } else if (current.items.length === 0) {
      current.items.push(cleanMarkdownText(line));
    }
  }

  return { version, date, sections };
}

function parseChangelogVersions(markdown: string): AppUpdateVersion[] {
  const versions: AppUpdateVersion[] = [];
  const heading = /^##\s+\[?(\d+\.\d+\.\d+)\]?\s*(?:-\s*(.*))?$/;

  for (const rawLine of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    const match = rawLine.trim().match(heading);
    if (!match) continue;

    const version = match[1];
    if (versions.some((entry) => entry.version === version)) continue;
    versions.push({ version, date: match[2]?.trim() || null });
  }

  if (versions.length === 0) {
    throw new AppError('NOT_FOUND', 'CHANGELOG 中没有可用的版本记录，请前往发布页查看。');
  }

  return versions;
}

function cleanMarkdownText(value: string): string {
  return value
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function newerVersion(latestVersion: string, currentVersion: string): string | null {
  const latest = versionParts(latestVersion);
  const current = versionParts(currentVersion);
  for (let index = 0; index < latest.length; index += 1) {
    if (latest[index] === current[index]) continue;
    return latest[index] > current[index] ? latestVersion : null;
  }
  return null;
}

let pendingCheck: Promise<string | null> | null = null;

export async function checkForAppUpdate(automatic: boolean): Promise<string | null> {
  if (automatic && !(await loadUpdateReminder())) {
    return null;
  }

  pendingCheck ??= fetchNewerVersion().finally(() => {
    pendingCheck = null;
  });
  const version = await pendingCheck;
  if (automatic && version) {
    // 检查过程中用户可能关掉了提醒。已提醒过的版本只在手动检查时再次显示。
    const { settings } = createRepositories(await getDatabase());
    if (!(await loadUpdateReminder()) || (await settings.get(LAST_NOTIFIED_KEY)) === version) {
      return null;
    }
  }
  return version;
}
