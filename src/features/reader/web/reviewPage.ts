import { z } from 'zod';

import type { ChapterCommentItem } from '@/services/chapterComments';

const webReviewLimit = 300;
const paginationSchema = z.enum(['more', 'retry', 'end', 'limited', 'unknown']);
const imageUrlSchema = z
  .string()
  .max(4096)
  .regex(/^https?:\/\//i);
const webImage = imageUrlSchema.nullable().catch(null);
const reviewFields = z.object({
  author: z.string().max(120).nullable(),
  content: z.string().max(12000),
  avatarUrl: webImage,
  imageUrl: webImage,
  postedAt: z.string().max(100).nullable(),
  region: z.string().trim().max(64).nullish().catch(null),
  likeCount: z.number().int().nonnegative().nullable(),
  replyCount: z.number().int().nonnegative().nullable(),
  badges: z.array(z.string().max(32)).max(4),
  badgeImages: z
    .array(z.object({ url: imageUrlSchema, aspectRatio: z.number().min(0.5).max(6) }))
    .max(4)
    .optional()
    .catch([]),
  replyToName: z.string().max(120).nullable(),
});
const snapshotSchema = z.object({
  type: z.literal('reader-reviews'),
  inlineReplies: z.boolean().optional(),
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
  inlineReplies?: boolean;
  total: number | null;
  pagination: z.infer<typeof paginationSchema>;
}

/** 网页只能回传受限的展示字段。分配本地行号，不把网页提供的 ID 用于书源请求或脚本。 */
export function parseWebReviews(message: string): WebReviewSnapshot | null {
  if (message.length > 1024 * 1024) return null;
  try {
    const result = snapshotSchema.safeParse(JSON.parse(message));
    if (!result.success) return null;
    const { rows, total, pagination, inlineReplies } = result.data;
    return {
      total,
      pagination,
      inlineReplies,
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
  // 含遇见的新旧版都用 /comments，章末卡片没有 paragraphId。只检查路由，不传出查询参数。
  const yuJian = /^\/comments\/?$/.test(location.pathname) &&
    /[?&]bookId=/.test(location.search) && /[?&]chapterId=/.test(location.search);
  const rowSelector = '.comment-item,.commentItem,.comment_item,.comment-row,.review-item,.cmt-item,.comment-card,[data-comment-id]' +
    (yuJian ? ',.c-item,.cmt-row,.comment,.cmt,.review,[data-review-id]' : '');
  const replyItem = '.reply-item,.replyItem,.reply_item,.sub-comment,.reply-row,.reply-card,.replies > .reply,.reply-list > .reply' +
    (yuJian ? ',.sub-comment-item,.sub-reply,.replyList > .reply,[data-reply-id]' : '');
  const replySelector = replyItem + (yuJian ? ',:is(.reply-list,.replies) > :is(.item,li)' : '');
  const replyScope = replySelector + ',.reply-list,.replies' +
    (yuJian ? ',.replyList,.sub-comments,.sub-replies-wrap,.sub-replies-list' : '');
  const collapsedReplies = '.sub-replies-wrap:not(.active)';
  const authorSelector = '.comment-username,.reply-username,.comment-author,.comment-name,.user-name,.username,.nickname,.nick-name,.userName,.nickName,.author,.name,.nick,.uname,.user-nick' +
    (yuJian ? ',.c-name,.c-user,.c-nick,.cmt-name,.reply-name,.comment-user,.user-nickname,.comment-nickname' : '');
  const commentText = '.comment-content,.comment-text,.review-content,.reply-content,.commentContent,.commentText,.cmt-content,.comment_content,.comment_text' +
    (yuJian ? ',.c-text,.c-content,.cmt-text,.reply-text,.review-text,.msg,.txt' : '');
  const bodySelector = commentText + ',.cnt,.content,.text,.body-text,.message,.comment-body,.reply-body';
  const photoSelector = '.comment-images img,.comment-image img,img.comment-image,.images img,.reply-images img';
  const badgeSelector = '.comment-tag,.badge,.user-tag' + (yuJian
    ? ',.tag,.level,.user-level,.medal,.fan-title,[class$="-tag"],[class$="-badge"],img[alt="tag" i],img[alt="badge" i]'
    : '');
  const likeSelector = '.comment-likes,.like-count,.likeCount,.likes,.like,.praise,.zan,.like-btn,[data-like-count]' +
    (yuJian ? ',.c-like,.c-likes,.agree,.agree-count,.like-num' : '');
  const replyCountSelector = '[data-reply-count],.expand-replies,.reply-count,.replyCount,.reply-btn,.reply-toggle,.replies-count,.reply-num';
  const visible = el => Boolean(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
  const text = (el, limit) => el && (el.textContent || '').trim().slice(0, limit) || null;
  // 楼中楼也可能使用相同的分页样式，不能拿它来判断或触发主列表翻页。
  function pageElements(selector) {
    return Array.from(document.querySelectorAll(selector)).filter(el =>
      !el.closest(rowSelector + ',' + replyScope) && !(yuJian && nodes.some(row => row.contains(el)))
    );
  }
  // 含遇见的末页提示可能只是列表后的普通文字。只看最后一条主评论之后的可见提示，
  // 避免正文或楼中楼里的“已经到底了”截断主列表。
  function hasEndNotice() {
    const lastRow = nodes[nodes.length - 1];
    if (!lastRow) return false;
    const isEnd = value => /^(?:已[经經]?到底部?|[没沒]有更多(?:评论|評論|段评|段評)?|已全部加载|已加载全部|已全部載入)(?:了|啦|哦)?$/
      .test(value.replace(/[\s·•—\-~～。！!…]/g, ''));
    const tail = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    tail.currentNode = lastRow;
    while (tail.nextNode()) {
      const node = tail.currentNode;
      if (lastRow.contains(node)) continue;
      const el = node.parentElement;
      if (!visible(el) || el.closest(rowSelector + ',' + replyScope + ',form,nav,header')) continue;
      if (!/[已没沒]/.test(node.nodeValue)) continue;
      if (isEnd(node.nodeValue)) return true;
      // 提示也可能被拆成相邻的 span，不向上读取包含整份评论列表的容器。
      const group = el.parentElement;
      if (group && !group.contains(lastRow) && isEnd(group.innerText || '')) return true;
    }
    return false;
  }
  function pageControls() {
    const controls = pageElements(
      '.load-more-comments,#loadMore,.load-more,.load-more-retry-btn,.pagination-retry-btn' +
      (yuJian ? ',button,[role="button"],#loadMoreBtn,.loadMore,.load-more-btn' : '')
    ).filter(visible);
    const end = pageElements('#noMore,.no-more,.no-more-comments').some(visible) ||
      controls.some(el => /[没沒]有更多|已到底|已全部加载|已加载全部|已全部載入/.test(el.textContent)) ||
      (yuJian && hasEndNotice());
    const button = controls.find(el => {
      if (!yuJian) return /加载更多|查看更多|重新加载|重试/.test(el.textContent);
      return !el.disabled && el.getAttribute('aria-disabled') !== 'true' &&
        /^\s*(?:(?:加载|加載|載入|查看)更多(?:评论|評論|段评|段評)?|重新加载|重新載入|重试|重試)\s*$/.test(el.textContent);
    });
    return { end, button };
  }
  const moreReplies = '.load-more-replies,.more-replies,.reply-more,' +
    ':is(.sub-replies-wrap,.sub-replies-list,.reply-list,.replies) :is(button,[role="button"])';
  const moreLabel = /^\s*(?:(?:加[载載]|載入|查看)更多|更多(?:\s|回复|回覆|$)|重[试試])/;
  // 列表末尾也会用普通 li 或 .item 包住分页按钮，不能把它当成一条子回复。
  function isReplyPager(row) {
    if (row.matches(replyItem)) return false;
    const button = row.matches(moreReplies) ? row : row.querySelector(moreReplies);
    return !!button && moreLabel.test(button.textContent) &&
      row.textContent.trim() === button.textContent.trim() &&
      !row.querySelector(authorSelector + ',' + photoSelector + ',time');
  }
  // 扫描和点击共用判断，避开子回复的按钮、收起按钮和普通的“回复”操作。
  function replyButton(row) {
    const available = el => {
      const owner = el.closest(replySelector);
      return (!owner || isReplyPager(owner)) && visible(el) && !el.disabled &&
        el.getAttribute('aria-disabled') !== 'true';
    };
    const toggles = '.expand-replies,.reply-toggle,.reply-btn';
    if (!yuJian) {
      const expand = el => available(el) && /展开|查看|加载更多|^\s*更多回复/.test(el.textContent);
      return Array.from(row.querySelectorAll('.load-more-replies')).find(expand) ||
        Array.from(row.querySelectorAll(toggles)).find(expand);
    }
    // 展开后主按钮可能仍显示原来的数量。只点子列表的加载按钮，不再切换主按钮。
    const more = Array.from(row.querySelectorAll(moreReplies)).find(el =>
      moreLabel.test(el.textContent) && available(el) && !el.closest(collapsedReplies));
    if (more || visible(row.querySelector('.sub-replies-wrap.active'))) return more;
    return Array.from(row.querySelectorAll(toggles + ',button,[role="button"],.more-replies,.reply-more'))
      .find(el => {
        if (!available(el) || el.closest(replyScope) || el.matches('.active,[aria-expanded="true"]')) return false;
        const label = el.textContent.trim();
        if (/收起|折[叠疊]|取消|[写寫]|[发發][表送]/.test(label)) return false;
        if (el.matches('button.reply-btn')) {
          const total = count(el.dataset.replyCount || label);
          if (total !== null) return total > 0;
        }
        return (el.matches(toggles) && /^(?:展[开開]|查看|加载更多|更多回复)/.test(label)) ||
          /^(?:展[开開]|查看|更多|加[载載]|載入).{0,16}(?:回复|回覆)/.test(label);
      });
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
  // 仅用完整的时间标签补缺，避免把“今天 一起看书”等正文当作时间。
  const timeLabel = /^(?:刚刚|剛剛|昨天|今天|\d+\s*(?:秒|分钟|分鐘|小时|小時|天|日)前|(?:\d{4}[-年/.])?\d{1,2}[-月/.]\d{1,2}日?)(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?(?:\s*[·•]\s*\S{1,16})?$/;
  // 有些评论卡片只用普通块元素分隔昵称、正文和时间。只在候选行内取可见文本，
  // 跳过操作栏、隐藏模板和子回复，避免把页面标题或登录提示作为评论回传。
  function cardFields(row, author, body, time, avatar) {
    const parts = [];
    const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    const skip = 'script,style,button,[role="button"],form,.load-more-replies,.reply-more,.more-replies,' +
      badgeSelector + ',' + likeSelector + ',' + replyCountSelector;
    let postedAt = text(time, 100);
    while (walker.nextNode()) {
      const el = walker.currentNode.parentElement;
      const value = walker.currentNode.nodeValue.trim();
      if (!value || el.closest(skip) || !visible(el)) continue;
      const owner = el.closest(replyScope);
      if (owner && owner !== row && row.contains(owner)) continue;
      if (author?.contains(el) || time?.contains(el)) continue;
      if (!postedAt && !body?.contains(el) && timeLabel.test(value)) {
        postedAt = value.slice(0, 100);
      } else if (!/^(?:回复|回覆|点赞|點讚|赞|讚|展开|展開|收起|举报|檢舉)$/.test(value)) {
        parts.push({ el, value });
      }
    }
    if (!author && !postedAt && !avatar) return null;
    let name = text(author, 120);
    if (!name && parts.length > 1 && !body?.contains(parts[0].el)) name = parts.shift().value.slice(0, 120);
    if (!name && !body) return null;
    return { author: name, postedAt, content: parts.map(part => part.value).join('\n').slice(0, 12000) };
  }
  // 含遇见三列行没有固定的行类名。昵称、正文和时间分别占中间列的三个相邻段落。
  function columnLayout(name) {
    if (!name) return null;
    const head = name.parentElement;
    const info = head.parentElement;
    const body = head.nextElementSibling;
    const meta = body?.nextElementSibling;
    // 子回复左列留空，头像在昵称前，右列的赞数没有 like-num 类名。
    const sub = info?.parentElement?.matches('.sub-comment-item');
    const face = sub ? head : info?.previousElementSibling;
    const like = info?.nextElementSibling?.querySelector(sub ? ':scope > span' : ':scope > span.like-num');
    if (!face || !like || !body?.matches('p') || !meta?.matches('p')) return null;
    return { row: info.parentElement, face, name, head, body, meta, like };
  }
  function bodyText(body) {
    const copy = body.cloneNode(true);
    if (yuJian) {
      copy.querySelectorAll(replyScope + ',' + badgeSelector + ',[hidden],[aria-hidden="true"],.reply-more,.more-replies').forEach(el => el.remove());
      copy.querySelectorAll('div + div,p + p').forEach(el => el.before('\n'));
    }
    copy.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
    copy.querySelectorAll('img').forEach(img => img.replaceWith(img.alt || ''));
    copy.querySelectorAll('script,style,button,.reply-list,.replies,.expand-content,.comment-footer,.comment-header,.reply-header,.reply-meta,.expand-replies,.load-more-replies').forEach(el => el.remove());
    const content = text(copy, 12000) || '';
    if (!yuJian || !body.closest(replySelector)) return content;
    // 正文紧接“回复 @昵称：”，只去掉冒号后的换行和缩进，保留正文内部的排版。
    return content.replace(/^((?:回复|回覆)\s*[@＠][^\n:：]+[:：])[\s\u200b]+/, '$1');
  }
  function imageBadges(images) {
    return images.slice(0, 4).flatMap(el => {
      const url = image(el);
      const ratio = el.naturalHeight ? el.naturalWidth / el.naturalHeight : el.width / el.height;
      return url ? [{ url, aspectRatio: Math.min(6, Math.max(0.5, ratio || 2)) }] : [];
    });
  }
  function readColumns({ face, name, head, body, meta, like }) {
    if (!visible(body)) return null;
    const content = bodyText(body);
    const imageUrl = image(Array.from(body.querySelectorAll('img')).find(el =>
      visible(el) && !el.closest('.emoji,' + badgeSelector) && (!el.alt || el.matches(photoSelector))
    ));
    if (!content && !imageUrl) return null;
    const time = meta.querySelector(':scope > span:first-child > span:first-child');
    const region = time?.nextElementSibling;
    const regionText = region?.matches('span') && visible(region) ? text(region, 64) : null;
    const reply = meta.querySelector('button.reply-btn');
    return {
      author: text(name, 120), content, imageUrl,
      avatarUrl: image(Array.from(face.querySelectorAll('img:not(.tag)')).find(visible)),
      badgeImages: imageBadges(Array.from(head.querySelectorAll('img.tag')).filter(visible)),
      badges: [],
      postedAt: visible(time) ? text(time, 100) : null,
      region: regionText?.replace(/^[·•|｜\s]+/, '') || null,
      likeCount: visible(like) ? count(like.textContent) : null,
      replyCount: visible(reply) ? count(reply.dataset.replyCount || reply.textContent) : null,
      replyToName: null
    };
  }
  function read(row) {
    // 不让子回复里的昵称、点赞数等补到主评论上。
    const all = selector => Array.from(row.querySelectorAll(selector)).filter(el => {
      const owner = el.closest(yuJian ? replyScope : replySelector);
      return (!owner || owner === row || !row.contains(owner)) && (!yuJian || visible(el));
    });
    const first = selector => all(selector)[0];
    if (yuJian) {
      const layout = columnLayout(first('p > span.user-name'));
      if (layout && row.contains(layout.row)) return readColumns(layout);
    }
    const name = yuJian
      ? all(authorSelector).find(el => !el.querySelector(authorSelector) && !el.closest(badgeSelector))
      : first(authorSelector);
    const time = first('time,.reply-meta span,.comment-time,.create-time,.post-time,.time,.date,.timestamp,.comment-date' +
      (yuJian ? ',.c-time,.cmt-time,.reply-time,.publish-time' : '')) || first('.comment-meta');
    // 含遇见的用户信息区也可能叫 content，里面有昵称和多张 alt="tag" 的徽章。
    // 先排除身份和操作区域，再找正文；不能把昵称和 tag 占位字当成评论。
    const isBody = el => !el.contains(name) && !name?.contains(el) && !el.contains(time) && !time?.contains(el) &&
      !el.querySelector(badgeSelector + ',.avatar') && !el.closest(
        'header,footer,button,.user-info,.comment-header,.reply-header,.comment-footer,.reply-meta,' +
        badgeSelector + ',' + likeSelector + ',' + replyCountSelector
      );
    const body = yuJian
      ? all(commentText + ',.comment-body,.reply-body,.body-text').find(isBody) ||
        all('.cnt,.content,.text,.message,p,.prose').find(el => isBody(el) && (time || !timeLabel.test((el.innerText || '').trim())))
      : first(commentText) || first('.cnt,.content,.text,.body-text,.message') || first('.comment-body,.reply-body');
    const imageUrl = image(first(photoSelector) ||
      (yuJian && body && all('img').find(el => body.contains(el) && !el.alt && !el.closest(badgeSelector + ',.emoji,.avatar'))));
    if (!yuJian && !body && !imageUrl) return null;
    const avatar = first('.comment-avatar img,.reply-avatar img,.avatar img,img.avatar,img.user-avatar,.user-avatar img,img[class*="avatar"]') ||
      (yuJian && all('img').find(el => !body?.contains(el) && !el.closest(badgeSelector + ',.images,.comment-images,.comment-image,.reply-images')));
    const fields = yuJian && (!name || !body || !time) ? cardFields(row, name, body, time, avatar) : null;
    const identity = yuJian && name ? name.cloneNode(true) : name;
    if (yuJian) identity?.querySelectorAll(badgeSelector + ',img,button,time').forEach(el => el.remove());
    const author = text(identity, 120) || fields?.author;
    const postedAt = text(time, 100) || fields?.postedAt;
    const content = body ? bodyText(body) : fields?.content || '';
    const like = first(likeSelector);
    const reply = first(replyCountSelector) || (yuJian && replyButton(row));
    if (!content && !imageUrl) return null;
    if (!author && !postedAt && !like && !reply && !first('.load-more-replies')) return null;
    const badgeImages = yuJian ? imageBadges(all('img').filter(el => el.closest(badgeSelector))) : undefined;
    return {
      author: author || null, content, postedAt: postedAt || null, imageUrl, badgeImages,
      avatarUrl: image(avatar),
      likeCount: count(like && (like.dataset.likeCount || like.textContent)),
      replyCount: count(reply && (reply.dataset.replyCount || reply.textContent)),
      badges: all(badgeSelector).filter(el => !el.querySelector(badgeSelector)).map(el => text(el, 32)).filter(Boolean).slice(0, 4),
      replyToName: text(first('.reply-to-username,.reply-to-name'), 120)
    };
  }
  function cardCandidates() {
    const lists = '#comments,#commentList,#commentsList,#comment-list,.comments,.comment-list,.comments-list,.commentList,#list,.list';
    const item = rowSelector + ',:is(' + lists + ') > :is(div,section,article,li)';
    const card = 'article,li,.item,.card,.entry,.comment-box';
    const found = new Set();
    const leaves = new Set();
    const branches = new Map();
    // 上限只计最内层候选。新候选替代外层时，祖先已统计过该分支。
    function addRow(row) {
      if (found.has(row)) return;
      found.add(row);
      if (branches.has(row)) return;
      leaves.add(row);
      for (let p = row.parentElement; p && p !== document.body; p = p.parentElement) {
        const count = branches.get(p) || 0;
        branches.set(p, count + 1);
        if (count || leaves.delete(p)) break;
      }
    }
    // 同一行的头像、昵称和徽章都归到完整的三列行，避免后面的去重只留下信息列。
    const columns = new Set();
    for (const name of document.querySelectorAll('p > span.user-name')) {
      if (columns.size > limit) break;
      const layout = columnLayout(name);
      if (layout && visible(name) && !name.closest(replyScope)) columns.add(layout.row);
    }
    const anchors = item + ',' + card + ',' + authorSelector + ',img,time,.avatar,.time,.date,.c-time';
    for (const el of document.querySelectorAll(anchors)) {
      if (leaves.size > limit) break;
      if (el.closest(replyScope + ',form,nav,button,header.top-header') || !visible(el)) continue;
      let row = columns.size ? el : null;
      while (row && !columns.has(row)) row = row.parentElement;
      if (row) {
        addRow(row);
        continue;
      }
      row = el.closest(item) || el.closest(card);
      // 没有行类名时，从头像、昵称或时间找到所属的列表项。
      if (!row) {
        let parent = el.parentElement;
        for (let i = 0; i < 6 && parent && parent !== document.body; i++, parent = parent.parentElement) {
          if (parent.matches(lists + ',main,header') || parent.querySelector('nav,form,' + item)) break;
          if (parent.querySelector(bodySelector + ',p') ||
              (parent.children.length > 1 && parent.innerText.split('\n').filter(s => s.trim() && !timeLabel.test(s.trim())).length >= 2)) {
            row = parent;
            break;
          }
        }
      }
      if (!row || row.matches(lists) || row.querySelector('input[type="password"]')) continue;
      // 某些页面将正文块本身也命名为 comment，它不能取代含有头像和昵称的整行。
      if (row.matches('.comment,.review,.cmt') && !row.querySelector(authorSelector + ',img,time,.time')) continue;
      addRow(row);
    }
    // 同一卡片的三列主评和回复列表可能并列，正文里的 .comment 也可能被识别为候选。
    // 只在单条评论内向外补全范围，遇到包含多条评论的容器就停下。
    const items = [];
    for (const leaf of leaves) {
      let row = leaf;
      for (let p = leaf.parentElement; p && p !== document.body; p = p.parentElement) {
        if (branches.get(p) > 1) break;
        if (!found.has(p)) continue;
        if ((!row.querySelector(authorSelector) && p.querySelector(authorSelector)) ||
            (!row.querySelector(replyScope) && p.querySelector(replyScope))) row = p;
      }
      items.push(row);
    }
    return items;
  }
  function candidates() {
    if (yuJian) return cardCandidates();
    for (const selector of [rowSelector, '.comment,.review,.cmt,.comments > li,.comment-list > li,#commentList > li']) {
      const items = Array.from(document.querySelectorAll(selector)).filter(el =>
        !el.closest(replyScope) && !el.parentElement?.closest(selector) && visible(el)
      );
      if (items.length) return items;
    }
    // 兼容以普通列表或无类名容器包住作者和内容的评论页。
    const found = new Set();
    for (const author of Array.from(document.querySelectorAll(authorSelector)).slice(0, limit + 1)) {
      if (!visible(author) || author.closest(replyScope)) continue;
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
      row.replies = Array.from(node.querySelectorAll(replySelector))
        .filter(el => !yuJian || (visible(el) && !el.closest(collapsedReplies) && !isReplyPager(el)))
        .slice(0, 80).map(read).filter(Boolean);
      rows.push(row);
      next.push(node);
    }
    const empty = document.querySelector('.empty-state,.no-comments,.empty' + (yuJian ? ',#empty,.empty-text,#emptyState' : ''));
    if (!rows.length && !(visible(empty) && /(?:暂无|暫無|还没有|還沒有)(?:评论|評論|段评|段評|本章说|本章說)/.test(empty.textContent))) return;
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
      pagination = button && /重新加载|重新載入|重试|重試/.test(button.textContent) ? 'retry' : 'more';
    }
    const message = JSON.stringify({ type: 'reader-reviews', rows, total, pagination, inlineReplies: yuJian });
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
      if (yuJian) {
        // 独立滚动列表不会收到 window 的滚动事件。
        for (let el = nodes[nodes.length - 1]?.parentElement; el && el !== document.body; el = el.parentElement) {
          if (!/auto|scroll/.test(getComputedStyle(el).overflowY) || el.scrollHeight <= el.clientHeight) continue;
          if (el.scrollTop + el.clientHeight >= el.scrollHeight - 1) el.dispatchEvent(new Event('scroll'));
          else el.scrollTop = el.scrollHeight;
          return;
        }
      }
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
      // 含遇见可直接点击。滚动到最后一条会额外触发页面的主列表翻页。
      if (!yuJian) node.scrollIntoView({block:'center'});
      if (button) button.click();
      else window.ReactNativeWebView.postMessage(JSON.stringify('reader-show-replies'));
    }
  };
  new MutationObserver(() => {
    if (!timer) timer = setTimeout(() => { timer = null; scan(); }, 150);
  }).observe(document.body, {
    subtree: true, childList: true, characterData: true, attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'disabled', 'aria-disabled', 'aria-expanded', 'src', 'data-src', 'alt', 'data-total-count', 'data-reply-count']
  });
  scan();
})(); true;
`;
