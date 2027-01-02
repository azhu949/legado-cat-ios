import {
  createRepositories,
  getDatabase,
  type ChapterContentPatch,
  type ChapterExtrasPatch,
  type Repositories,
} from '@/database';
import { hostOfUrl, jarCookieFor } from '@/engine/legado-js/interpreter';
import { captureChapterTheme, isCurrentChapterTheme } from '@/engine/legado-js/readBookConfig';
import { resolveShelfBook } from './onlineBookType';
import { sourceUsesChapterTheme } from '@/engine/source/legadoConfig';
import { isCatalogAudioUrl } from '@/engine/source/legadoMediaSource';
import type { LegadoChapterUpdate, LegadoJsAction } from '@/engine/legado-js/types';
import {
  resolveSourceHeaders,
  withDefaultUserAgent,
  withSessionCookies,
} from '@/engine/source/legadoHeader';
import {
  normalizeScrollRatio,
  readingProgressPercent,
  type Book,
  type Bookmark,
  type Chapter,
  type ReadingProgress,
} from '@/domain';
import { scheduleChapterCacheLimitCleanup } from '@/services/chapterCacheLimit';
import {
  parseChapterVariables,
  planChapterContentPatch,
  planChapterExtrasPatch,
  readChapterExtras,
} from '@/services/chapterExtras';
import { ensureOnlineBookCatalog, fetchOnlineChapter } from '@/services/onlineBook';
import { PendingReaderCatalog } from '@/services/readerCatalog';
import { resolveRssChapterBody } from '@/services/rss';
import { findRssSourceByUrl } from '@/services/rssSources';
import {
  createRuleRunner,
  flushSourceRuntime,
  loadSourceRuntime,
  type SourceRuntime,
} from '@/services/sourceScript';
import { resolveShelfBookId } from '@/stores/bookshelfUpdateStore';
import { AppError, getErrorMessage, InvalidRequestHeaderError, toAppError } from '@/utils/errors';
import { logger } from '@/utils/logger';

/**
 * 阅读相关数据服务。
 *
 * 页面只通过这里读写书籍详情、章节正文与阅读进度，
 * 不直接接触 Repository 或 SQL。
 */

async function withRepositories<T>(task: (repositories: Repositories) => Promise<T>): Promise<T> {
  const db = await getDatabase();
  return task(createRepositories(db));
}

export interface BookDetailData {
  book: Book;
  /** 仅开启 themeAware 时存在，用于识别阅读页内存中的旧正文和预读状态。 */
  chapterThemeFingerprint?: string;
  chapters: Chapter[];
  progress: ReadingProgress | null;
  bookmarks: Bookmark[];
}

/** 书籍详情：基础信息 + 章节目录 + 上次阅读进度 + 书签 */
export async function loadBookDetail(bookId: string): Promise<BookDetailData> {
  try {
    return await withRepositories(async (repositories) => {
      const book = await repositories.books.getById(bookId);

      if (!book) {
        throw new AppError('NOT_FOUND', '书籍不存在或已被删除');
      }

      const source =
        book.format === 'online' && book.sourceId
          ? await repositories.sources.getById(book.sourceId)
          : null;
      const chapterThemeFingerprint = sourceUsesChapterTheme(source?.rawConfig)
        ? captureChapterTheme().fingerprint
        : undefined;
      const [chapters, progress, bookmarks] = await Promise.all([
        repositories.chapters.listByBook(bookId, chapterThemeFingerprint),
        repositories.progress.get(bookId),
        repositories.bookmarks.listByBook(bookId),
      ]);

      return {
        book: await resolveShelfBook(repositories, book, chapters[0]?.url ?? null),
        chapterThemeFingerprint,
        chapters,
        progress,
        bookmarks,
      };
    });
  } catch (error) {
    throw toAppError(error, 'DATABASE_QUERY_FAILED', '读取书籍详情失败');
  }
}

export interface ReaderSession extends BookDetailData {
  /** 仅首次解析目录期间存在。倒序源尚未拿到真正的第一章，可以先手动选章。 */
  pendingCatalog?: PendingReaderCatalog;
  reversePending?: boolean;
  /** 打开阅读器时应定位到的章节序号 */
  initialChapterIndex: number;
  /** 分页模式下打开时定位到的页码 */
  initialParagraphIndex: number;
  /** 滚动模式下打开时定位到的滚动比例 */
  initialScrollRatio: number;
}

/** 阅读器启动数据：在书籍详情基础上补齐合法的起始章节 */
export async function loadReaderSession(
  bookId: string,
  onCatalogProgress?: (message: string) => void,
  onPartialSession?: (session: ReaderSession) => void,
): Promise<ReaderSession> {
  let detail = await loadBookDetail(resolveShelfBookId(bookId));
  // 预览加架或备份恢复后可能只有书籍信息。已有目录的书（包括离线阅读）不发网络请求。
  if (detail.book.format === 'online' && detail.chapters.length === 0) {
    const initial = detail;
    const pending = onPartialSession ? new PendingReaderCatalog(initial.book.id) : null;
    try {
      const targetId = await ensureOnlineBookCatalog(bookId, undefined, (message, partial) => {
        onCatalogProgress?.(message);
        if (!pending || !onPartialSession || partial?.bookKind !== 'text') return;
        const chapters = pending.snapshot(partial);
        if (!chapters.length) return;
        onPartialSession({
          ...initial,
          book: {
            ...initial.book,
            originUrl: partial.finalBookUrl || initial.book.originUrl,
            tocUrl: partial.detail.tocUrl ?? initial.book.tocUrl,
            totalChapters: chapters.length,
          },
          chapters,
          pendingCatalog: pending,
          reversePending: partial.reverse,
          initialChapterIndex: initial.progress?.chapterIndex ?? 0,
          initialParagraphIndex: initial.progress?.paragraphIndex ?? 0,
          initialScrollRatio: initial.progress?.scrollRatio ?? 0,
        });
      });
      onCatalogProgress?.('正在读取章节列表');
      detail = await loadBookDetail(targetId);
      if (detail.chapters.length === 0) {
        throw new AppError('TOC_EMPTY', '目录加载失败，请重试或换源。');
      }
      // 换址合并后不能用试读的正文或进度覆盖原书。
      pending?.settle(targetId === initial.book.id ? detail.chapters : null);
    } catch (error) {
      pending?.settle(null);
      throw error;
    }
  }
  const lastIndex = Math.max(detail.chapters.length - 1, 0);
  const savedIndex = detail.progress?.chapterIndex ?? 0;

  return {
    ...detail,
    initialChapterIndex: Math.min(Math.max(savedIndex, 0), lastIndex),
    initialParagraphIndex: detail.progress?.paragraphIndex ?? 0,
    initialScrollRatio: detail.progress?.scrollRatio ?? 0,
  };
}

/** 读取单章正文：优先本地缓存，在线书籍未缓存时按需请求并写回 */
export interface LoadChapterInput {
  book: Book;
  chapter: Chapter;
  pendingCatalog?: PendingReaderCatalog;
  /** 跳过本地缓存重新向书源请求，仅对在线书籍有效 */
  forceRefresh?: boolean;
  /** 目录脚本触发的刷新可能跨越换源或离开阅读页，过期后不再写入原章节 ID。 */
  isCurrent?: () => boolean;
  /** 正文和章节字段已一起提交。仅回传本次写入的字段。 */
  onChapterUpdate?: (patch: ChapterContentPatch) => void;
  /** 缺口 72：正文脚本触发的宿主动作（updateChapter / refresh* / openVideoPlayer） */
  onSourceAction?: (action: LegadoJsAction) => void;
}

export async function loadChapterContent(input: LoadChapterInput): Promise<string | null> {
  try {
    const requestActive = input.isCurrent ?? (() => true);
    if (!requestActive()) return null;
    const repositories = createRepositories(await getDatabase());
    const record = input.pendingCatalog
      ? null
      : await repositories.chapters.getContentState(input.chapter.id);
    if (!requestActive()) return null;
    const cached = record?.content ?? null;

    // 手动编辑过的章节即使强制刷新也保留手改内容，需要先恢复原文
    if (record?.editedByUser) return cached;
    // 目录里的签名地址可能已刷新，不能再从旧正文缓存取回过期地址。
    if (input.book.format === 'online' && isCatalogAudioUrl(input.chapter.url)) {
      return input.chapter.resourceUrl?.trim() || null;
    }
    if (record && !input.forceRefresh) {
      if (input.book.format !== 'online' || !input.book.sourceId || !input.chapter.url) {
        return cached;
      }
      const source = await repositories.sources.getById(input.book.sourceId);
      if (!requestActive()) return null;
      if (
        !sourceUsesChapterTheme(source?.rawConfig) ||
        (record.themeFingerprint && isCurrentChapterTheme(record.themeFingerprint))
      ) {
        return cached;
      }
    }

    // RSS 转书籍没有书源，正文按订阅源的 ruleContent 或 feed 条目抓取
    if (input.book.format === 'rss') {
      const source = await findRssSourceByUrl(input.book.originUrl ?? '');

      if (!source || !input.chapter.url) {
        return cached;
      }

      const result = await resolveRssChapterBody(source, input.chapter.url, {
        title: input.chapter.title,
        pubDate: input.chapter.chapterUpdatedAt,
      });

      if (!result.text) {
        return cached;
      }

      // 摘要只用于当前显示：不写入章节缓存，也不覆盖已经缓存的全文
      if (result.kind === 'summary') {
        return cached ?? result.text;
      }

      await repositories.chapters.saveContent(input.chapter.id, result.text);

      return result.text;
    }

    if (input.book.format !== 'online' || !input.book.sourceId || !input.chapter.url) {
      return cached;
    }

    const nextChapterUrl = input.pendingCatalog?.nextUrl(input.chapter);
    if (nextChapterUrl === null) return null;
    let fetched;
    try {
      fetched = await fetchOnlineChapter(input.book.sourceId, input.chapter.url, {
        book: input.book,
        chapter: input.chapter,
        nextChapterUrl,
        onSourceAction: input.onSourceAction,
        isCurrent: requestActive,
      });
    } catch (error) {
      if (!requestActive()) return null;
      // 重新配色时书源失效或断网，旧正文仍可阅读。保留旧指纹，下次打开会再次尝试更新。
      if (
        cached !== null &&
        !input.forceRefresh &&
        !(error instanceof AppError && error.code === 'CANCELLED')
      ) {
        return repositories.chapters.getContent(input.chapter.id);
      }
      throw error;
    }
    const isCurrent = () => requestActive() && isCurrentChapterTheme(fetched.themeFingerprint);

    const { chapters } = repositories;
    if (!isCurrent()) {
      return null;
    }
    // 回落的章节地址和空正文不写入缓存。提交成功后才更新阅读会话。
    if (!fetched.contentFromEmptyRule && fetched.content.trim()) {
      const patch = planChapterContentPatch(input.chapter, fetched);
      if (input.pendingCatalog) {
        // 不阻塞正文展示。目录完成后再验证 URL，已删除、已换源和手改过的章节不覆盖。
        void input.pendingCatalog
          .resolve(input.chapter, nextChapterUrl)
          .then(async (target) => {
            if (!target) return;
            const saved = await chapters.saveContent(target.chapter.id, fetched.content, {
              expectedUrl: input.chapter.url ?? undefined,
              chapterPatch: patch,
              themeFingerprint: fetched.themeFingerprint,
            });
            if (saved) scheduleChapterCacheLimitCleanup({ protectChapterIds: [target.chapter.id] });
          })
          .catch((error) => logger.warn('首次阅读正文缓存写入失败', error));
        if (Object.keys(patch).length) input.onChapterUpdate?.(patch);
        return fetched.content;
      }
      const saved = await chapters.saveContent(input.chapter.id, fetched.content, {
        expectedUrl: input.chapter.url,
        chapterPatch: patch,
        themeFingerprint: fetched.themeFingerprint,
        isCurrent,
      });
      if (!saved) {
        // 抓取期间手改优先。目录已替换时不要把其他章节的正文带回旧会话。
        const latest = await chapters.getContentState(input.chapter.id);
        return isCurrent() && latest?.editedByUser ? latest.content : null;
      }
      scheduleChapterCacheLimitCleanup({ protectChapterIds: [input.chapter.id] });
      if (isCurrent() && Object.keys(patch).length > 0) input.onChapterUpdate?.(patch);
    }

    return isCurrent() ? fetched.content : null;
  } catch (error) {
    throw toAppError(error, 'UNKNOWN', `读取章节内容失败：${getErrorMessage(error)}`);
  }
}

/** 章节更新动作实际落库的字段，供阅读页同步内存会话 */
export interface AppliedSourceChapterUpdate {
  title?: string;
  imgUrl?: string | null;
  variables?: string | null;
  lyric?: string | null;
  danmaku?: string | null;
}

/**
 * 缺口 72：把正文/目录脚本 produce 的 updateChapter 快照写入章节表。
 *
 * 对齐 Legado chapter.update() / putImgUrl()：空值不覆盖旧值；
 * 章节变量表里单独成列的 lyric / danmaku 会拆出来写入对应列。
 */
export async function applySourceChapterUpdate(
  chapterId: string,
  update: LegadoChapterUpdate,
  isCurrent: () => boolean = () => true,
): Promise<AppliedSourceChapterUpdate> {
  if (!chapterId) {
    return {};
  }

  try {
    return await withRepositories(async (repositories) => {
      const applied: AppliedSourceChapterUpdate = {};
      const title = update.title.trim();

      if (title && isCurrent()) {
        await repositories.chapters.updateTitle(chapterId, title);
        applied.title = title;
      }

      const imgUrl = update.imgUrl?.trim() ?? '';

      if (imgUrl && isCurrent()) {
        await repositories.chapters.updateImgUrl(chapterId, imgUrl);
        applied.imgUrl = imgUrl;
      }

      const parsedVariables = parseChapterVariables(update.variables);
      const lyricFromVariables =
        typeof parsedVariables.lyric === 'string' ? parsedVariables.lyric.trim() : '';
      const danmakuFromVariables =
        typeof parsedVariables.danmaku === 'string' ? parsedVariables.danmaku.trim() : '';

      delete parsedVariables.lyric;
      delete parsedVariables.danmaku;

      const variables =
        Object.keys(parsedVariables).length > 0 ? JSON.stringify(parsedVariables) : null;
      const lyric = update.lyric?.trim() || lyricFromVariables || null;
      const danmaku = update.danmaku?.trim() || danmakuFromVariables || null;
      const patch: ChapterExtrasPatch = {};

      if (variables) {
        patch.variables = variables;
      }

      if (lyric) {
        patch.lyric = lyric;
      }

      if (danmaku) {
        patch.danmaku = danmaku;
      }

      if (Object.keys(patch).length > 0 && isCurrent()) {
        await repositories.chapters.updateChapterExtras(chapterId, patch);
        Object.assign(applied, patch);
      }

      return applied;
    });
  } catch (error) {
    logger.warn('[reader] 章节更新动作落库失败', {
      chapterId,
      error: getErrorMessage(error),
    });
    return {};
  }
}

/** 目录快照不包含全部正文变量，只用非空键值补充或更新已有变量。 */
function mergeCatalogVariables(
  previous: Chapter['variables'],
  incoming: string | null,
): string | null {
  const entries = Object.entries(parseChapterVariables(incoming)).filter(
    ([key, value]) => key.trim() && value !== null && (typeof value !== 'string' || value.trim()),
  );

  return entries.length > 0
    ? JSON.stringify({ ...parseChapterVariables(previous), ...Object.fromEntries(entries) })
    : null;
}

/** 刷新后只按唯一章节地址回放目录动作，不回退到正在阅读的章节。 */
export async function applyCatalogChapterUpdates(
  session: ReaderSession,
  actions: readonly LegadoJsAction[],
  isCurrent: () => boolean,
): Promise<ReaderSession> {
  if (
    session.book.format !== 'online' ||
    !actions.some((action) => action.type === 'updateChapter')
  ) {
    return session;
  }

  const indexByUrl = new Map<string, number | null>();
  session.chapters.forEach((chapter, index) => {
    const url = chapter.url?.trim();

    if (url) {
      indexByUrl.set(url, indexByUrl.has(url) ? null : index);
    }
  });

  let chapters = session.chapters;

  for (const action of actions) {
    if (action.type !== 'updateChapter') {
      continue;
    }

    if (!isCurrent()) {
      break;
    }

    const update = action.chapter;
    const index = indexByUrl.get(update.url.trim());

    if (index == null) {
      continue;
    }

    // 从上次实际落库的结果继续合并，同一地址的多个快照不会相互覆盖空缺字段。
    const chapter = chapters[index];
    const title = update.title.replace(/\s+/g, ' ').trim();
    const imgUrl = update.imgUrl?.trim();
    const extras = planChapterExtrasPatch(readChapterExtras(chapter), {
      variables: mergeCatalogVariables(chapter.variables, update.variables),
      lyric: update.lyric,
      danmaku: update.danmaku,
    });
    const patch: LegadoChapterUpdate = {
      url: update.url,
      title: title === chapter.title ? '' : title,
      imgUrl: imgUrl && imgUrl !== chapter.imgUrl ? imgUrl : null,
      variables: extras.variables ?? null,
      lyric: extras.lyric ?? null,
      danmaku: extras.danmaku ?? null,
    };

    if (!patch.title && !patch.imgUrl && !patch.variables && !patch.lyric && !patch.danmaku) {
      continue;
    }

    const applied = await applySourceChapterUpdate(chapter.id, patch, isCurrent);

    if (Object.keys(applied).length > 0) {
      if (chapters === session.chapters) {
        chapters = chapters.slice();
      }
      chapters[index] = { ...chapter, ...applied };
    }
  }

  return chapters === session.chapters ? session : { ...session, chapters };
}

export interface SaveProgressInput {
  pendingCatalog?: PendingReaderCatalog;
  pendingChapter?: Chapter;
  bookId: string;
  chapterId: string;
  chapterIndex: number;
  totalChapters: number;
  /** 分页模式下的页码，滚动模式为 0 */
  paragraphIndex?: number;
  /** 滚动模式下的滚动比例 0-1，分页模式传 0 */
  scrollRatio?: number;
  /** 听书按章内实际播放比例保存，复用进度表的 scrollRatio。 */
  audioRatio?: number;
  /** 当前章节标题，写入阅读历史 */
  chapterTitle?: string | null;
  /** 本次新增的前台阅读秒数，累加到阅读历史时长 */
  readingSeconds?: number;
}

let readingProgressQueue: Promise<void> = Promise.resolve();

const SAVE_PROGRESS_MAX_RETRIES = 3;
const SAVE_PROGRESS_RETRY_DELAYS_MS = [100, 300, 800];

function isDatabaseBusyError(error: unknown): boolean {
  const message = getErrorMessage(error).toLowerCase();

  return (
    message.includes('database is locked') ||
    message.includes('database table is locked') ||
    message.includes('sqlite_busy')
  );
}

function waitBeforeProgressRetry(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** 保存阅读进度，同时更新最近阅读时间与阅读历史 */
export function saveReadingProgress(input: SaveProgressInput): Promise<void> {
  // 不让慢目录阻塞其他书的进度队列。解析完成后使用实际章序和总章数计算进度。
  if (input.pendingCatalog && input.pendingChapter) {
    const { pendingCatalog, pendingChapter, ...position } = input;
    // 目录完成前先让失焦、换源和退出流程继续。实际章节序号确定后再排入同一进度队列。
    void pendingCatalog
      .resolve(pendingChapter)
      .then((target) => {
        if (!target) return;
        return saveReadingProgress({
          ...position,
          chapterId: target.chapter.id,
          chapterIndex: target.chapter.index,
          chapterTitle: target.chapter.title,
          totalChapters: target.total,
        });
      })
      .catch(() => undefined);
    return Promise.resolve();
  }
  const task = readingProgressQueue.then(() => saveReadingProgressInternal(input));

  readingProgressQueue = task.then(
    () => undefined,
    () => undefined,
  );

  return task;
}

async function saveReadingProgressInternal(input: SaveProgressInput): Promise<void> {
  const now = Date.now();
  const scrollRatio = normalizeScrollRatio(input.audioRatio ?? input.scrollRatio);
  const percent = readingProgressPercent(input.chapterIndex, input.totalChapters, input.audioRatio);

  try {
    const db = await getDatabase();

    for (let attempt = 0; ; attempt += 1) {
      try {
        await db.withExclusiveTransactionAsync(async (tx) => {
          const repositories = createRepositories(tx);

          // 退出试读时可能还有排队的进度写入，书籍已删除就不再写入进度和历史。
          if (!(await repositories.books.touchRead(input.bookId, now))) return;

          await repositories.progress.save({
            bookId: input.bookId,
            chapterId: input.chapterId,
            chapterIndex: input.chapterIndex,
            paragraphIndex: input.paragraphIndex ?? 0,
            characterOffset: 0,
            percent,
            scrollRatio,
            updatedAt: now,
          });

          // 每本书保留一条阅读历史：更新最近章节与时间，并累加本次前台阅读时长
          await repositories.history.record({
            bookId: input.bookId,
            chapterId: input.chapterId,
            chapterTitle: input.chapterTitle ?? null,
            readAt: now,
            durationSeconds: input.readingSeconds ?? 0,
          });

          // 读到最后一章即视为追平更新，清掉书架上的新章提示
          if (input.totalChapters > 0 && input.chapterIndex + 1 >= input.totalChapters) {
            await repositories.books.clearNewChapterCount(input.bookId);
          }
        });

        return;
      } catch (error) {
        if (attempt >= SAVE_PROGRESS_MAX_RETRIES || !isDatabaseBusyError(error)) {
          throw error;
        }

        await waitBeforeProgressRetry(SAVE_PROGRESS_RETRY_DELAYS_MS[attempt] ?? 800);
      }
    }
  } catch (error) {
    logger.error('保存阅读进度失败', { bookId: input.bookId, chapterId: input.chapterId }, error);
    throw toAppError(error, 'DATABASE_QUERY_FAILED', '保存阅读进度失败');
  }
}

/**
 * 视频书源播放请求头（缺口 83）。
 *
 * 复用正文抓取同一套书源请求头解析：静态 header 与 headerText 脚本都参与，
 * 再按目标地址合并书源会话 Cookie。header 脚本里引用 book/chapter 变量的场景因缺少
 * 规则上下文会失败，此时回落到书源的静态 header。脚本请求头配置错误交给播放器显示。
 */
export async function loadVideoPlaybackHeaders(
  sourceId: string,
  url?: string | null,
): Promise<Record<string, string>> {
  let runtime: SourceRuntime | null = null;
  let staticHeaders: Record<string, string> = {};

  try {
    const activeRuntime = await loadSourceRuntime(sourceId);
    runtime = activeRuntime;
    staticHeaders = activeRuntime.config.header;
    const headers = await resolveSourceHeaders(
      activeRuntime.config.headerText,
      activeRuntime.config.header,
      createRuleRunner(activeRuntime),
      {},
    );
    const target = (url ?? '').trim();

    if (!/^https?:\/\//i.test(target)) {
      return headers;
    }

    return withSessionCookies(
      headers,
      (targetUrl) => jarCookieFor(activeRuntime.state, hostOfUrl(targetUrl)),
      target,
    );
  } catch (error) {
    if (error instanceof InvalidRequestHeaderError) {
      throw error;
    }
    logger.warn('[reader] 解析视频播放请求头失败：', getErrorMessage(error));
    return withDefaultUserAgent(staticHeaders);
  } finally {
    if (runtime) {
      await flushSourceRuntime(runtime).catch(() => undefined);
    }
  }
}
