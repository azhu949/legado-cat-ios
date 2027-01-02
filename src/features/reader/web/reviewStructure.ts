import { z } from 'zod';

// 只允许描述布局的词，跳过未知类名、动态 ID、网址和所有原始文本。
const tag =
  /^(?:body|main|aside|section|article|header|footer|div|span|p|ul|ol|li|img|svg|i|a|em|b|strong|small|time|button|br|picture|canvas|iframe|other)$/;
const word =
  /^(?:c|cm|cmt|r|msg|comment|comments|review|reviews|reply|replies|sub|child|children|quote|paragraph|box|card|item|list|row|wrap|wrapper|container|area|section|block|line|inner|outer|main|top|bottom|left|right|head|header|foot|footer|meta|user|author|info|avatar|name|nick|nickname|username|uname|tag|tags|title|label|badge|badges|level|lv|vip|fan|fans|medal|icon|image|img|pic|emoji|text|txt|content|cnt|body|message|desc|detail|rich|date|time|location|action|actions|bar|btn|button|like|likes|agree|count|num|more|load|expand|hot|normal|active|empty)$/i;
const label = z
  .string()
  .max(36)
  .refine((name) => name.split(/[-_]+|(?=[A-Z])/).every((part) => word.test(part)));
const structure = z.object({
  type: z.literal('review-structure'),
  rows: z
    .array(
      z.tuple([
        z.number().int().min(0).max(14),
        z.string().max(12).regex(tag),
        z.array(label).max(4),
        z.enum(['', 'text', 'number', 'time', 'image']),
      ]),
    )
    .min(1)
    .max(120),
});

/** 仅在长按原网页标题时取样，用户预览后自行复制。 */
export const reviewStructureScript = String.raw`
(function () {
  const rows = [];
  const tag = ${tag};
  const word = ${word};
  function visit(el, depth) {
    if (depth > 14 || rows.length >= 120 || !el.getClientRects().length ||
        el.matches('script,style,noscript,form,input,textarea,select,[hidden],[aria-hidden="true"],[contenteditable]') ||
        getComputedStyle(el).visibility === 'hidden') return;
    const name = tag.test(el.localName) ? el.localName : 'other';
    const labels = Array.from(el.classList).filter(key => key.length <= 36 &&
      key.split(/[-_]+|(?=[A-Z])/).every(part => word.test(part))).slice(0, 4);
    const value = Array.from(el.childNodes).find(n => n.nodeType === 3 && n.nodeValue.trim())?.nodeValue.trim();
    const kind = name === 'img' ? 'image' : !value ? '' : /^\d+$/.test(value) ? 'number' :
      /^(?:刚刚|剛剛|\d+\s*(?:秒|分钟|分鐘|小时|小時|天)前|\d{4}[-年/.])/.test(value) ? 'time' : 'text';
    rows.push([depth, name, labels, kind]);
    if (name === 'svg') return;
    for (const child of el.children) {
      if (rows.length >= 120) break;
      visit(child, depth + 1);
    }
  }
  visit(document.body, 0);
  window.ReactNativeWebView.postMessage(JSON.stringify({type:'review-structure', rows}));
})(); true;
`;

export function parseReviewStructure(data: string): string | null {
  if (data.length > 32768) return null;
  try {
    const result = structure.safeParse(JSON.parse(data));
    if (!result.success) return null;
    return result.data.rows
      .map(
        ([depth, name, labels, kind]) =>
          '  '.repeat(depth) + [name, ...labels].join('.') + (kind ? ` [${kind}]` : ''),
      )
      .join('\n');
  } catch {
    return null;
  }
}
