import type { Book } from '@/domain';
import { base64Decode, base64Encode } from '../legado-js/encoding';
import { legadoBookTypeOf, validateLegadoBookType } from './legadoConfig';

/** 光遇聚合把单本书的渠道和类型写入详情、目录和章节的 data: 载荷。 */
export function readAggregateBookData(url: string | null | undefined) {
  const encoded = url && /^data:[^,]*;base64,([A-Za-z0-9+/=]+)/i.exec(url.trim())?.[1];
  if (!encoded) return null;
  try {
    const data: unknown = JSON.parse(base64Decode(encoded));
    return data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * 光遇的 gysearch 一次只查一个分类。仅补全已识别的搜索请求，保留页码、
 * 强制搜索等原始参数，按目标分类读取渠道，不修改书源保存的搜索模式。
 */
export function aggregateSearchUrls(
  request: { url: string; responseType?: string },
  variables: Record<string, unknown>,
): string[] {
  const urls = [request.url];
  if (request.responseType !== 'gysearch') return urls;

  const data = readAggregateBookData(request.url);
  if (
    !data ||
    typeof data.key !== 'string' ||
    /^[xtmd][:：]/i.test(data.key) ||
    typeof data.sourcesKey !== 'string' ||
    (data.tab !== '小说' && data.tab !== '听书')
  ) {
    return urls;
  }

  const tab = data.tab === '小说' ? '听书' : '小说';
  const settings = variables['更多设置'];
  const channel =
    settings && typeof settings === 'object' ? (settings as Record<string, unknown>)[tab] : null;
  const sourcesKey = typeof channel === 'string' && channel.trim() ? channel : '全部';
  const payload = base64Encode(JSON.stringify({ ...data, tab, sourcesKey }));
  urls.push(request.url.slice(0, request.url.indexOf(',') + 1) + payload);
  return urls;
}

function isAudioEntry(value: unknown) {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return item.tab === '听书' && item.book_id != null && ('source' in item || 'sources' in item);
}

/** 只接受单本书的明确分类，不根据全局搜索选项、简介或正文里的链接推断。 */
export function resolveOnlineBookType(
  value: unknown,
  bookUrl: string | null | undefined,
  item?: unknown,
): number | null {
  const type = validateLegadoBookType(value);
  if (type !== null && type !== legadoBookTypeOf(0)) return type;
  return isAudioEntry(item) || isAudioEntry(readAggregateBookData(bookUrl))
    ? legadoBookTypeOf(1)
    : type;
}

/** 兼容旧版已保存为文本的聚合书，早期书址不含类型时再检查目录。 */
export function storedOnlineBookType(book: Pick<Book, 'sourceType' | 'originUrl' | 'tocUrl'>) {
  const type = resolveOnlineBookType(book.sourceType, book.originUrl);
  return book.tocUrl && book.tocUrl !== book.originUrl
    ? resolveOnlineBookType(type, book.tocUrl)
    : type;
}
