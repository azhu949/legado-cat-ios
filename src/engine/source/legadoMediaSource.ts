/**
 * 音视频书源的正文地址二次解析（缺口 102，对齐 Legado AnalyzeUrl 对播放地址的分析）。
 *
 * Android 的音频 / 视频正文结果会再交给 `AnalyzeUrl(mUrl, source, ruleData = book, chapter)`
 * 分析一次（AudioPlay / VideoPlay）：`{{...}}` 模板与 `<js>` / `@js:` 片段先求值
 * （AnalyzeUrl.replaceKeyPageJs → analyzeJs），地址部分按 baseUrl 绝对化（analyzeUrl），
 * `,{...}` 选项里的 header 等由播放侧读取。这里只做规则引擎侧的文本处理：
 * - 根元素为 MPD 的清单原样返回，由播放器写缓存文件后播放；
 * - 结构化结果只读取播放字段或媒体标签的 src，不求值响应内的脚本；
 * - 一行一个地址的多地址正文逐行处理；
 * - 只绝对化地址部分，`,{...}` 选项文本原样保留，content 仍返回含选项的完整文本，
 *   与播放侧 parsePlayUrlSource 拆选项的约定一致。
 */

import { isScriptAbortError } from '@/utils/errors';

import type { LegadoScriptValues } from '../legado-js/types';
import { findUrlOptionsSeparator } from '../legado-js/urlOptions';
import { resolveRuleUrl } from '../network/url';
import { parseHtml } from '../rule/html';
import type { RuleScriptRunner } from '../rule/script';
import { hasUrlScriptSegments, resolveUrlRule } from './urlRule';
import { renderUrlTemplate } from './urlTemplate';

/** 目录直接提供播放资源时，章节地址只标识曲目，不能交给网络层或播放器。 */
export const CATALOG_AUDIO_PREFIX = 'catalog-audio:';

export function isCatalogAudioUrl(url?: string | null): boolean {
  return !!url?.startsWith(CATALOG_AUDIO_PREFIX);
}

export interface MediaSourceResolveOptions {
  /** 地址绝对化的基准地址（正文 baseUrl） */
  baseUrl: string;
  /**
   * 规则脚本执行器：提供时求值地址里的 `{{...}}` 模板与 `<js>` / `@js:` 片段；
   * JS 单文件书源没有规则执行器，不传则跳过求值
   */
  runner?: RuleScriptRunner;
  /** 脚本绑定值（book / chapter / baseUrl 等） */
  values?: LegadoScriptValues;
  /** `{{...}}` 模板结果按书源字符集编码 */
  charset?: string | null;
  /** 普通求值异常的回调（记录调试日志）；取消和脚本超时仍上抛 */
  onError?: (message: string) => void;
}

/** 跳过 XML 声明和注释后检查根元素，避免把 HTML 提示和后续地址一起当作清单。 */
export function isMediaManifestText(text: string): boolean {
  let root = text.trimStart();
  while (root.startsWith('<?') || root.startsWith('<!--')) {
    const closing = root.startsWith('<?') ? '?>' : '-->';
    const end = root.indexOf(closing);
    if (end < 0) return false;
    root = root.slice(end + closing.length).trimStart();
  }
  return /^<(?:[\w.-]+:)?MPD(?=[\s/>])/i.test(root);
}

/** 拆出一行地址里 `,{...}` 选项之前的地址部分；选项文本（含前导逗号）原样保留 */
export function splitMediaUrlLine(line: string): { head: string; tail: string } {
  // 模板感知的选项切分：`{{..., {...}}` 里的逗号不会被当成选项分隔符
  const index = findUrlOptionsSeparator(line, true);

  return index < 0
    ? { head: line, tail: '' }
    : { head: line.slice(0, index), tail: line.slice(index) };
}

function mediaErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** 旧缓存可能已把站点提示拼进章节路径，选资源时也要识别这些占位行。 */
export function isMediaPlaceholder(address: string): boolean {
  return /(?:^|\/)(?:loading(?:\.{2,}|…+)|(?:正在加载|加载中|会员专享|请先登录|请先购买|暂无资源|暂无播放地址)[.。…！!]*)$/i.test(
    address,
  );
}

/** 提示文字保留原样，避免将其补成可播放的 HTTP 地址。 */
export function resolveMediaAddress(line: string, baseUrl: string): string {
  const { head, tail } = splitMediaUrlLine(line);
  const address = head.trim();
  if (!address || /[<>\r\n]/.test(address) || isMediaPlaceholder(address)) return line;
  if (/\s+https?:\/\//i.test(address) || /^(?:loading|[45]\d\d)$/i.test(address)) return line;

  // 允许相对文件名、路径、查询串和无扩展名的资源标识。
  const looksLikePath = /[/?#.]|^[\w%~-]+$/.test(address);
  if (!looksLikePath || /^(?:error|undefined|null|false|forbidden|unauthorized)$/i.test(address)) {
    return line;
  }
  // JS 源可能直接把带请求选项的章节链接作为基址，Referer 里的斜杠不属于章节路径。
  const base = baseUrl.includes(',') ? splitMediaUrlLine(baseUrl).head.trim() : baseUrl;
  return (resolveRuleUrl(base, address) || address) + tail;
}

/** 共用 DOM 取值，跳过注释、脚本、图片的 source 和 data-src。 */
export function mediaSrcAttributes(html: string): string[] {
  if (!/<(?:audio|video|source)\b/i.test(html)) return [];
  const root = parseHtml(html);
  root.querySelectorAll('script,style,template,picture,iframe').forEach((node) => node.remove());
  return root
    .querySelectorAll('video[src],source[src],audio[src]')
    .map((node) => node.getAttribute('src')?.trim() ?? '')
    .filter(Boolean);
}

// 优先取播放字段，其次进入接口的数据节点，最后才使用通用地址。不要遍历封面、请求头或详情链接。
const MEDIA_URL_FIELDS = [
  'resourceUrl',
  'audioUrl',
  'playUrl',
  'playPath',
  'trackUrl',
  'mediaUrl',
  'fileUrl',
  'playPathAacv224',
  'playPathAacv164',
  'playUrl64',
  'playUrl32',
  'soundurl_128',
  'soundurl_64',
  'soundurl',
  'downurl',
  'mp3',
  'm4a',
  'm3u8',
];
const MEDIA_CONTAINERS = [
  'data',
  'result',
  'content',
  'list',
  'tracks',
  'sources',
  'audio',
  'video',
  'model',
  'info',
  'sound',
  'voicePlayProperty',
];
const MEDIA_FIELD_GROUPS = [MEDIA_URL_FIELDS, MEDIA_CONTAINERS, ['src', 'url']];

function mediaResponseLines(payload: unknown, baseUrl: string): string {
  const lines: string[] = [];
  function visit(value: unknown, depth: number, owner?: Record<string, unknown>): void {
    if (depth > 16) return;
    if (typeof value === 'string') {
      for (const line of value.split(/[\r\n]+/)) {
        const { head, tail } = splitMediaUrlLine(line.trim());
        if (!head || /[\s<>"{}\\]/.test(head) || hasUrlScriptSegments(head)) continue;
        // 只有明确的地址字段才接受无路径分隔符的资源标识，忽略 data 里的状态文字。
        if (!owner && !/[/?#.]/.test(head)) continue;
        if (/\.(?:jpe?g|png|gif|webp|svg|avif)(?:[?#]|$)/i.test(head)) continue;
        const address = resolveMediaAddress(head, baseUrl);
        if (!/^(?:https?|file):\/\//i.test(address) || isMediaPlaceholder(address)) continue;

        // 只取同一对象的请求头，地址自带的选项优先。格式校验仍由播放侧统一处理。
        const header = owner && !tail && ['headerMap', 'headers', 'header'].find((k) => k in owner);
        const options = header ? ',' + JSON.stringify({ [header]: owner[header] }) : tail;
        lines.push(address + options);
      }
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1, owner);
      return;
    }
    if (!value || typeof value !== 'object') return;

    const record = value as Record<string, unknown>;
    // 登录、限流等失败响应中的 url 通常指向提示页。
    if (
      record.success === false ||
      (record.error && record.error !== '0' && record.error !== 'false') ||
      [record.code, record.status].some((code) => /^[45]\d\d$/.test(String(code)))
    )
      return;
    for (const keys of MEDIA_FIELD_GROUPS) {
      const before = lines.length;
      for (const key of keys) {
        if (key in record)
          visit(record[key], depth + 1, keys === MEDIA_CONTAINERS ? undefined : record);
      }
      if (lines.length > before) return;
    }
  }
  visit(payload, 0);
  return [...new Set(lines)].join('\n');
}

/** 结构化响应只取数据。null 表示普通地址，空串表示响应中没有播放地址。 */
export function resolveStructuredMedia(text: string, baseUrl: string): string | null {
  if (/^(?:\{(?!\{)|\[|")/.test(text)) {
    let payload: unknown;
    try {
      payload = JSON.parse(text);
    } catch {
      // 多个对象可能由规则逐行拼接，留给逐行解析。损坏的单行 JSON 不能补成相对链接。
      return /[\r\n]/.test(text) ? null : '';
    }
    return mediaResponseLines(payload, baseUrl);
  }
  // HTML 只接受媒体元素，不能把报错页中单独占一行的帮助链接当成播放地址。
  if (
    /^<(?!js>)/i.test(text) &&
    /<(?:!doctype\s+html|html|head|body|audio|video|source)\b/i.test(text)
  ) {
    return mediaResponseLines({ src: mediaSrcAttributes(text) }, baseUrl);
  }
  return null;
}

/** 求值地址里的 `{{...}}` 模板；结果整体为空时保留原地址（Legado replaceKeyPageJs 语义） */
async function renderMediaUrlTemplates(
  url: string,
  options: MediaSourceResolveOptions,
  runner: RuleScriptRunner,
): Promise<string> {
  if (!url.includes('{{') || !url.includes('}}')) {
    return url;
  }

  const rendered = await renderUrlTemplate(url, {
    runner,
    url: options.baseUrl,
    baseUrl: options.baseUrl,
    key: options.values?.key,
    page: options.values?.page,
    book: options.values?.book,
    chapter: options.values?.chapter,
    infoMap: options.values?.infoMap,
    charset: options.charset ?? null,
    missingRunner: 'keep',
  });

  return rendered.text !== '' ? rendered.text : url;
}

/** 求值地址里的 `<js>...</js>` / `@js:` 片段（result 绑定为当前地址文本） */
async function resolveMediaUrlScripts(
  url: string,
  options: MediaSourceResolveOptions,
  runner: RuleScriptRunner,
): Promise<string> {
  if (!hasUrlScriptSegments(url)) {
    return url;
  }

  const result = await resolveUrlRule(url, {
    runner,
    values: { ...(options.values ?? {}), baseUrl: options.baseUrl },
  });

  return result.text.trim() ? result.text.trim() : url;
}

/**
 * 解析音视频正文文本：逐行求值模板 / 脚本片段并把地址绝对化，选项原样保留。
 *
 * 清单与空文本跳过解析；普通求值异常时保留原地址并通知 onError，取消与脚本超时上抛。
 */
export async function resolveMediaSourceText(
  raw: string,
  options: MediaSourceResolveOptions,
): Promise<string> {
  const trimmed = raw.trim();

  if (!trimmed || isMediaManifestText(trimmed)) {
    return trimmed;
  }

  const media = resolveStructuredMedia(trimmed, options.baseUrl);
  if (media !== null) return media || trimmed;

  const resolvedLines: string[] = [];

  for (const line of trimmed.split(/[\r\n]+/)) {
    const part = line.trim();
    if (!part) continue;
    const structured = part === trimmed ? null : resolveStructuredMedia(part, options.baseUrl);
    const resolvedLine = structured ?? (await resolveMediaUrlLine(part, options));
    // 求值异常时该行按原文返回
    resolvedLines.push(resolvedLine || part);
  }

  return resolvedLines.join('\n');
}

/**
 * 解析单行地址：求值模板 / 脚本片段、绝对化地址并保留选项；返回 null 表示求值异常。
 */
async function resolveMediaUrlLine(
  line: string,
  options: MediaSourceResolveOptions,
): Promise<string | null> {
  const { head, tail } = splitMediaUrlLine(line);
  let url = head.trim();
  const runner = options.runner;

  if (runner) {
    try {
      url = await renderMediaUrlTemplates(url, options, runner);
      url = await resolveMediaUrlScripts(url, options, runner);
    } catch (error) {
      if (isScriptAbortError(error)) {
        throw error;
      }

      options.onError?.(`音视频地址模板 / 脚本求值失败，已按原文返回：${mediaErrorMessage(error)}`);
      return null;
    }
  }

  return resolveMediaAddress(url + tail, options.baseUrl);
}
