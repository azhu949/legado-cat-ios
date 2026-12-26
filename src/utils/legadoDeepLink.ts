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
