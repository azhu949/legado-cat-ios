import {
  readOptionBody,
  readOptionHeaders,
  readOptionMethod,
  splitUrlOptions,
} from '@/engine/legado-js/urlOptions';
import { requestText } from '@/engine/network/client';
import { mergeOptionHeaders } from '@/engine/source/legadoConfig';
import {
  DEFAULT_HTTP_TTS_BODY,
  type HttpTtsEngineDraft,
  type PersistedHttpTtsEngine,
} from '@/services/preferences';
import { AppError } from '@/utils/errors';
import { parseHttpTtsHeaders } from '@/utils/httpTtsHeaders';

/** 一次远程 HTTP TTS 规则导入的结果。 */
export interface HttpTtsImportResult {
  engines: HttpTtsEngineDraft[];
  skipped: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function readRuleItems(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (!isRecord(value)) return [];

  for (const key of ['httpTTS', 'httpTts', 'sources', 'data', 'items']) {
    if (Array.isArray(value[key])) return value[key] as unknown[];
  }

  return [value];
}

/**
 * 含遇见等 Legado 规则用 {{speakText}} / {{speakSpeed}} 传递正文和语速。
 * 保留 speakSpeed 的单位（1 倍速为 10），避免和 ReadFlow 的 {speed} 混用。
 */
export function normalizeHttpTtsUrl(value: string): string {
  return normalizePlaceholders(value, '{text}');
}

function normalizePlaceholders(value: string, text: string): string {
  return value
    .replace(/\{\{\s*speakText\s*\}\}|\{\s*speakText\s*\}/gi, text)
    .replace(/\{\{\s*speakSpeed\s*\}\}|\{\s*speakSpeed\s*\}/gi, '{speakSpeed}');
}

function normalizeBody(body: string, contentType: string): string {
  if (/^text\/plain\b/i.test(contentType)) return normalizePlaceholders(body, '{rawText}');
  if (!/\bjson\b/i.test(contentType)) return normalizeHttpTtsUrl(body);

  // JSON 字符串中的正文只需转义，裸值还要补上外层引号。
  const quoted = body.replace(/"(?:[^"\\]|\\.)*"/g, (part) =>
    normalizePlaceholders(part, '{jsonText}'),
  );
  return normalizePlaceholders(quoted, '"{jsonText}"');
}

function toDraft(value: unknown, index: number): HttpTtsEngineDraft | null {
  if (!isRecord(value)) return null;

  const rawUrl = readText(value.url || value.address || value.endpoint);
  if (!/^https?:\/\//i.test(rawUrl)) return null;

  const name =
    readText(value.name || value.title || value.bookSourceName) || `HTTP TTS ${index + 1}`;
  const rawHeaders = value.header ?? value.headers;
  if (rawHeaders != null && typeof rawHeaders !== 'string' && !isRecord(rawHeaders)) return null;
  let request: ReturnType<typeof splitUrlOptions>;
  let headers: Record<string, string>;
  try {
    // 先拆出选项，避免把请求体内的正文占位符按 URL 编码。
    request = splitUrlOptions(rawUrl, { rejectInvalidOptions: true });
    const baseHeaders = parseHttpTtsHeaders(rawHeaders ?? '');
    const inlineHeaders = parseHttpTtsHeaders(readOptionHeaders(request.options));
    headers = mergeOptionHeaders(baseHeaders, inlineHeaders);
  } catch {
    return null;
  }

  // 与书源请求保持一致，显式方法和请求体优先，URL 选项中的同名头覆盖基础头。
  const url = normalizeHttpTtsUrl(request.url);
  const method = readOptionMethod(value) ?? readOptionMethod(request.options) ?? 'GET';
  if (method === 'HEAD') return null;
  const rawBody =
    value.body || value.requestBody || value.bodyTemplate || readOptionBody(request.options);
  const template =
    isRecord(rawBody) || Array.isArray(rawBody) ? JSON.stringify(rawBody) : readText(rawBody);
  let contentType = Object.entries(headers).find(
    ([key]) => key.toLowerCase() === 'content-type',
  )?.[1];
  // 播放端默认发 JSON。表单请求需要保留 URL 编码并明确声明表单类型。
  if (!contentType && method === 'POST' && /^[^\s&={}\[\]<>"]+=/.test(template)) {
    contentType = 'application/x-www-form-urlencoded';
    headers['Content-Type'] = contentType;
  }
  const headerText = Object.keys(headers).length ? JSON.stringify(headers) : '';
  const body = normalizeBody(template || DEFAULT_HTTP_TTS_BODY, contentType || 'application/json');
  // 与设置存储的长度上限一致，避免保存时截断 URL 或 JSON。
  if (url.length > 2000 || headerText.length > 4000 || body.length > 4000) return null;

  return {
    name: name.slice(0, 40),
    url,
    method,
    headers: headerText,
    body,
  };
}

/** 解析 Legado HttpTTS 的 JSON 对象、数组及常见包装对象。 */
export function parseHttpTtsRules(text: string): HttpTtsImportResult {
  const normalized = text.replace(/^\uFEFF/, '').trim();

  if (!normalized) {
    throw new AppError('VALIDATION_FAILED', 'TTS 规则内容为空');
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(normalized);
  } catch {
    throw new AppError('VALIDATION_FAILED', 'TTS 规则不是有效的 JSON');
  }

  const engines: HttpTtsEngineDraft[] = [];
  let skipped = 0;

  readRuleItems(parsed).forEach((item, index) => {
    const draft = toDraft(item, index);

    if (draft) engines.push(draft);
    else skipped += 1;
  });

  if (engines.length === 0) {
    throw new AppError('VALIDATION_FAILED', '没有找到可导入的 HTTP TTS 规则');
  }

  return { engines, skipped };
}

interface HttpTtsImportPlan {
  additions: HttpTtsEngineDraft[];
  conflicts: { id: string; draft: HttpTtsEngineDraft }[];
  duplicates: number;
}

function configKey(engine: HttpTtsEngineDraft): string {
  let headers;
  try {
    headers = Object.entries(parseHttpTtsHeaders(engine.headers)).sort(([a], [b]) =>
      a.localeCompare(b),
    );
  } catch {
    // 老版本已保存的无效请求头不应阻止其他规则导入。
    headers = engine.headers;
  }
  return JSON.stringify([engine.name, engine.url, engine.method, headers, engine.body]);
}

/** 仅跳过完全相同的配置。同一接口可提供多个音色，同名且地址相同的变更需确认后覆盖。 */
export function planHttpTtsImport(
  drafts: readonly HttpTtsEngineDraft[],
  existing: readonly PersistedHttpTtsEngine[],
): HttpTtsImportPlan {
  const seen = new Set(existing.map(configKey));
  const plan: HttpTtsImportPlan = { additions: [], conflicts: [], duplicates: 0 };
  const matched = new Set<string>();
  for (const draft of drafts) {
    const key = configKey(draft);
    if (seen.has(key)) {
      plan.duplicates += 1;
      continue;
    }
    seen.add(key);
    let matches = existing.filter((item) => item.name === draft.name && item.url === draft.url);
    // 旧版导入会把 speakSpeed 保存为 {speed}。仅在重新导入时提示覆盖，保留手填倍速模板。
    if (!matches.length && draft.url.includes('{speakSpeed}')) {
      const oldUrl = draft.url.replace(/\{speakSpeed\}/g, '{speed}');
      matches = existing.filter((item) => item.name === draft.name && item.url === oldUrl);
    }
    if (matches.length === 1 && !matched.has(matches[0].id)) {
      matched.add(matches[0].id);
      plan.conflicts.push({ id: matches[0].id, draft });
    } else {
      plan.additions.push(draft);
    }
  }
  return plan;
}

/** 下载并解析远程 HttpTTS 规则。URL 本身通常已带用户专属 token。 */
export async function importHttpTtsRulesFromUrl(
  url: string,
  signal?: AbortSignal,
): Promise<HttpTtsImportResult> {
  const target = url.trim();

  if (!/^https?:\/\//i.test(target)) {
    throw new AppError('VALIDATION_FAILED', 'TTS 规则地址必须使用 http 或 https');
  }

  const response = await requestText(target, { maxBytes: 2 * 1024 * 1024, signal });

  if (signal?.aborted) throw new AppError('CANCELLED', '已取消导入');

  if (response.status < 200 || response.status >= 300) {
    throw new AppError('NETWORK_ERROR', `下载 TTS 规则失败（HTTP ${response.status}）`);
  }

  return parseHttpTtsRules(response.text);
}
