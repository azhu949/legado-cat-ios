import { base64Decode, base64Encode } from '@/engine/legado-js/encoding';

/** 是否为 legado:// 深链 */
export function isLegadoDeepLink(raw: string): boolean {
  return /^legado:/i.test(raw);
}

/** 是否为 legado://import/bookSource 深链 */
export function isLegadoBookSourceLink(raw: string): boolean {
  return /^legado:\/\/import\/bookSource(?:[/?#]|$)/i.test(raw);
}

/** 是否为 Legado 在线 HTTP TTS 导入深链。 */
export function isLegadoHttpTtsLink(raw: string): boolean {
  return /^legado:\/\/import\/httpTTS(?:[/?#]|$)/i.test(raw);
}

/** 路由可能重复解码查询参数。用 URL 安全的 Base64 原样传递内层地址。 */
export function httpTtsImportParams(url: string) {
  const url64 = base64Encode(url).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return { mode: 'deeplink', url64, ts: String(Date.now()) };
}

export function readHttpTtsImportUrl(params: { url64?: string; url?: string }): string {
  if (typeof params.url64 === 'string') {
    if (!/^[a-zA-Z0-9_-]+$/.test(params.url64)) return '';
    return base64Decode(params.url64.replace(/-/g, '+').replace(/_/g, '/')).trim();
  }
  // 兼容已有页面的 url 参数，路由已经解开了外层编码。
  return typeof params.url === 'string' ? params.url.trim() : '';
}

/** 从 legado:// 链接读取 import 路径，大小写不敏感。 */
export function readLegadoImportPath(raw: string): string | null {
  const match = /^legado:\/\/import\/([^/?#]+)/i.exec(raw.trim());
  return match?.[1] ? match[1].toLowerCase() : null;
}

/** 从 legado:// 分享链接里取出 src 参数 */
export function readLegadoDeepLinkSource(raw: string): string | null {
  const queryIndex = raw.indexOf('?');

  if (queryIndex < 0) {
    return null;
  }

  const query = raw.slice(queryIndex + 1);
  const match = /(?:^|&)src=([^&]+)/i.exec(query);

  if (match?.[1]) {
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }

  // 少数分享链接直接把地址放在 ? 之后
  if (/^https?:\/\//i.test(query)) {
    return query;
  }

  return null;
}
