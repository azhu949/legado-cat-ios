import {
  httpTtsImportParams,
  isLegadoBookSourceLink,
  isLegadoDeepLink,
  isLegadoHttpTtsLink,
  readLegadoDeepLinkSource,
} from '@/utils/legadoDeepLink';

/**
 * 承接外部 legado:// 链接。
 *
 * Legado 分享链接的 host / path 不是本应用路由（如 legado://import/bookSource?src=...），
 * 书源导入链接改写到书源导入页并带上 mode=deeplink 与 url，由页面回填地址等待用户确认后手动导入；
 * 其它 legado:// 链接也落到导入页，避免进入未匹配路由。
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    if (!isLegadoDeepLink(path)) {
      return path;
    }

    const sourceUrl = isLegadoBookSourceLink(path) ? readLegadoDeepLinkSource(path) : null;

    if (isLegadoHttpTtsLink(path)) {
      const ruleUrl = readLegadoDeepLinkSource(path);

      if (ruleUrl && /^https?:\/\//i.test(ruleUrl)) {
        const { mode, url64, ts } = httpTtsImportParams(ruleUrl);
        return `/tts-engines?mode=${mode}&url64=${url64}&ts=${ts}`;
      }

      return '/tts-engines';
    }

    if (!sourceUrl || !/^https?:\/\//i.test(sourceUrl)) {
      return '/source/import';
    }

    return `/source/import?mode=deeplink&url=${encodeURIComponent(sourceUrl)}&ts=${Date.now()}`;
  } catch {
    return '/source/import';
  }
}
