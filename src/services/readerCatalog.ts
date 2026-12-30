import { chapterId } from '@/database';
import type { Chapter } from '@/domain';
import type { SourceChapter } from '@/engine/source/legadoBook';
import type { PartialCatalog } from '@/services/sourcePreview';

/** 完整目录可能被反转或去重。共享目录页地址的章节优先匹配章名。 */
export function matchReaderChapter(chapters: readonly Chapter[], selected: Chapter) {
  const atIndex = chapters[selected.index];
  if (atIndex?.url === selected.url && atIndex.title === selected.title) return atIndex;
  const matches = chapters.filter((chapter) => chapter.url === selected.url);
  return (
    matches.find((chapter) => chapter.title === selected.title) ??
    (matches.length === 1 ? matches[0] : atIndex?.url === selected.url ? atIndex : undefined)
  );
}

/**
 * 仅在首次打开在线书时使用。解析中的章节供阅读器直接取正文，完整目录仍由目录任务一次入库。
 * 先返回的正文和进度等入库后按实际章节匹配，不能把临时序号当作最终序号写入。
 */
export class PendingReaderCatalog {
  private parsed: readonly SourceChapter[] = [];
  private reverse = false;
  private needsNextChapter = false;
  private readonly rows: Chapter[] = [];
  private finish!: (chapters: Chapter[] | null) => void;
  private readonly ready = new Promise<Chapter[] | null>((resolve) => {
    this.finish = resolve;
  });

  constructor(private readonly bookId: string) {}

  snapshot(partial: PartialCatalog): Chapter[] {
    const { chapters } = partial;
    // 重叠页可替换中间条目。只有已解析的前缀完整保留时，才能复用原来的章节行。
    const append =
      this.reverse === partial.reverse &&
      this.parsed.length <= chapters.length &&
      this.parsed.every((item, index) => item === chapters[index]);
    const start = append ? this.parsed.length : 0;
    if (!append) this.rows.length = 0;
    const now = Date.now();
    for (let i = start; i < chapters.length; i++) {
      const item = chapters[i];
      if (item.isVolume) continue;
      const index = this.rows.length;
      this.rows.push({
        // 倒序源持续向阅读顺序的开头补章。临时 ID 随原始条目保持稳定。
        id: partial.reverse
          ? `${this.bookId}-pending-${index}`
          : chapterId({ bookId: this.bookId, index }),
        bookId: this.bookId,
        index,
        title: item.name,
        url: item.url,
        volume: item.volume ?? null,
        chapterUpdatedAt: item.updateTime ?? null,
        imgUrl: item.imgUrl ?? null,
        resourceUrl: item.resourceUrl ?? null,
        variables: item.variable ?? null,
        start: item.start ?? null,
        end: item.end ?? null,
        isCached: false,
        createdAt: now,
        updatedAt: now,
      });
    }
    this.parsed = chapters;
    this.reverse = partial.reverse;
    this.needsNextChapter = !!partial.needsNextChapter;
    // 正文会沿分页链接继续抓取。保留一章作边界，不把尚无停止地址的章交给阅读器。
    if (!this.reverse) return this.rows.slice(0, this.needsNextChapter ? -1 : undefined);
    // 翻页、朗读、预读和手动跳章统一用正序下标。原数组仍按解析顺序追加。
    return this.rows
      .slice(this.needsNextChapter ? 1 : 0)
      .reverse()
      .map((chapter, index) => ({ ...chapter, index }));
  }

  nextUrl(chapter: Chapter) {
    // 倒序源在完成排序前，下一章位于已解析列表的前一项。
    const target = this.reverse
      ? this.rows.find((item) => item.id === chapter.id)
      : matchReaderChapter(this.rows, chapter);
    // 发起请求前，重叠目录页可能已把旧快照的目标章移到末尾。
    if (!target) return null;
    const next = this.rows[target.index + (this.reverse ? -1 : 1)];
    return next?.url || (this.needsNextChapter ? null : '');
  }

  settle(chapters: Chapter[] | null) {
    this.finish(chapters);
  }

  async resolve(chapter: Chapter, expectedNextUrl?: string) {
    const chapters = await this.ready;
    if (!chapters) return null;
    const saved = matchReaderChapter(chapters, chapter);
    if (!saved) return null;
    // 目录去重后边界已变时，不把按旧边界抓取的正文写入缓存。进度只匹配当前章。
    if (expectedNextUrl && chapters[saved.index + 1]?.url !== expectedNextUrl) return null;
    return { chapter: saved, total: chapters.length };
  }
}
