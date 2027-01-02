import { base64Decode } from '@/engine/legado-js/encoding';
import type { ChapterCommentItem, ChapterCommentKind } from '@/services/chapterComments';

export interface ReviewPage {
  uri: string;
  kind: ChapterCommentKind;
  html?: string;
  preloadJs?: string;
  notice?: string;
}

export type ReviewPageLoader = (controller: AbortController) => Promise<ReviewPage | null>;

/** 点击时只根据明确的本地动作预判抽屉类型。网页地址和内容仍由书源回调提供。 */
export function imageReviewKind(
  action: string,
  url?: string,
  title?: string,
  reviewIcon?: boolean,
): ChapterCommentKind | null {
  if (url !== undefined && !/^https?:\/\//i.test(url.trim())) return null;
  const call = action
    .trim()
    .replace(/^(?:@js:|<js>)\s*/i, '')
    .replace(/;?\s*(?:<\/js>)?$/i, '');
  if (/^YuJianShowCmt\s*\(/i.test(call)) {
    // 含遇见的 -10 是作家说，-1 是章名气泡，null 是章末卡片。
    if (url === undefined) {
      const arg = /,\s*['"]?(-?\d+|null)['"]?\s*\)$/.exec(call)?.[1];
      if (!arg || arg === '-10') return null;
      return arg === 'null' || arg === '-1' ? 'chapter' : 'para';
    }
    const id = /[?&]paragraphId=([^&#]*)/i.exec(url)?.[1];
    if (id === '-10') return null;
    return !id || id === '-1' ? 'chapter' : 'para';
  }
  if (/^YuJianShowChapterSay\s*\(/i.test(call)) return 'chapter';
  if (/^showCmt\s*\(/i.test(call)) {
    if (/['"]本章说['"]\s*\)/.test(call) || reviewIcon) return 'chapter';
    if (/['"]本书讨论['"]\s*\)/.test(call)) return null;
    if (url !== undefined || /['"]段评['"]\s*\)/.test(call)) return 'para';
  }
  if (/(?:本章说|本章說|章评|章評)$/.test(title?.trim() ?? '')) return 'chapter';
  if (/(?:段评|段評)$/.test(title?.trim() ?? '')) return 'para';
  return null;
}

/** 只取数字气泡，不能把卡片里的日期、点赞数或 99+ 当作精确总数。 */
export function reviewBubbleCount(src: string): number | undefined {
  const prefix = 'data:image/svg+xml;base64,';
  if (!src.startsWith(prefix) || src.length > 32768) return;
  try {
    const svg = base64Decode(src.slice(prefix.length));
    const texts = svg.match(/<text\b[^>]*>[\s\S]*?<\/text>/gi);
    if (texts?.length !== 1) return;
    const count = Number(/>\s*(\d{1,7})\s*<\/text>/i.exec(texts[0])?.[1]);
    if (count > 0) return count;
  } catch {
    // 不规范的 SVG 不影响打开评论。
  }
}

export type ReviewSort = 'default' | 'hot' | 'latest';

export function reviewDateLabel(value: string | null) {
  if (!value) return '';
  const text = value.trim();
  if (!/^(?:\d{10}|\d{13})$/.test(text)) return text;
  const date = new Date(Number(text) * (text.length === 10 ? 1000 : 1));
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}年${month}月${day}日`;
}

export function reviewTime(value: string | null, now: number): number | null {
  if (!value) return null;
  const text = value.trim();
  if (/^\d{10}$/.test(text)) return Number(text) * 1000;
  if (/^\d{13}$/.test(text)) return Number(text);
  if (text === '刚刚') return now;
  if (/^\d{4}-\d\d-\d\dT/.test(text)) {
    const timestamp = Date.parse(text);
    if (Number.isFinite(timestamp)) return timestamp;
  }
  const relative = /^(\d+)\s*(秒|分钟|小时|天)前/.exec(text);
  if (relative) {
    const seconds: Record<string, number> = { 秒: 1, 分钟: 60, 小时: 3600, 天: 86400 };
    return now - Number(relative[1]) * seconds[relative[2]] * 1000;
  }
  const date =
    /^(\d{4})[-年/.](\d{1,2})[-月/.](\d{1,2})日?(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(text);
  if (!date) return null;
  const [, year, month, day, hour = '0', minute = '0', second = '0'] = date;
  const parsed = new Date(+year, +month - 1, +day, +hour, +minute, +second);
  if (parsed.getMonth() !== +month - 1 || parsed.getDate() !== +day) return null;
  return parsed.getTime();
}

export function sortReviews(comments: ChapterCommentItem[], sort: ReviewSort) {
  if (sort === 'default') return comments;
  if (sort === 'hot') {
    return [...comments].sort(
      (a, b) =>
        (b.likeCount ?? 0) - (a.likeCount ?? 0) ||
        (b.replyCount ?? b.replies?.length ?? 0) - (a.replyCount ?? a.replies?.length ?? 0),
    );
  }
  const now = Date.now();
  return comments
    .map((item) => ({ item, value: reviewTime(item.postedAt, now) }))
    .sort((a, b) => (b.value ?? -1) - (a.value ?? -1))
    .map(({ item }) => item);
}
