import { z } from 'zod';

import type { ChapterCommentItem } from '@/services/chapterComments';

const webReviewLimit = 300;
const paginationSchema = z.enum(['more', 'retry', 'end', 'limited', 'unknown']);
const webImage = z
  .string()
  .max(4096)
  .regex(/^https?:\/\//i)
  .nullable()
  .catch(null);
const reviewFields = z.object({
  author: z.string().max(120).nullable(),
  content: z.string().max(12000),
  avatarUrl: webImage,
  imageUrl: webImage,
  postedAt: z.string().max(100).nullable(),
  likeCount: z.number().int().nonnegative().nullable(),
  replyCount: z.number().int().nonnegative().nullable(),
  badges: z.array(z.string().max(32)).max(4),
  replyToName: z.string().max(120).nullable(),
});
const snapshotSchema = z.object({
  type: z.literal('reader-reviews'),
  rows: z
    .array(
      reviewFields.extend({
        replies: z.array(reviewFields).max(80),
        hasMoreReplies: z.boolean().optional(),
      }),
    )
    .max(webReviewLimit),
  total: z.number().int().nonnegative().nullable(),
  pagination: paginationSchema,
});

export interface WebReviewSnapshot {
  comments: ChapterCommentItem[];
  total: number | null;
  pagination: z.infer<typeof paginationSchema>;
}

/** 网页只能回传受限的展示字段。分配本地行号，不把网页提供的 ID 用于书源请求或脚本。 */
export function parseWebReviews(message: string): WebReviewSnapshot | null {
  if (message.length > 1024 * 1024) return null;
  try {
    const result = snapshotSchema.safeParse(JSON.parse(message));
    if (!result.success) return null;
    const { rows, total, pagination } = result.data;
    return {
      total,
      pagination,
      comments: rows.map((row, index) => ({
        ...row,
        id: 'web:' + index,
        replies: row.replies.map((reply, i) => ({ ...reply, id: 'web:' + index + ':' + i })),
      })),
    };
  } catch {
    return null;
  }
}

/**
 * 在书源原页面内读取已渲染的评论。保留它自己的请求、翻页和回复加载逻辑，
 * 不读取页面脚本、登录信息或整页 HTML。动态渲染与分页共用一个观察器。
 */
export const reviewPageScript = String.raw`
(function () {
  if (window !== window.top || window.__readerReviews) return;
  const limit = ${webReviewLimit};
  const rowSelector = '.comment-item,.commentItem,.comment_item,.comment-row,.review-item,.cmt-item,.comment-card,[data-comment-id]';
  const replySelector = '.reply-item,.replyItem,.reply_item,.sub-comment,.reply-row,.reply-card,.replies > .reply,.reply-list > .reply';
  const authorSelector = '.comment-username,.reply-username,.comment-author,.comment-name,.user-name,.username,.nickname,.nick-name,.userName,.nickName,.author,.name,.nick,.uname,.user-nick';
  const commentText = '.comment-content,.comment-text,.review-content,.reply-content,.commentContent,.commentText,.cmt-content,.comment_content,.comment_text';
  const bodySelector = commentText + ',.cnt,.content,.text,.body-text,.message,.comment-body,.reply-body';
  const visible = el => Boolean(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
  const text = (el, limit) => el && (el.textContent || '').trim().slice(0, limit) || null;
  // 楼中楼也可能使用相同的分页样式，不能拿它来判断或触发主列表翻页。
  function pageElements(selector) {
    return Array.from(document.querySelectorAll(selector)).filter(el =>
      !el.closest(rowSelector + ',' + replySelector + ',.reply-list,.replies')
    );
  }
  function pageControls() {
    const controls = pageElements(
      '.load-more-comments,#loadMore,.load-more,.load-more-retry-btn,.pagination-retry-btn'
    ).filter(visible);
    const end = pageElements('#noMore,.no-more,.no-more-comments').some(visible) ||
      controls.some(el => /没有更多|已到底|已全部加载|已加载全部/.test(el.textContent));
    const button = controls.find(el => /加载更多|查看更多|重新加载|重试/.test(el.textContent));
    return { end, button };
  }
  // 扫描和点击共用判断，避开子回复的按钮、收起按钮和普通的“回复”操作。
  function replyButton(row) {
    const available = el => !el.closest(replySelector) && visible(el) && !el.disabled &&
      el.getAttribute('aria-disabled') !== 'true' && /展开|查看|加载更多|^\s*更多回复/.test(el.textContent);
    return Array.from(row.querySelectorAll('.load-more-replies')).find(available) ||
      Array.from(row.querySelectorAll('.expand-replies,.reply-toggle,.reply-btn')).find(available);
  }
  function count(value) {
    const match = String(value || '').replace(/[,，]/g, '').match(/(\d+(?:\.\d+)?)\s*([万千wWkK]?)/);
    if (!match) return null;
    return Math.round(Number(match[1]) * (/[万wW]/.test(match[2]) ? 10000 : /[千kK]/.test(match[2]) ? 1000 : 1));
  }
  function image(el) {
    if (!el) return null;
    const src = el.dataset.src || el.currentSrc || el.getAttribute('src');
    if (!src) return null;
    try {
      const url = new URL(src, document.baseURI);
      return /^https?:$/.test(url.protocol) ? url.href : null;
    } catch { return null; }
  }
  function read(row) {
    // 不让子回复里的昵称、点赞数等补到主评论上。
    const all = selector => Array.from(row.querySelectorAll(selector)).filter(el => {
      const owner = el.closest(replySelector);
      return !owner || owner === row;
    });
    const first = selector => all(selector)[0];
    const body = first(commentText) || first('.cnt,.content,.text,.body-text,.message') || first('.comment-body,.reply-body');
    const author = text(first(authorSelector), 120);
    const imageUrl = image(first('.comment-images img,.comment-image img,img.comment-image,.images img,.reply-images img'));
    if (!body && !imageUrl) return null;
    const copy = body && body.cloneNode(true);
    if (copy) {
      copy.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
      copy.querySelectorAll('img').forEach(img => img.replaceWith(img.alt || ''));
      copy.querySelectorAll('script,style,button,.reply-list,.replies,.expand-content,.comment-footer,.comment-header,.reply-header,.reply-meta,.expand-replies,.load-more-replies').forEach(el => el.remove());
    }
    const content = text(copy, 12000) || '';
    const time = first('time,.reply-meta span,.comment-time,.create-time,.post-time,.time,.date,.timestamp,.comment-date') || first('.comment-meta');
    const postedAt = text(time, 100);
    const like = first('.comment-likes,.like-count,.likeCount,.likes,.like,.praise,.zan,.like-btn,[data-like-count]');
    const reply = first('[data-reply-count],.expand-replies,.reply-count,.replyCount,.reply-btn,.reply-toggle,.replies-count,.reply-num');
    if (!content && !imageUrl) return null;
    if (!author && !postedAt && !like && !reply && !first('.load-more-replies')) return null;
    return {
      author, content, postedAt, imageUrl,
      avatarUrl: image(first('.comment-avatar img,.reply-avatar img,.avatar img,img.avatar,img.user-avatar,.user-avatar img,img[class*="avatar"]')),
      likeCount: count(like && (like.dataset.likeCount || like.textContent)),
      replyCount: count(reply && (reply.dataset.replyCount || reply.textContent)),
      badges: all('.comment-tag,.badge,.user-tag').slice(0, 4).map(el => text(el, 32)).filter(Boolean),
      replyToName: text(first('.reply-to-username,.reply-to-name'), 120)
    };
  }
  function candidates() {
    for (const selector of [rowSelector, '.comment,.review,.cmt,.comments > li,.comment-list > li,#commentList > li']) {
      const items = Array.from(document.querySelectorAll(selector)).filter(el =>
        !el.closest(replySelector + ',.reply-list,.replies') && !el.parentElement?.closest(selector) && visible(el)
      );
      if (items.length) return items;
    }
    // 兼容以普通列表或无类名容器包住作者和内容的评论页。
    const found = new Set();
    for (const author of Array.from(document.querySelectorAll(authorSelector)).slice(0, limit + 1)) {
      if (!visible(author) || author.closest(replySelector + ',.reply-list,.replies')) continue;
      let row = author.parentElement;
      for (let i = 0; i < 4 && row && row !== document.body; i++, row = row.parentElement) {
        if (!row.querySelector(bodySelector)) continue;
        if (row.querySelectorAll(authorSelector).length === 1) found.add(row);
        break;
      }
    }
    return Array.from(found);
  }
  let nodes = [], last = '', timer;
  function scan() {
    const next = [], rows = [];
    const items = candidates();
    for (const node of items.slice(0, limit)) {
      const row = read(node);
      if (!row) continue;
      row.hasMoreReplies = Boolean(replyButton(node));
      row.replies = Array.from(node.querySelectorAll(replySelector)).slice(0, 80).map(read).filter(Boolean);
      rows.push(row);
      next.push(node);
    }
    const empty = document.querySelector('.empty-state,.no-comments,.empty');
    if (!rows.length && !(visible(empty) && /暂无(?:评论|段评|本章说)|还没有评论|暫無評論/.test(empty.textContent))) return;
    nodes = next;
    const { end, button } = pageControls();
    // 光遇本章说有常驻的 loadingMore，段评只在翻页时创建骨架屏。
    // 两者都监听滚动，只有 noMore 显示出来才表示网页确认到底。
    const paragraphPager = Boolean(
      document.querySelector('#commentList') && document.querySelector('#noMore') &&
      document.querySelector('#paginationError,#paragraphQuote')
    );
    const scrollLoader = paragraphPager || pageElements('#loadingMore,.loading-more').length > 0;
    const counter = pageElements('[data-total-count],.comment-count,.comments-count,#commentCount,.total-count')[0];
    const header = text(document.querySelector('#headerTitle'), 60);
    const headerCount = header && /^[\d,，]+\s*条评论$/.test(header) ? count(header) : null;
    // 未提供总数时，段评网页也会把首屏条数写进标题。不能据此把第一页当成末页。
    const total = count(counter && (counter.dataset.totalCount || counter.textContent)) ??
      (headerCount > rows.length || (end && headerCount === rows.length) ? headerCount : null);
    let pagination = 'unknown';
    if (items.length > limit) pagination = 'limited';
    else if (end || (!button && !scrollLoader && total === rows.length)) pagination = 'end';
    else if (rows.length === limit) pagination = 'limited';
    else if (rows.length && (button || scrollLoader)) {
      pagination = button && /重新加载|重试/.test(button.textContent) ? 'retry' : 'more';
    }
    const message = JSON.stringify({ type: 'reader-reviews', rows, total, pagination });
    if (last !== message && message.length <= 1048576) {
      last = message;
      window.ReactNativeWebView.postMessage(message);
    }
  }
  window.__readerReviews = {
    more() {
      const { end, button } = pageControls();
      if (end) return scan();
      if (button) return button.click();
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1) {
        window.dispatchEvent(new Event('scroll'));
      } else {
        window.scrollTo(0, document.documentElement.scrollHeight);
      }
    },
    replies(i) {
      const node = nodes[i];
      if (!node) return;
      const button = replyButton(node);
      node.scrollIntoView({block:'center'});
      if (button) button.click();
      else window.ReactNativeWebView.postMessage(JSON.stringify('reader-show-replies'));
    }
  };
  new MutationObserver(() => {
    if (!timer) timer = setTimeout(() => { timer = null; scan(); }, 150);
  }).observe(document.body, {
    subtree: true, childList: true, characterData: true, attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'disabled', 'aria-disabled', 'src', 'data-total-count', 'data-reply-count']
  });
  scan();
})(); true;
`;
