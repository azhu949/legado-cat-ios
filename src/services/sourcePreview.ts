import { jarCookieFor, hostOfUrl } from '@/engine/legado-js/interpreter';
import type { LegadoJsAction } from '@/engine/legado-js/types';
import { watchRequestIdle } from '@/engine/network/requestIdle';
import { resolveRuleUrl } from '@/engine/network/url';
import { parseScriptRule, scriptValueToText } from '@/engine/rule/script';
import { resolveOnlineBookType } from '@/engine/source/aggregateBook';
import {
  createLegadoBookContext,
  createLegadoChapterContext,
  decodeSourceCover,
  directChapterContent,
  getContentWebViewOptions,
  parseBookDetail,
  parseCatalog,
  parseContent,
  type SourceBookDetail,
  type SourceBookSummary,
  type SourceChapter,
} from '@/engine/source/legadoBook';
import {
  bookKindForType,
  bookRuleConfig,
  getLegadoBookKind,
  isJsSource,
  legadoBookTypeOf,
  type LegadoBookKind,
} from '@/engine/source/legadoConfig';
import { resolveSourceHeaders } from '@/engine/source/legadoHeader';
import { stripReaderImageMarkers } from '@/features/reader/utils/formatChapter';
import { stripTagMarks } from '@/features/reader/utils/tagMarks';
import {
  bindChapterTheme,
  createRuleRunner,
  flushSourceRuntime,
  legadoActionSignature,
  loadSourceRuntime,
  requestRuntimeSourceContent,
  runSourceScript,
  type RuleRunnerHooks,
  type SourceRuntime,
} from '@/services/sourceScript';
import { appendSourceDebugLog } from '@/services/sourceDebugLogs';
import { getNetworkSettings } from '@/services/networkSettings';
import { runJsSourceBookInfo, runJsSourceChapters, runJsSourceContent } from '@/services/jsSource';
import { searchBookUrlForRefresh } from '@/services/sourceRefresh';
import { AppError, getErrorMessage } from '@/utils/errors';

/**
 * 书源书籍详情。
 *
 * 调试用：按书籍详情地址抓取详情页与目录，再按章节地址抓取正文。
 * 所有请求都会带上书源 header，结果与错误写入调试日志。
 */

interface PreviewRuntime {
  runtime: SourceRuntime;
  runner: ReturnType<typeof createRuleRunner>;
}

async function loadPreviewRuntime(
  sourceId: string,
  options: SourcePreviewOptions = {},
  onSourceAction?: RuleRunnerHooks['onSourceAction'],
): Promise<PreviewRuntime> {
  const runtime = await loadSourceRuntime(sourceId);

  return { runtime, runner: createRuleRunner(runtime, { signal: options.signal, onSourceAction }) };
}

/** 一次详情和目录请求共用一个收集器；不在脚本重放或目录尚未保存时执行动作。 */
function createCatalogActionCollector() {
  const actions: LegadoJsAction[] = [];
  const signatures = new Set<string>();
  const pending = new Map<number, Extract<LegadoJsAction, { type: 'updateChapter' }>[]>();
  const chapterActions = new Map<SourceChapter, LegadoJsAction[]>();
  const ambiguousUrls = new Set<string>();

  const append = (action: LegadoJsAction) => {
    const key = legadoActionSignature(action);
    if (!signatures.has(key)) {
      signatures.add(key);
      actions.push(action);
    }
  };

  const onSourceAction: NonNullable<RuleRunnerHooks['onSourceAction']> = (action, values) => {
    // 这两个动作在 preUpdateJs 内部已完成换址，不能再交给阅读页重抓。
    if (action.type === 'refreshTocUrl' || action.type === 'reGetBook') {
      return;
    }
    if (action.type !== 'updateChapter') {
      append(action);
      return;
    }

    const input = values?.chapter;
    if (input?.isVolume) {
      return;
    }
    // putImgUrl 等附带的是快照，不应把 formatJs 返回的新标题改回输入标题。
    const chapter = { ...action.chapter };
    if (chapter.title === input?.title) {
      chapter.title = '';
    }
    if (typeof input?.index === 'number' && values?.index === undefined) {
      // 字段脚本先于 chapterUrl 执行时也能绑定本条目；不能用原始序号索引本地目录。
      const list = pending.get(input.index) ?? [];
      list.push({ type: 'updateChapter', chapter });
      pending.set(input.index, list);
      return;
    }
    if (typeof input?.url === 'string') {
      chapter.url = input.url;
    }
    if (chapter.url.trim()) {
      append({ type: 'updateChapter', chapter });
    }
  };

  const onChapterParsed = (itemIndex: number, chapter: SourceChapter, isUrlFallback: boolean) => {
    const list = pending.get(itemIndex);
    pending.delete(itemIndex);
    if (isUrlFallback) {
      // 回落目录页的地址不能标识章节，包括随后 formatJs 产生的快照。
      ambiguousUrls.add(chapter.url);
    } else if (list) {
      chapterActions.set(chapter, list);
    }
  };

  const finish = (chapters: SourceChapter[], baseUrl: string) => {
    if (!actions.length && !chapterActions.size) {
      return [];
    }
    // 只接收最终目录保留的条目。字段动作早于 formatJs，绑定地址后再统一去重。
    const urls = new Set<string>();
    for (const chapter of chapters) {
      if (!chapter.isVolume && chapter.url) {
        if (urls.has(chapter.url)) {
          ambiguousUrls.add(chapter.url);
        }
        urls.add(chapter.url);
      }
    }
    const result: LegadoJsAction[] = [];
    signatures.clear();
    const appendUpdate = (
      action: Extract<LegadoJsAction, { type: 'updateChapter' }>,
      url: string,
    ) => {
      if (!urls.has(url) || ambiguousUrls.has(url)) {
        return;
      }
      const update = { ...action, chapter: { ...action.chapter, url } };
      const key = legadoActionSignature(update);
      if (!signatures.has(key)) {
        signatures.add(key);
        result.push(update);
      }
    };
    for (const chapter of chapters) {
      for (const action of chapterActions.get(chapter) ?? []) {
        if (action.type === 'updateChapter') {
          appendUpdate(action, chapter.url);
        }
      }
    }
    for (const action of actions) {
      if (action.type === 'updateChapter') {
        appendUpdate(action, resolveRuleUrl(baseUrl, action.chapter.url));
      } else {
        result.push(action);
      }
    }
    return result;
  };

  return { onSourceAction, onChapterParsed, finish };
}

export interface DecodedSourceCover {
  sourceId: string;
  bookUrl: string;
  sourceUrl: string;
  decodedUrl: string;
}

export interface SourcePreviewOptions {
  /** 仅预览页订阅，已解析的展示字段无需等待目录和分页。 */
  onDetail?: (detail: SourceBookSummary) => void;
  /** 已处理的目录条目数，尚未去重、排序或格式化。 */
  onCatalogProgress?: (processed: number, partial?: PartialCatalog) => void;
  /** 仅在首次开书和浏览目录时提供尚未排序的临时列表。 */
  includePartialCatalog?: boolean;
  /** 外部取消信号，用于批量测源停止时中止在途请求 */
  signal?: AbortSignal;
  /** 批量任务停止检查，返回 true 时不再发起后续请求 */
  shouldStop?: () => boolean;
  /** 规则脚本里的 book 上下文（字段与 Legado Book 一致） */
  book?: Record<string, unknown>;
  /** 规则脚本里的 chapter 上下文（字段与 Legado BookChapter 一致） */
  chapter?: Record<string, unknown>;
  /** 正文规则里的下一章地址 */
  nextChapterUrl?: string;
  /**
   * 是否允许详情解析覆盖 options.book 中已有的书名与作者（Legado canReName 参数）；
   * 省略时按 true 处理，刷新书籍信息时传 false。
   */
  canReName?: boolean;
  /** 补取旧书详情时，不能把 JS 书源沿用的本地字段当成接口返回值。 */
  sourceFieldsOnly?: boolean;
  /** 跳过 coverDecodeJs 封面下载与解密，用于刷新、测源等不需要新封面的场景 */
  skipCoverDecode?: boolean;
  /** 同一预览页的详情、目录和重试共用一张已解密的封面。 */
  coverCache?: { current: DecodedSourceCover | null };
  /** 仅在线刷新收集动作，普通预览、加架和测源不收集。 */
  collectActions?: boolean;
}

function isCancelled(options: SourcePreviewOptions): boolean {
  return options.shouldStop?.() === true || options.signal?.aborted === true;
}

function throwIfCancelled(options: SourcePreviewOptions): void {
  if (isCancelled(options)) {
    throw new AppError('CANCELLED', '已停止测试');
  }
}

export interface SourceDetailPreview {
  detail: SourceBookDetail;
  /** 书籍类型，包含混合书源的单本听书。文件书源没有章节目录。 */
  bookKind: LegadoBookKind;
}

export interface SourceCatalogPreview extends SourceDetailPreview {
  actions?: readonly LegadoJsAction[];
  chapters: SourceChapter[];
  requestUrl: string;
  /** 本次解析实际使用的书籍地址：preUpdateJs 的 reGetBook 可能把它换成搜索到的新地址 */
  finalBookUrl: string;
}

/** 临时目录不能作为完整目录传给加架或刷新流程。 */
export interface PartialCatalog extends SourceDetailPreview {
  chapters: SourceChapter[];
  finalBookUrl: string;
  reverse: boolean;
  /** 正文分页需要下一章地址作为停止条件。完整目录已确定末章时无需再等。 */
  needsNextChapter?: boolean;
}

/** 预览与首次阅读都要能从停滞的书源恢复。即使脚本未及时退出，取消也要释放目录队列。 */
export async function runPreviewRequest<T>(
  stage: '详情' | '目录',
  controller: AbortController,
  load: (signal: AbortSignal, progress: () => void) => Promise<T>,
): Promise<T> {
  const { signal } = controller;
  if (signal.aborted) throw new AppError('CANCELLED', '已停止加载。');
  const idleMs = Math.max(30_000, getNetworkSettings().requestTimeoutSeconds * 2000);
  let timedOut = false;
  const idle = watchRequestIdle(signal, idleMs, () => {
    timedOut = true;
    controller.abort();
  });
  let cancel: () => void;
  const cancelled = new Promise<never>((_, reject) => {
    cancel = () =>
      reject(
        timedOut
          ? new AppError('SCRIPT_TIMEOUT', `${stage}加载超时，请重试或换源。`)
          : new AppError('CANCELLED', '已停止加载。'),
      );
    signal.addEventListener('abort', cancel, { once: true });
  });
  try {
    return await Promise.race([cancelled, load(signal, idle.progress)]);
  } finally {
    idle.dispose();
    signal.removeEventListener('abort', cancel!);
  }
}

/** 预览先独立完成详情，及时保存脚本会话。显式打开目录时再运行完整规则链。 */
export function loadSourceDetail(
  sourceId: string,
  bookUrl: string,
  options: SourcePreviewOptions = {},
): Promise<SourceDetailPreview> {
  return loadSourcePreview(sourceId, bookUrl, options, true);
}

/** 有些旧聚合源只在首个非分卷章节标记听书。临时目录和最终落库共用此判断。 */
function withCatalogType<T extends SourceCatalogPreview | PartialCatalog>(catalog: T): T {
  if (catalog.bookKind !== 'text') return catalog;
  const first = catalog.chapters.find((chapter) => !chapter.isVolume);
  const type = resolveOnlineBookType(catalog.detail.type, first?.url);
  if (type === null || bookKindForType(type, 0) !== 'audio') return catalog;
  return { ...catalog, detail: { ...catalog.detail, type }, bookKind: 'audio' };
}

export async function loadSourceCatalog(
  sourceId: string,
  bookUrl: string,
  options: SourcePreviewOptions = {},
): Promise<SourceCatalogPreview> {
  const report = options.onCatalogProgress;
  const catalog = await loadSourcePreview(
    sourceId,
    bookUrl,
    {
      ...options,
      onCatalogProgress: report
        ? (count, partial) => report(count, partial && withCatalogType(partial))
        : undefined,
    },
    false,
  );
  return withCatalogType(catalog);
}

async function loadSourcePreview(
  sourceId: string,
  bookUrl: string,
  options: SourcePreviewOptions,
  detailOnly: boolean,
): Promise<SourceCatalogPreview> {
  const collector = options.collectActions ? createCatalogActionCollector() : undefined;
  const hooks = { signal: options.signal, onSourceAction: collector?.onSourceAction };
  const publishDetail = options.onDetail
    ? async (detail: SourceBookSummary) => {
        throwIfCancelled(options);
        options.onDetail?.(detail);
        // 让详情先完成一次渲染，再进入可能很长的目录脚本和逐章规则。
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        throwIfCancelled(options);
      }
    : undefined;
  let requestUrl = bookUrl;
  let preview: PreviewRuntime | null = null;
  let progressTimer: ReturnType<typeof setTimeout> | null = null;
  let lastProgressAt: number | null = null;
  let pendingProgress: (() => void) | null = null;
  const publishPendingProgress = () => {
    if (progressTimer !== null) {
      clearTimeout(progressTimer);
      progressTimer = null;
    }

    const next = pendingProgress;
    pendingProgress = null;
    if (!next) return;

    lastProgressAt = Date.now();
    next();
  };

  try {
    preview = await loadPreviewRuntime(sourceId, options, hooks.onSourceAction);
    const runtime = preview.runtime;
    const { runner } = preview;
    const config = runtime.config;
    const optionBookType = resolveOnlineBookType(options.book?.type, bookUrl);
    const initialBook = createLegadoBookContext(
      // JS 源缺省类型需等 mainJs 的 config 加载完成后再确定。
      {
        bookUrl,
        type: optionBookType ?? (isJsSource(config) ? 0 : legadoBookTypeOf(config.bookSourceType)),
      },
      options.book ?? {},
    );
    // 封面解密与正文图片走独立下载通道，需要会话 Cookie 才能访问需要登录的图床
    const cookieFor = (url: string) => jarCookieFor(runtime.state, hostOfUrl(url));
    throwIfCancelled(options);

    // 纯 JS 单文件书源：执行 mainJs 的 getBookInfo / getChapters，不走详情页与目录规则
    if (isJsSource(config)) {
      const info = await runJsSourceBookInfo(runtime, initialBook, {
        canReName: options.canReName,
        sourceFieldsOnly: options.sourceFieldsOnly,
        hooks,
      });

      throwIfCancelled(options);

      if (info.bookKind === 'file' || detailOnly) {
        if (info.bookKind === 'file' && info.detail.downloadUrls.length === 0) {
          throw new AppError('VALIDATION_FAILED', '文件书源没有解析到下载链接');
        }

        await appendSourceDebugLog({
          sourceId,
          level: 'info',
          message: `JS 源详情解析成功：${info.detail.name ?? '未命名'}`,
          detail: bookUrl,
        }).catch(() => undefined);

        return {
          detail: info.detail,
          chapters: [],
          requestUrl: bookUrl,
          finalBookUrl: bookUrl,
          bookKind: info.bookKind,
        };
      }

      if (publishDetail) await publishDetail(info.detail);
      const chapters = await runJsSourceChapters(runtime, info.book, hooks);

      throwIfCancelled(options);

      // JS 源的 getChapters 一次性返回数组。数组到达后立即通知首次阅读，正文可以与后续落库并行。
      options.onCatalogProgress?.(
        chapters.length,
        options.includePartialCatalog
          ? {
              chapters: chapters.slice(),
              detail: info.detail,
              finalBookUrl: bookUrl,
              bookKind: info.bookKind,
              reverse: false,
            }
          : undefined,
      );

      const chapterCount = chapters.filter((chapter) => !chapter.isVolume).length;

      // 对齐参考 JsSourceBook.getChapterListAwait：parseChapters 结果为空直接抛 TocEmptyException，
      // 不能让预览按「解析成功、目录为空」返回（文本源的空目录由服务层既有兜底处理）。
      // 判空口径与日志、测源侧统一为过滤分卷后的章节数，空目录不再先写 warn 再由 catch 重复记 error。
      if (chapterCount === 0) {
        throw new AppError('TOC_EMPTY', '目录解析结果为空，请检查书源的目录规则');
      }

      await appendSourceDebugLog({
        sourceId,
        level: 'info',
        message: `JS 源详情与目录解析成功：${info.detail.name ?? '未命名'}，共 ${chapterCount} 章`,
        detail: bookUrl,
      }).catch(() => undefined);

      return {
        detail: info.detail,
        chapters,
        actions: collector?.finish(chapters, info.detail.tocUrl?.trim() || bookUrl),
        requestUrl: bookUrl,
        finalBookUrl: bookUrl,
        bookKind: info.bookKind,
      };
    }

    // 非预览调用也可在本次 preUpdateJs 重抓详情时复用解密结果。
    const coverCache = options.coverCache ?? { current: null };
    /**
     * 解析一页详情。
     *
     * `bookUrlForContext` 是本次详情解析对应的书籍地址：preUpdateJs 的 reGetBook 换成新书址后，
     * 详情请求头、URL 选项脚本、详情字段脚本与封面解密都必须基于新地址
     * （书源常按 bookUrl 生成签名或拼 Referer），因此由调用方显式传入，不能回退到初始地址。
     */
    const fetchDetailPage = async (targetUrl: string, bookUrlForContext: string) => {
      // 只覆盖 bookUrl，其余字段沿用初始上下文：canReName=false 时
      // parseBookDetail 仍能读到本地书名与作者
      const detailBook = createLegadoBookContext({ bookUrl: bookUrlForContext }, initialBook);
      const detailHeaders = await resolveSourceHeaders(config.headerText, config.header, runner, {
        book: detailBook,
        baseUrl: targetUrl,
      });
      const response = await requestRuntimeSourceContent(
        runtime,
        targetUrl,
        {
          headers: detailHeaders,
          charset: config.charset ?? undefined,
          sourceUrl: runtime.source.url,
          concurrentRate: config.concurrentRate,
          signal: options.signal,
          runScript: runner,
          scriptValues: { book: detailBook, baseUrl: targetUrl },
        },
        hooks,
      );

      throwIfCancelled(options);

      const detail = await parseBookDetail(
        response.text,
        config,
        response.url,
        {
          runner,
          values: { book: detailBook },
        },
        { canReName: options.canReName, onDetail: publishDetail, skipToc: detailOnly },
      );
      const coverBook = createLegadoBookContext(
        {
          bookUrl: bookUrlForContext,
          type: detail.type,
          tocUrl: detail.tocUrl,
          name: detail.name,
          author: detail.author,
          kind: detail.kind,
          coverUrl: detail.coverUrl,
          intro: detail.intro,
          latestChapterTitle: detail.lastChapter,
          updateTime: detail.updateTime,
          wordCount: detail.wordCount,
          downloadUrls: detail.downloadUrls,
        },
        initialBook,
      );

      // 配置了 coverDecodeJs 时下载封面字节并解密为 data URL，失败保留原封面地址
      const sourceCoverUrl = detail.coverUrl;
      if (!options.skipCoverDecode) {
        const cachedCover = coverCache.current;
        if (
          cachedCover?.sourceId === sourceId &&
          cachedCover.bookUrl === bookUrlForContext &&
          cachedCover.sourceUrl === sourceCoverUrl
        ) {
          detail.coverUrl = cachedCover.decodedUrl;
        } else {
          detail.coverUrl = await decodeSourceCover(
            sourceCoverUrl,
            config,
            { runner, values: { book: coverBook }, cookieFor },
            { signal: options.signal },
          );

          throwIfCancelled(options);
          const decodedCoverUrl = detail.coverUrl;

          // 只在真正解出 data URL 时缓存；失败保留原地址时仍允许后续重试
          if (sourceCoverUrl && decodedCoverUrl && decodedCoverUrl !== sourceCoverUrl) {
            coverCache.current = {
              sourceId,
              bookUrl: bookUrlForContext,
              sourceUrl: sourceCoverUrl,
              decodedUrl: decodedCoverUrl,
            };
          }
        }
      }

      if (detail.coverUrl !== sourceCoverUrl && config.bookSourceType !== 3 && publishDetail) {
        await publishDetail(detail);
      }
      return { detail, response };
    };

    let currentBookUrl = bookUrl;
    let detailPage = await fetchDetailPage(currentBookUrl, currentBookUrl);
    let detail = detailPage.detail;
    let detailResponse = detailPage.response;

    // 文件书源（bookSourceType=3）没有章节目录：详情阶段取 downloadUrls，缺失时报错
    if (config.bookSourceType === 3 || detailOnly) {
      const bookKind = bookKindForType(detail.type, config.bookSourceType);
      if (bookKind === 'file' && detail.downloadUrls.length === 0) {
        throw new AppError('VALIDATION_FAILED', '文件书源没有解析到下载链接');
      }

      return {
        detail,
        chapters: [],
        requestUrl: currentBookUrl,
        finalBookUrl: currentBookUrl,
        bookKind,
      };
    }

    const buildBookContext = () =>
      createLegadoBookContext(
        {
          bookUrl: currentBookUrl,
          type: detail.type,
          tocUrl: detail.tocUrl,
          name: detail.name,
          author: detail.author,
          kind: detail.kind,
          coverUrl: detail.coverUrl,
          intro: detail.intro,
          latestChapterTitle: detail.lastChapter,
          updateTime: detail.updateTime,
          wordCount: detail.wordCount,
          downloadUrls: detail.downloadUrls,
        },
        initialBook,
      );
    let bookContext = buildBookContext();
    let tocUrl = detail.tocUrl
      ? resolveRuleUrl(detailResponse.url, detail.tocUrl)
      : detailResponse.url;

    // 目录更新前脚本：先执行一次以捕获 java.refreshTocUrl() / java.reGetBook() 动作，
    // 并记录这次执行的输入与返回值；目录内容与地址都没变时交给 parseCatalog 复用，
    // 只有重新抓取导致内容变化时才在真实目录页上再执行一次。
    const preUpdateJs = (config.ruleToc.preUpdateJs ?? '').trim();
    let preUpdateRun: { baseUrl: string; input: string; output: string } | null = null;

    if (preUpdateJs) {
      const requested: { action: LegadoJsAction | null } = { action: null };
      const preUpdateCode = parseScriptRule(preUpdateJs)?.code ?? preUpdateJs;
      const tocInput = detail.tocHtml ?? detailResponse.text;

      try {
        const result = await runSourceScript(preview.runtime, preUpdateCode, {
          values: {
            book: bookContext,
            baseUrl: tocUrl,
            preUpdateJs: true,
            fromBookInfo: true,
            src: tocInput,
            result: tocInput,
          },
          persist: false,
          signal: options.signal,
          onSourceAction: (action, values) => {
            collector?.onSourceAction(action, values);
            if (
              !requested.action &&
              (action.type === 'refreshTocUrl' || action.type === 'reGetBook')
            ) {
              requested.action = action;
            }
          },
        });

        preUpdateRun = {
          baseUrl: tocUrl,
          input: tocInput,
          output: scriptValueToText(result.value),
        };

        if (!requested.action) {
          const found = result.actions.find(
            (action) => action.type === 'refreshTocUrl' || action.type === 'reGetBook',
          );

          if (found) {
            requested.action = found;
          }
        }
      } catch (error) {
        if (error instanceof AppError && error.code === 'CANCELLED') {
          throw error;
        }
        // preUpdateJs 失败不阻断目录解析
      }

      if (requested.action?.type === 'reGetBook') {
        const name = typeof bookContext.name === 'string' ? bookContext.name : '';
        const author = typeof bookContext.author === 'string' ? bookContext.author : '';
        const nextBookUrl = await searchBookUrlForRefresh(
          preview.runtime,
          // 换址搜索不属于本次详情或目录，不收集搜索结果脚本的宿主动作。
          collector ? createRuleRunner(runtime, { signal: options.signal }) : runner,
          name,
          author,
          bookKindForType(bookContext.type, config.bookSourceType),
          options.signal,
        );

        if (nextBookUrl) {
          currentBookUrl = nextBookUrl;
        }
      }

      if (requested.action) {
        detailPage = await fetchDetailPage(currentBookUrl, currentBookUrl);
        detail = detailPage.detail;
        detailResponse = detailPage.response;
        bookContext = buildBookContext();
        tocUrl = detail.tocUrl
          ? resolveRuleUrl(detailResponse.url, detail.tocUrl)
          : detailResponse.url;
      }
    }

    const tocContext = { runner, values: { book: bookContext } };
    requestUrl = tocUrl;

    let tocHtml = detail.tocHtml ?? detailResponse.text;
    let tocPageUrl = detailResponse.url;

    if (tocUrl !== detailResponse.url) {
      throwIfCancelled(options);
      const tocHeaders = await resolveSourceHeaders(config.headerText, config.header, runner, {
        book: bookContext,
        baseUrl: tocUrl,
      });
      const tocResponse = await requestRuntimeSourceContent(
        runtime,
        tocUrl,
        {
          headers: tocHeaders,
          charset: config.charset ?? undefined,
          sourceUrl: runtime.source.url,
          concurrentRate: config.concurrentRate,
          signal: options.signal,
          runScript: runner,
          scriptValues: { book: bookContext, baseUrl: tocUrl },
        },
        hooks,
      );
      tocHtml = tocResponse.text;
      tocPageUrl = tocResponse.url;
    }

    throwIfCancelled(options);
    // 目录内容与地址都没变时复用首次执行结果（含非空返回值替换目录页的语义）；
    // 独立目录页或 reGetBook / refreshTocUrl 重抓后内容已变，交给 parseCatalog
    // 在真实目录页上再执行一次。
    const preUpdateJsResult =
      preUpdateRun !== null && preUpdateRun.baseUrl === tocUrl && preUpdateRun.input === tocHtml
        ? { body: preUpdateRun.output }
        : null;
    const catalogConfig = bookRuleConfig(config, detail.type);
    const bookKind = getLegadoBookKind(catalogConfig.bookSourceType);
    const reverse = !!config.ruleToc.chapterList?.trim().startsWith('-');
    const needsNextChapter = !!config.ruleContent.nextContentUrl?.trim();
    const scheduleProgress = (processed: number, snapshot: () => SourceChapter[]) => {
      // 第一章立即通知。后续只在实际发布时复制列表，避免长目录逐章复制占用正文加载时间。
      pendingProgress = () =>
        options.onCatalogProgress?.(
          processed,
          options.includePartialCatalog
            ? {
                chapters: snapshot(),
                detail,
                finalBookUrl: currentBookUrl,
                bookKind,
                reverse,
                needsNextChapter,
              }
            : undefined,
        );
      const delay = lastProgressAt === null ? 0 : 200 - (Date.now() - lastProgressAt);
      if (delay <= 0) {
        publishPendingProgress();
      } else if (progressTimer === null) {
        progressTimer = setTimeout(publishPendingProgress, delay);
      }
    };
    const chapters = await parseCatalog(tocHtml, catalogConfig, tocUrl, tocContext, {
      firstPageUrl: tocPageUrl,
      onChapterParsed: options.onCatalogProgress
        ? (index, chapter, fallback, snapshot) => {
            collector?.onChapterParsed(index, chapter, fallback);
            scheduleProgress(index + 1, snapshot);
          }
        : collector?.onChapterParsed,
      fromBookInfo: true,
      signal: options.signal,
      ...(preUpdateJsResult ? { preUpdateJsResult } : {}),
      requestContent: (url, requestOptions) =>
        requestRuntimeSourceContent(runtime, url, requestOptions, hooks),
    });
    publishPendingProgress();
    throwIfCancelled(options);
    const chapterCount = chapters.filter((chapter) => !chapter.isVolume).length;

    await appendSourceDebugLog({
      sourceId,
      level: chapterCount > 0 ? 'info' : 'warn',
      message:
        chapterCount > 0
          ? `详情与目录解析成功：${detail.name ?? '未命名'}，共 ${chapterCount} 章`
          : `目录解析结果为空，请检查书源的目录规则：${detail.name ?? '未命名'}`,
      detail: tocUrl,
    }).catch(() => undefined);

    return {
      detail,
      chapters,
      actions: collector?.finish(chapters, tocPageUrl),
      requestUrl: tocUrl,
      finalBookUrl: currentBookUrl,
      bookKind,
    };
  } catch (error) {
    // 目录解析中途失败时仍把最近一批已解析章节交给首次阅读页。
    publishPendingProgress();
    if (error instanceof AppError && error.code === 'CANCELLED') {
      throw error;
    }

    const message = getErrorMessage(error);

    await appendSourceDebugLog({
      sourceId,
      level: 'error',
      message: `详情或目录解析失败：${message}`,
      detail: requestUrl,
    }).catch(() => undefined);

    throw error instanceof AppError ? error : new AppError('UNKNOWN', message, error);
  } finally {
    if (progressTimer !== null) {
      clearTimeout(progressTimer);
      progressTimer = null;
    }
    pendingProgress = null;
    if (preview) {
      await flushSourceRuntime(preview.runtime).catch(() => undefined);
    }
  }
}

export interface SourceContentPreview {
  text: string;
  requestUrl: string;
  /** 文本书源未配置正文规则，返回的是回落的章节地址 */
  contentFallback?: boolean;
}

export async function loadSourceContent(
  sourceId: string,
  chapterUrl: string,
  options: SourcePreviewOptions = {},
): Promise<SourceContentPreview> {
  let preview: PreviewRuntime | null = null;

  try {
    preview = await loadPreviewRuntime(sourceId, options);
    bindChapterTheme(preview.runtime);
    throwIfCancelled(options);

    // 纯 JS 单文件书源：执行 mainJs 的 getContent
    if (isJsSource(preview.runtime.config)) {
      const chapterOption = options.chapter ?? {};
      const optionTitle = typeof chapterOption.title === 'string' ? chapterOption.title : '';

      if (chapterOption.isVolume === true && optionTitle && chapterUrl.startsWith(optionTitle)) {
        const tag = typeof chapterOption.tag === 'string' ? chapterOption.tag : '';
        return { text: tag, requestUrl: chapterUrl };
      }

      const bookContext = createLegadoBookContext({}, options.book ?? {});
      const chapterBase = { bookUrl: bookContext.bookUrl, ...(options.chapter ?? {}) };
      const chapterContext = createLegadoChapterContext({ url: chapterUrl }, chapterBase);
      const parsed = await runJsSourceContent(
        preview.runtime,
        {
          book: bookContext,
          chapter: chapterContext,
          nextChapterUrl: options.nextChapterUrl ?? '',
          baseUrl: chapterUrl,
        },
        { signal: options.signal },
      );

      throwIfCancelled(options);

      // 正文里的内联标签标记只服务于阅读页着色，图片占位符也只用于阅读页渲染
      const text = stripReaderImageMarkers(stripTagMarks(parsed.content));

      await appendSourceDebugLog({
        sourceId,
        level: 'info',
        message: `JS 源正文解析成功：${text.length} 字`,
        detail: chapterUrl,
      }).catch(() => undefined);

      return { text, requestUrl: chapterUrl };
    }

    const type = resolveOnlineBookType(options.book?.type, chapterUrl);
    const config = bookRuleConfig(preview.runtime.config, type);
    const direct = directChapterContent(config, chapterUrl, options.chapter?.resourceUrl);
    if (direct !== null) {
      const emptyRuleText = getLegadoBookKind(config.bookSourceType) === 'text';

      if (emptyRuleText) {
        await appendSourceDebugLog({
          sourceId,
          level: 'warn',
          message: '书源未配置正文规则，已按 Legado 语义把章节地址作为正文',
          detail: chapterUrl,
        }).catch(() => undefined);
      }

      return {
        text: direct,
        requestUrl: chapterUrl,
        ...(emptyRuleText ? { contentFallback: true } : {}),
      };
    }

    const chapterOption = options.chapter ?? {};
    const optionTitle = typeof chapterOption.title === 'string' ? chapterOption.title : '';

    if (chapterOption.isVolume === true && optionTitle && chapterUrl.startsWith(optionTitle)) {
      const tag = typeof chapterOption.tag === 'string' ? chapterOption.tag : '';
      return { text: tag, requestUrl: chapterUrl };
    }

    // 正文里的内联标签标记只服务于阅读页着色，图片占位符也只用于阅读页渲染；
    // 预览显示前统一转成纯文本，避免露出标记与图片地址
    const bookContext = createLegadoBookContext(
      { type: type ?? legadoBookTypeOf(config.bookSourceType) },
      options.book ?? {},
    );
    const chapterBase = { bookUrl: bookContext.bookUrl, ...(options.chapter ?? {}) };
    const chapterContext = createLegadoChapterContext({ url: chapterUrl }, chapterBase);
    const values = {
      book: bookContext,
      chapter: chapterContext,
      nextChapterUrl: options.nextChapterUrl ?? '',
    };
    const contentHeaders = await resolveSourceHeaders(
      config.headerText,
      config.header,
      preview.runner,
      { ...values, baseUrl: chapterUrl },
    );
    const response = await requestRuntimeSourceContent(preview.runtime, chapterUrl, {
      headers: contentHeaders,
      charset: config.charset ?? undefined,
      sourceUrl: preview.runtime.source.url,
      concurrentRate: config.concurrentRate,
      signal: options.signal,
      runScript: preview.runner,
      scriptValues: { ...values, baseUrl: chapterUrl },
      ...getContentWebViewOptions(config),
    });
    throwIfCancelled(options);
    const previewRuntime = preview.runtime;
    const text = stripReaderImageMarkers(
      stripTagMarks(
        await parseContent(
          response.text,
          config,
          response.url,
          {
            runner: preview.runner,
            values,
          },
          {
            firstPageUrl: response.url,
            signal: options.signal,
            decodeImages: false,
            requestContent: (url, requestOptions) =>
              requestRuntimeSourceContent(previewRuntime, url, requestOptions),
          },
        ),
      ),
    );

    await appendSourceDebugLog({
      sourceId,
      level: 'info',
      message: `正文解析成功：${text.length} 字`,
      detail: response.url,
    }).catch(() => undefined);

    return { text, requestUrl: response.url };
  } catch (error) {
    if (error instanceof AppError && error.code === 'CANCELLED') {
      throw error;
    }

    const message = getErrorMessage(error);

    await appendSourceDebugLog({
      sourceId,
      level: 'error',
      message: `正文解析失败：${message}`,
      detail: chapterUrl,
    }).catch(() => undefined);

    throw error instanceof AppError ? error : new AppError('UNKNOWN', message, error);
  } finally {
    if (preview) {
      await flushSourceRuntime(preview.runtime).catch(() => undefined);
    }
  }
}
