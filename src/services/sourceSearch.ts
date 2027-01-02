import type { BookSource } from '@/domain';
import { aggregateSearchUrls, readAggregateBookData } from '@/engine/source/aggregateBook';
import { isJsSource } from '@/engine/source/legadoConfig';
import {
  buildSearchRequest,
  parseSearchResults,
  readLegadoSearchConfig,
  searchBookKey,
  supportsSearchPagination,
  type SourceSearchBook,
} from '@/engine/source/legadoSearch';
import { loadBookSource, loadSources } from '@/services/bookSources';
import { runJsSourceSearch } from '@/services/jsSource';
import { loadNetworkSettings } from '@/services/networkSettings';
import {
  createRuleRunner,
  createSourceRuntime,
  flushSourceRuntime,
  requestRuntimeSourceContent,
  type SourceRuntime,
} from '@/services/sourceScript';
import { appendSourceDebugLog } from '@/services/sourceDebugLogs';
import { AppError, getErrorMessage } from '@/utils/errors';

/**
 * 多书源并发搜索。
 *
 * 默认搜索全部启用且允许搜索的书源，同时发出的请求数取自「我的 → 网络设置」
 * （1-64，默认 4）。调用方仍可通过 `maxSources` 主动限制数量，单个书源失败不会
 * 中断整次搜索，失败原因随结果一起返回。
 */

/** 每个分类独立记录最近请求的页码。失败重试原页，成功才推进。 */
export interface SearchVariantPage {
  kind: 'text' | 'audio';
  page: number;
  failed: boolean;
  ended: boolean;
}

export interface SourceSearchGroup {
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  books: SourceSearchBook[];
  /** 规则支持传入页码，实际是否有下一页要等请求后才能确定。 */
  canPaginate?: boolean;
  variants?: SearchVariantPage[];
  error: string | null;
  elapsedMs: number;
}

export interface MultiSourceSearchResult {
  groups: SourceSearchGroup[];
  totalBooks: number;
  searchedSources: number;
  failedSources: number;
  canceled: boolean;
}

export interface SearchAcrossSourcesOptions {
  /** 已加载的书源列表；传入时不再重复读取数据库 */
  sources?: readonly BookSource[];
  /** 可选的书源数量上限；未传入时搜索全部可用书源 */
  maxSources?: number;
  shouldCancel?: () => boolean;
  signal?: AbortSignal;
  /** 显式传入 sources 时是否忽略 enabledSearch 过滤（书源详情内的指定书源搜索） */
  ignoreEnabledSearch?: boolean;
  /** 书城同时查小说和有声书，切换类型时只需在当前结果内筛选。 */
  includeBookVariants?: boolean;
  /** 每个书源完成后回调当前已返回的结果（按书源原顺序），用于渐进展示 */
  onUpdate?: (result: MultiSourceSearchResult) => void;
  /** 书源列表确定后回调本次参与搜索的 sourceId 列表 */
  onSourcesResolved?: (sourceIds: readonly string[]) => void;
}

/** 交替保留各分类的靠前结果，避免限量缓存被第一种类型占满。 */
function mergeSearchVariants(lists: SourceSearchBook[][]): SourceSearchBook[] {
  const books = new Map<string, SourceSearchBook>();
  const length = Math.max(...lists.map((list) => list.length));
  for (let index = 0; index < length; index += 1) {
    for (const list of lists) {
      const book = list[index];
      if (!book) continue;
      const key = searchBookKey(book);
      if (!books.has(key)) books.set(key, book);
    }
  }
  return [...books.values()];
}

async function searchRuntimePage(
  runtime: SourceRuntime,
  keyword: string,
  page: number,
  { signal, shouldCancel, includeBookVariants }: SearchAcrossSourcesOptions,
  previous?: readonly SearchVariantPage[],
): Promise<Pick<SourceSearchGroup, 'books' | 'error' | 'variants'>> {
  const checkCanceled = () => {
    if (signal?.aborted || shouldCancel?.()) throw new AppError('CANCELLED', '搜索已取消');
  };
  checkCanceled();
  if (isJsSource(runtime.config)) {
    return { books: await runJsSourceSearch(runtime, keyword, page, { signal }), error: null };
  }

  const { source } = runtime;
  const runner = createRuleRunner(runtime, { signal });
  const config = readLegadoSearchConfig(source.rawConfig);
  const request = await buildSearchRequest(source.url, config, keyword, runner, page);
  const urls = includeBookVariants
    ? aggregateSearchUrls(request, runtime.state.variables)
    : [request.url];

  const search = async (url: string, target = request, targetPage = page) => {
    checkCanceled();
    const { url: _url, ...options } = target;
    const response = await requestRuntimeSourceContent(runtime, url, {
      ...options,
      charset: target.charset ?? undefined,
      runScript: runner,
      scriptValues: { key: keyword, page: targetPage, baseUrl: source.url },
      sourceUrl: source.url,
      concurrentRate: runtime.config.concurrentRate,
      signal,
      urlTemplateEvaluated: true,
    });
    checkCanceled();
    // 聚合源在列表脚本里发请求。区分被脚本容错吞掉的失败与真正的空页。
    let listError: string | null = null;
    const books = await parseSearchResults(
      response.text,
      config,
      response.url,
      runner,
      urls.length > 1
        ? (event) => {
            if (event.field === 'ruleSearch.bookList' && event.status === 'error') {
              listError = event.error || '分类列表请求失败';
            }
          }
        : undefined,
      url,
    );
    if (listError && !books.length) throw new AppError('RULE_UNSUPPORTED', listError);
    return books;
  };
  if (urls.length === 1) return { books: await search(request.url), error: null };

  // 同一书源共享脚本会话，串行执行以遵守并发限制。一个分类失败时保留另一类的结果。
  const paged = supportsSearchPagination(runtime.config.searchUrl, runtime.config.headerText);
  const lists: SourceSearchBook[][] = [];
  const variants: SearchVariantPage[] = [];
  let failure: string | null = null;
  const kindOf = (url: string) => (readAggregateBookData(url)?.tab === '听书' ? 'audio' : 'text');
  for (const url of urls) {
    const kind = kindOf(url);
    const last = previous?.find((item) => item.kind === kind);
    if (last?.ended) {
      variants.push(last);
      continue;
    }
    const targetPage = last ? last.page + (last.failed ? 0 : 1) : page;
    try {
      checkCanceled();
      // 分类页码分岔时按实际页码重新运行搜索脚本，保留请求参数与脚本上下文。
      const target =
        targetPage === page
          ? request
          : await buildSearchRequest(source.url, config, keyword, runner, targetPage);
      const address =
        target === request
          ? url
          : aggregateSearchUrls(target, runtime.state.variables).find(
              (item) => kindOf(item) === kind,
            );
      if (!address) throw new AppError('RULE_UNSUPPORTED', '搜索分类已变化，请重新搜索');
      const books = await search(address, target, targetPage);
      lists.push(books);
      variants.push({ kind, page: targetPage, failed: false, ended: !paged || books.length === 0 });
    } catch (error) {
      checkCanceled();
      if (error instanceof AppError && error.code === 'CANCELLED') throw error;
      failure = getErrorMessage(error) || '分类搜索失败';
      variants.push({ kind, page: targetPage, failed: true, ended: false });
    }
  }
  if (failure) {
    await appendSourceDebugLog({
      sourceId: source.id,
      level: 'warn',
      message: `分类搜索失败：${failure}`,
    }).catch(() => undefined);
  }
  return { books: mergeSearchVariants(lists), error: failure, variants };
}

export async function searchAcrossSources(
  keyword: string,
  onProgress?: (done: number, total: number) => void,
  options: SearchAcrossSourcesOptions = {},
): Promise<MultiSourceSearchResult> {
  const trimmed = keyword.trim();

  if (!trimmed) {
    throw new AppError('VALIDATION_FAILED', '请输入搜索关键词');
  }

  const isCanceled = () => Boolean(options.shouldCancel?.()) || Boolean(options.signal?.aborted);

  const rawSources =
    options.sources ?? (await loadSources({ enabledOnly: true, limit: -1 })).sources;
  const searchableSources = options.ignoreEnabledSearch
    ? rawSources
    : rawSources.filter((source) => source.enabledSearch);
  const sources =
    options.maxSources === undefined
      ? searchableSources
      : searchableSources.slice(0, Math.max(1, Math.floor(options.maxSources)));

  if (sources.length === 0) {
    throw new AppError('VALIDATION_FAILED', '没有可用的搜索书源，请先在书源页导入并启用');
  }

  options.onSourcesResolved?.(sources.map((source) => source.id));

  const { searchConcurrency } = await loadNetworkSettings();
  const groups: (SourceSearchGroup | undefined)[] = new Array(sources.length);
  let cursor = 0;
  let done = 0;
  let canceled = false;

  const buildResult = (): MultiSourceSearchResult => {
    const resolvedGroups = groups.filter((group): group is SourceSearchGroup => Boolean(group));

    return {
      groups: resolvedGroups,
      totalBooks: resolvedGroups.reduce((total, group) => total + group.books.length, 0),
      searchedSources: resolvedGroups.length,
      failedSources: resolvedGroups.filter((group) => group.error !== null).length,
      canceled: canceled || isCanceled(),
    };
  };

  const worker = async (): Promise<void> => {
    while (cursor < sources.length && !canceled && !isCanceled()) {
      const index = cursor;
      cursor += 1;

      const source = sources[index];

      if (!source) {
        continue;
      }

      const startedAt = Date.now();
      let runtime: SourceRuntime | null = null;

      try {
        runtime = await createSourceRuntime(source);
        const { books, error, variants } = await searchRuntimePage(runtime, trimmed, 1, {
          signal: options.signal,
          shouldCancel: () => canceled || isCanceled(),
          includeBookVariants: options.includeBookVariants,
        });

        if (canceled || isCanceled()) {
          canceled = true;
          break;
        }

        const { searchUrl, headerText } = runtime.config;
        groups[index] = {
          sourceId: source.id,
          sourceName: source.name,
          sourceUrl: source.url,
          books,
          variants,
          canPaginate: variants
            ? variants.some((item) => !item.ended)
            : books.length > 0 &&
              (isJsSource(runtime.config) || supportsSearchPagination(searchUrl, headerText)),
          error,
          elapsedMs: Date.now() - startedAt,
        };
      } catch (error) {
        if (isCanceled() || (error instanceof AppError && error.code === 'CANCELLED')) {
          canceled = true;
          break;
        }

        const message = getErrorMessage(error);

        groups[index] = {
          sourceId: source.id,
          sourceName: source.name,
          sourceUrl: source.url,
          books: [],
          error: message,
          elapsedMs: Date.now() - startedAt,
        };

        await appendSourceDebugLog({
          sourceId: source.id,
          level: 'warn',
          message: `多书源搜索「${trimmed}」失败：${message}`,
          detail: source.url,
        }).catch(() => undefined);
      } finally {
        if (!canceled && !isCanceled()) {
          done += 1;
          onProgress?.(done, sources.length);
          options.onUpdate?.(buildResult());
        }

        if (runtime) {
          await flushSourceRuntime(runtime).catch(() => undefined);
        }
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(searchConcurrency, sources.length) }, () => worker()),
  );

  return buildResult();
}

/**
 * 单个书源的指定页搜索，用于书城列表滚动翻页。
 *
 * 复用与多书源搜索相同的请求与解析流程，把 page 传给 searchUrl 的 `{{page}}`
 * 占位、POST 请求体与 `<js>` 搜索脚本；失败时把原因放进返回的 error 字段，
 * 便于结果页原地重试。
 */
export async function searchSourcePage(
  sourceId: string,
  keyword: string,
  page: number,
  signal?: AbortSignal,
  previous?: readonly SearchVariantPage[],
): Promise<SourceSearchGroup> {
  const trimmed = keyword.trim();
  const safePage = Math.max(1, Math.floor(page));

  if (!trimmed) {
    throw new AppError('VALIDATION_FAILED', '请输入搜索关键词');
  }

  const { source } = await loadBookSource(sourceId);
  if (signal?.aborted) {
    throw new AppError('CANCELLED', '搜索已取消');
  }
  // 搜索页可能一直驻留在标签页中，不向后来已停用的书源自动发请求。
  if (!source.enabled || !source.enabledSearch) {
    return {
      sourceId,
      sourceName: source.name,
      sourceUrl: source.url,
      books: [],
      error: null,
      elapsedMs: 0,
    };
  }

  const startedAt = Date.now();
  let runtime: SourceRuntime | null = null;

  try {
    runtime = await createSourceRuntime(source);
    const result = await searchRuntimePage(
      runtime,
      trimmed,
      safePage,
      { signal, includeBookVariants: true },
      previous,
    );

    return {
      sourceId: source.id,
      sourceName: source.name,
      sourceUrl: source.url,
      ...result,
      elapsedMs: Date.now() - startedAt,
    };
  } catch (error) {
    if (signal?.aborted || (error instanceof AppError && error.code === 'CANCELLED')) {
      throw error;
    }
    const message = getErrorMessage(error);

    await appendSourceDebugLog({
      sourceId: source.id,
      level: 'warn',
      message: `书源「${source.name}」第 ${safePage} 页搜索「${trimmed}」失败：${message}`,
      detail: source.url,
    }).catch(() => undefined);

    return {
      sourceId: source.id,
      sourceName: source.name,
      sourceUrl: source.url,
      books: [],
      error: message,
      elapsedMs: Date.now() - startedAt,
    };
  } finally {
    if (runtime) {
      await flushSourceRuntime(runtime).catch(() => undefined);
    }
  }
}
