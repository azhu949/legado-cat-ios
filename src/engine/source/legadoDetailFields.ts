import { formatIntro } from '../legado-js/htmlFormat';
import type { RuleItem } from '../rule';
import { queryJsonPath } from '../rule/jsonpath';
import { joinBookKind } from './legadoBookFields';

interface DetailFields {
  summary?: string;
  kind?: string | null;
  serialStatus?: string;
  wordCount?: string;
  chapterTitle?: string;
  mixedChapter?: boolean;
  updateTime?: string;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' ? value.trim() || undefined : undefined;
}

/** 状态码和时间戳的含义取决于书源，继续使用原规则的转换结果。 */
export function detailLabel(value: unknown) {
  const result = text(value);
  return result && !/^[+-]?\d+(?:\.\d+)?$/.test(result) ? result : undefined;
}

const structuredIntro = /^\s*<(?:useweb|md)>/i;

/** 网页组件和 Markdown 原文需保留原有展示方式，不能直接用作纯文本。 */
export function plainSourceSummary(value: unknown) {
  const body = text(value);
  return body && !structuredIntro.test(body) ? formatIntro(body) || null : null;
}

/** 保留完整简介。只有独立正文和原文不同时才需要提供切换入口。 */
export function detailIntroduction(intro: string | null, summary: unknown) {
  const plain = structuredIntro.test(intro ?? '') ? null : plainSourceSummary(summary);
  if (!plain || plain === intro) return { intro, sourceSummary: null };
  return { intro: intro || plain, sourceSummary: intro ? plain : null };
}

function object(value: unknown) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
}

// 仅读取模板明确引用的简单字段路径，不重复执行 JS、筛选表达式或网络请求。
function paths(rule: string) {
  return [...new Set(rule.match(/\$(?:\.[a-zA-Z_]\w*)+/g))];
}

// 只有章名和时间被拼在一起时才拆开展示，单独配置的章名及候选规则保留原结果。
function combinesFields(rule: string) {
  return rule.includes('&&') || /}}[^{}]*{{/.test(rule) || rule.includes('timeFormat(');
}

function readJson(value: unknown, rules: Record<string, string>): DetailFields {
  const item = object(value);
  if (!item) return {};
  const intro = rules.intro ?? '';
  const chapter = rules.lastChapter ?? '';

  // 聚合源的 init 已选中 data，简介脚本直接解构 result。
  if ('book_name' in item && intro.includes('abstract') && intro.includes('word_number')) {
    const tags = Array.isArray(item.tags) ? item.tags.map((tag) => text(tag) ?? '') : [];
    return {
      summary: text(item.abstract),
      kind: text(item.tags) ?? joinBookKind(tags) ?? text(item.category),
      serialStatus: detailLabel(item.status),
      chapterTitle: text(item.last_chapter_title),
      mixedChapter:
        combinesFields(chapter) &&
        chapter.includes('$.last_chapter_title') &&
        chapter.includes('$.last_chapter_update_time'),
      updateTime: detailLabel(item.last_chapter_update_time),
    };
  }

  const data = object(item.Data);
  if (data && intro.trim() === '$.Data.Description') {
    const book = object(data.BaseBookInfo) ?? data;
    return {
      kind: joinBookKind([text(book.CategoryName) ?? '', text(book.SubCategoryName) ?? '']),
      serialStatus: detailLabel(book.BookStatus) ?? detailLabel(data.BookStatus),
    };
  }

  const introPaths = paths(intro);
  const chapterPaths = paths(chapter);
  const kindPaths = paths(rules.kind ?? '');
  const read = (refs: string[], key: RegExp) => {
    for (const ref of refs) {
      if (!key.test(ref.slice(ref.lastIndexOf('.') + 1))) continue;
      const result = text(queryJsonPath(item, ref)[0]);
      if (result) return result;
    }
  };
  const timeKey =
    /^(?:last_?chapter_?(?:update_?)?time|lastUpdateChapterDate|lastUpdatetime|lastTime|update_?time|updated_at|updateDate|posted_at|uptime)$/i;
  const chapterTime =
    detailLabel(read(chapterPaths, timeKey)) ??
    (chapter.includes('last_chapter_update_time')
      ? detailLabel(item.last_chapter_update_time)
      : undefined);
  return {
    summary:
      introPaths.length > 1 && combinesFields(intro)
        ? read(
            introPaths,
            /^(?:abstract|intro|novelIntro|introduction|description|desc|summary|brief|remark)$/i,
          )
        : undefined,
    serialStatus: detailLabel(
      read(kindPaths, /^(?:bookStatus|status|update_state|completeState)$/i),
    ),
    updateTime: chapterTime ?? detailLabel(read([...kindPaths, ...introPaths], timeKey)),
    mixedChapter: combinesFields(chapter),
    chapterTitle: chapterTime
      ? read(
          chapterPaths,
          /^(?:last_?chapter(?:_?name|_?title)?|latestChapterName|latest_chapter_title|chapter_title)$/i,
        )
      : undefined,
  };
}

/** 从当前详情响应取结构化数据。没有对应字段时完整保留书源的展示结果。 */
export function readBookDetailFields(item: RuleItem, rules: Record<string, string>): DetailFields {
  if (item.kind === 'json') return readJson(item.value, rules);
  if (item.kind !== 'html') return {};
  const meta = new Map<string, string>();
  for (const node of item.node.querySelectorAll('meta[property],meta[name]')) {
    const key = (node.getAttribute('property') || node.getAttribute('name'))?.toLowerCase();
    const content = text(node.getAttribute('content'));
    if (key && content && !meta.has(key)) meta.set(key, content);
  }
  const updateTime = detailLabel(meta.get('og:novel:update_time'));
  const intro = rules.intro ?? '';
  const chapter = rules.lastChapter ?? '';
  return {
    summary:
      intro.includes('update_time') && intro.includes('description') && combinesFields(intro)
        ? meta.get('og:description')
        : undefined,
    kind: meta.get('og:novel:category'),
    serialStatus: detailLabel(meta.get('og:novel:status')),
    wordCount: meta.get('og:novel:word_count'),
    updateTime,
    mixedChapter:
      combinesFields(chapter) &&
      chapter.includes('update_time') &&
      chapter.includes('chapter_name'),
    chapterTitle:
      meta.get('og:novel:latest_chapter_name') ?? meta.get('og:novel:lastest_chapter_name'),
  };
}
