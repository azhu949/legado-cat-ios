import { Directory, File, Paths } from 'expo-file-system';

import { DEFAULT_HTTP_TTS_BODY, type PersistedHttpTtsMethod } from '@/services/preferences';
import { parseHttpTtsHeaders } from '@/utils/httpTtsHeaders';

/**
 * HTTP TTS 引擎。
 *
 * 把正文套进用户填写的 URL / 请求体模板，请求接口拿到音频字节，
 * 写入缓存目录后交给音频播放器逐段播放。
 *
 * 模板占位符：
 * - {text} / {speakText} URL 编码后的正文，适合 query 与表单
 * - {rawText} 正文原文
 * - {jsonText} JSON 字符串转义后的正文（不含外层引号）
 * - {speed} 语速倍数，两位小数
 * - {speakSpeed} 阅读的整数语速，1 倍速为 10
 */

export type HttpTtsMethod = PersistedHttpTtsMethod;

export interface HttpTtsRequestConfig {
  url: string;
  method: HttpTtsMethod;
  headers: string;
  body: string;
}

const AUDIO_CACHE_DIRECTORY = 'readflow-tts';
export const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 20_000;
const URL_LENGTH_LIMIT = 8000;

export const HTTP_TTS_PLACEHOLDER_HINT =
  '正文可用 {text}（URL 编码）、{rawText}（原文）或 {jsonText}（JSON 转义）。语速可用 {speed}（1.5 倍传 1.50）或 {speakSpeed}（阅读规则，1.5 倍传 15）。';

export function renderHttpTtsTemplate(template: string, text: string, speed: number): string {
  const jsonText = JSON.stringify(text).slice(1, -1);

  return template.replace(
    /\{\{\s*(speakText|speakSpeed)\s*\}\}|\{(text|speakText|rawText|jsonText|speed|speakSpeed)\}/g,
    (match, legadoKey: string | undefined, key: string | undefined) => {
      switch (legadoKey ?? key) {
        case 'text':
        case 'speakText':
          return encodeURIComponent(text);
        case 'rawText':
          return text;
        case 'jsonText':
          return jsonText;
        case 'speed':
          return speed.toFixed(2);
        case 'speakSpeed':
          return String(Math.round(speed * 10));
        default:
          return match;
      }
    },
  );
}

function resolveAudioExtension(contentType: string): string {
  if (contentType.includes('wav')) {
    return 'wav';
  }

  if (contentType.includes('ogg') || contentType.includes('opus')) {
    return 'ogg';
  }

  if (contentType.includes('mp4') || contentType.includes('aac') || contentType.includes('m4a')) {
    return 'm4a';
  }

  return 'mp3';
}

/** 写入 TTS 音频缓存文件，返回本地地址；在线引擎共用同一缓存目录 */
export async function storeTtsAudioBytes(bytes: Uint8Array, extension: string): Promise<string> {
  const directory = new Directory(Paths.cache, AUDIO_CACHE_DIRECTORY);
  directory.create({ idempotent: true, intermediates: true });

  const file = new File(
    directory,
    `tts-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`,
  );

  file.create({ overwrite: true });
  try {
    await file.write(bytes);
    return file.uri;
  } catch (error) {
    deleteTtsAudioFile(file.uri);
    throw error;
  }
}

/** 只清理本次合成生成的文件，其他段落可能仍在播放或预加载。 */
export function deleteTtsAudioFile(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // 清理失败不影响续播，下次启动在线朗读时还会清理缓存目录。
  }
}

async function storeAudioFile(bytes: Uint8Array, contentType: string): Promise<string> {
  return storeTtsAudioBytes(bytes, resolveAudioExtension(contentType));
}

/** 开始新的朗读会话前清掉上一轮音频缓存，避免缓存目录无限增长 */
export function cleanupHttpTtsCache(): void {
  try {
    const directory = new Directory(Paths.cache, AUDIO_CACHE_DIRECTORY);

    if (!directory.exists) {
      return;
    }

    for (const entry of directory.list()) {
      try {
        entry.delete();
      } catch {
        // 单个文件删不掉不影响朗读
      }
    }
  } catch {
    // 缓存目录异常时忽略，下次写入会自动重建
  }
}

export async function requestHttpTtsAudio(
  config: HttpTtsRequestConfig,
  text: string,
  speed: number,
  signal?: AbortSignal,
): Promise<string> {
  if (signal?.aborted) throw new Error('已取消试听。');
  const url = renderHttpTtsTemplate(config.url, text, speed).trim();

  if (!url) {
    throw new Error('请先在朗读面板填写 HTTP TTS 接口地址。');
  }

  if (url.length > URL_LENGTH_LIMIT) {
    throw new Error('接口地址过长，请改用 POST 请求体传递正文。');
  }

  const headers = parseHttpTtsHeaders(config.headers);
  let body: string | undefined;

  if (config.method === 'POST') {
    body = renderHttpTtsTemplate(config.body.trim() || DEFAULT_HTTP_TTS_BODY, text, speed);

    if (!Object.keys(headers).some((key) => key.toLowerCase() === 'content-type')) {
      headers['Content-Type'] = 'application/json';
    }
  }

  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, REQUEST_TIMEOUT_MS);
  try {
    return await fetchHttpTtsAudio(url, config.method, headers, body, controller.signal);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

async function fetchHttpTtsAudio(
  url: string,
  method: HttpTtsMethod,
  headers: Record<string, string>,
  body: string | undefined,
  signal: AbortSignal,
): Promise<string> {
  let response: Response;

  try {
    response = await fetch(url, { method, headers, body, signal });
  } catch {
    if (signal.aborted) {
      throw new Error('HTTP TTS 接口请求超时，请检查接口地址与网络。');
    }

    throw new Error('HTTP TTS 接口请求失败，请检查接口地址与网络。');
  }

  if (!response.ok) {
    throw new Error(`HTTP TTS 接口返回 ${response.status}。`);
  }

  const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
  const looksLikeAudio =
    contentType.length === 0 || /audio|octet-stream|mpeg|mp3|wav|ogg|aac|mp4/.test(contentType);

  if (!looksLikeAudio) {
    const preview = (await response.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 80);

    throw new Error(`HTTP TTS 接口没有返回音频${preview ? `：${preview}` : '。'}`);
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  if (signal.aborted) throw new Error('请求已中止。');

  if (bytes.byteLength === 0) {
    throw new Error('HTTP TTS 接口返回了空音频。');
  }

  if (bytes.byteLength > MAX_AUDIO_BYTES) {
    throw new Error('单段音频超过 8MB，请缩短正文或降低音频码率。');
  }

  return storeAudioFile(bytes, contentType);
}
