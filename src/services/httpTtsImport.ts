import { requestText } from '@/engine/network/client';
import { DEFAULT_HTTP_TTS_BODY, type HttpTtsEngineDraft } from '@/services/preferences';
import { AppError } from '@/utils/errors';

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
 * Legado HTTP TTS 规则把朗读文本放在 URL 的模板里。
 * 含遇见使用的 {{speakText}} / {{speakSpeed}} 是 Legado 的内嵌 JS 写法，
 * ReadFlow 的 HTTP TTS 引擎用同义占位符表达，导入时直接归一化即可。
 */
export function normalizeHttpTtsUrl(value: string): string {
  return value
    .replace(/\{\{\s*speakText\s*\}\}/gi, '{text}')
    .replace(/\{\{\s*speakSpeed\s*\}\}/gi, '{speed}')
    .replace(/\{\s*speakText\s*\}/gi, '{text}')
    .replace(/\{\s*speakSpeed\s*\}/gi, '{speed}');
}

function normalizeHeaders(value: unknown): string {
  if (isRecord(value)) return JSON.stringify(value);
  if (typeof value !== 'string') return '';

  const text = value.trim();
  if (!text) return '';

  try {
    const parsed: unknown = JSON.parse(text);
    return isRecord(parsed) ? JSON.stringify(parsed) : text;
  } catch {
    return text;
  }
}

function toDraft(value: unknown, index: number): HttpTtsEngineDraft | null {
  if (!isRecord(value)) return null;

  const url = normalizeHttpTtsUrl(readText(value.url || value.address || value.endpoint));
  if (!/^https?:\/\//i.test(url)) return null;

  const method = readText(value.method).toUpperCase() === 'POST' ? 'POST' : 'GET';
  const name =
    readText(value.name || value.title || value.bookSourceName) || `HTTP TTS ${index + 1}`;
  const body =
    readText(value.body || value.requestBody || value.bodyTemplate) || DEFAULT_HTTP_TTS_BODY;

  return {
    name,
    url,
    method,
    headers: normalizeHeaders(value.header ?? value.headers),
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

/** 下载并解析远程 HttpTTS 规则。URL 本身通常已带用户专属 token。 */
export async function importHttpTtsRulesFromUrl(url: string): Promise<HttpTtsImportResult> {
  const target = url.trim();

  if (!/^https?:\/\//i.test(target)) {
    throw new AppError('VALIDATION_FAILED', 'TTS 规则地址必须使用 http 或 https');
  }

  const response = await requestText(target, { maxBytes: 2 * 1024 * 1024 });

  if (response.status < 200 || response.status >= 300) {
    throw new AppError('NETWORK_ERROR', `下载 TTS 规则失败（HTTP ${response.status}）`);
  }

  return parseHttpTtsRules(response.text);
}
