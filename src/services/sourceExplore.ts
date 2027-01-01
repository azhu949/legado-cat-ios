import { cloneSessionState } from '@/engine/legado-js/interpreter';
import type {
  LegadoBrowserHandler,
  LegadoBrowserPageOptions,
  LegadoJsAction,
} from '@/engine/legado-js/types';
import {
  readOptionBody,
  readOptionCharset,
  readOptionHeaders,
  readOptionMethod,
  splitUrlOptions,
} from '@/engine/legado-js/urlOptions';
import { mergeHomepageEntries, parseSourceModules } from '@/engine/source/legadoModules';
import { resolveUrlRule } from '@/engine/source/urlRule';
import { resolveSourceHeaders } from '@/engine/source/legadoHeader';
import {
  isJsSource,
  legadoBookTypeOf,
  resolveSourceLoginScript,
} from '@/engine/source/legadoConfig';
import {
  ExploreUrlFormatError,
  applyExplorePageUrl,
  canExplorePagePaginate,
  classifyExploreEntry,
  initialExploreFilterValues,
  isHomepageRanking,
  readLegadoExploreConfig,
  resolveExploreAction,
  resolveExploreBookRules,
  resolveExploreEntryViewNames,
  resolveExploreRequestUrl,
  resolveExploreUrl,
  type ExploreEntry,
} from '@/engine/source/legadoExplore';
import { parseBookList, type SourceSearchBook } from '@/engine/source/legadoSearch';
import { hasUrlTemplate, renderUrlTemplate } from '@/engine/source/urlTemplate';
import { AppError, getErrorMessage, isScriptAbortError } from '@/utils/errors';
import { getNetworkSettings } from '@/services/networkSettings';

import { loadJsSourceMeta, runJsSourceExplore } from './jsSource';
import { openSourceBrowserPage } from './sourceBrowser';
import { sourceHasLogin } from './sourceLogin';

import {
  createRuleRunner,
  flushSourceRuntime,
  loadSourceRuntime,
  requestRuntimeSourceContent,
  runSourceScript,
  type SourceRuntime,
} from './sourceScript';
import { loadSourceSession, updateSourceSession } from './sourceSession';
import { appendSourceDebugLog } from './sourceDebugLogs';

/**
 * 书源发现页。
 *
 * 发现页入口由 exploreUrl 脚本生成（分类、筛选按钮等），
 * 点击带地址的入口后再用 ruleExplore 解析书籍列表。
 */

interface ExploreLoadOptions {
  signal?: AbortSignal;
  /** 单源找书页复用本次运行时检测搜索与登录，聚合和测源不额外执行脚本。 */
  onCapabilities?: (capabilities: { canSearch: boolean; canLogin: boolean }) => void;
}

export async function loadExploreEntries(
  sourceId: string,
  options: ExploreLoadOptions = {},
): Promise<ExploreEntry[]> {
  if (options.signal?.aborted) {
    throw new AppError('CANCELLED', '已停止测试');
  }

  const runtime = await loadSourceRuntime(sourceId);
  const config = readLegadoExploreConfig(runtime.config);
  let exploreUrlText = config.exploreUrl;
  const modules = parseSourceModules(
    runtime.config.homepageModules,
    'homepageModules',
    (message) => {
      void appendSourceDebugLog({ sourceId, level: 'error', message }).catch(() => undefined);
    },
  );

  // 纯 JS 单文件书源的 exploreUrl 通常写在 mainJs 的 config 对象里，原始配置缺失时从元数据补齐
  const jsSource = isJsSource(runtime.config);
  let canSearch = !jsSource && Boolean(runtime.config.searchUrl?.trim());
  if (jsSource && (!exploreUrlText.trim() || options.onCapabilities)) {
    try {
      const meta = await loadJsSourceMeta(runtime, { signal: options.signal });

      if (!exploreUrlText.trim()) exploreUrlText = meta.config.exploreUrl;
      canSearch = Boolean(meta.functions.search);
    } catch (error) {
      if (options.signal?.aborted || isScriptAbortError(error)) {
        throw error;
      }

      if (!exploreUrlText.trim() && !modules.length) throw error;
    }
  }
  options.onCapabilities?.({
    canSearch,
    canLogin: sourceHasLogin(
      runtime.config.loginUrl,
      runtime.config.loginUi,
      resolveSourceLoginScript(runtime.config),
      runtime.config.jsLib,
    ),
  });

  if (!exploreUrlText.trim()) {
    return mergeHomepageEntries([], modules, '');
  }

  const refreshRequest: { requested: boolean } = { requested: false };
  const runner = createRuleRunner(runtime, {
    signal: options.signal,
    onSourceAction: (action) => {
      if (action.type === 'refreshExplore') {
        refreshRequest.requested = true;
      }
    },
  });

  try {
    const resolveEntries = () =>
      resolveExploreUrl(exploreUrlText, runtime.source.url, runner, isJsSource(runtime.config));
    const resolved = await resolveEntries();
    const withRefresh = refreshRequest.requested
      ? // 脚本调用 java.refreshExplore()：忽略首次结果，重新拉取一次分类
        await resolveEntries()
      : resolved;
    if (!withRefresh.length && runner.takeErrors?.().length) {
      throw new AppError('RULE_UNSUPPORTED', '书源分类脚本执行失败，请重试或检查书源');
    }
    // viewName 按当前 InfoMap 求值成展示文本（求值失败回落 title，不影响分类本身）
    const entries = await resolveExploreEntryViewNames(withRefresh, {
      runner,
      infoMap: runtime.state.infoMap,
      baseUrl: runtime.source.url,
    });

    return mergeHomepageEntries(entries, modules, exploreUrlText);
  } catch (error) {
    // 取消信号不包装成规则不支持，原样上抛交给调用方按停止处理
    if (options.signal?.aborted || isScriptAbortError(error)) {
      throw error;
    }

    // JSON 数组格式错误时把脚本求值后的完整文本带进调试日志，便于定位是哪段脚本结果破坏了结构
    const resolvedText = error instanceof ExploreUrlFormatError ? error.resolvedText.trim() : '';

    await appendSourceDebugLog({
      sourceId,
      level: 'error',
      message: `发现页加载失败：${getErrorMessage(error)}`,
      detail: resolvedText || runtime.source.url,
    }).catch(() => undefined);

    const fallback = mergeHomepageEntries([], modules, '');
    if (fallback.length) return fallback;
    throw new AppError('RULE_UNSUPPORTED', `发现页加载失败：${getErrorMessage(error)}`, error);
  } finally {
    await flushSourceRuntime(runtime).catch(() => undefined);
  }
}

export interface ExploreBooksResult {
  books: SourceSearchBook[];
  /** 当前分类地址是否能随页码变化；为 false 时前端不应启用下一页 */
  canPaginate: boolean;
}

export async function loadExploreBooks(
  sourceId: string,
  entry: string | ExploreEntry,
  signal?: AbortSignal,
  page = 1,
): Promise<ExploreBooksResult> {
  const entryUrl = typeof entry === 'string' ? entry : entry.url;
  if (!entryUrl) throw new AppError('VALIDATION_FAILED', '该分类没有可用地址');
  const homepage = typeof entry === 'string' ? undefined : entry.homepage;
  const load = async (index: number) =>
    requestExplorePage(
      await loadSourceRuntime(sourceId),
      entryUrl,
      signal,
      index,
      typeof entry === 'string' ? undefined : entry,
    );
  const first = await load(page);
  if (!homepage || typeof entry === 'string') {
    return { books: first.books, canPaginate: first.canPaginate };
  }
  if (!isHomepageRanking(entry)) {
    const infinite = homepage.type === 'waterfall' || homepage.type === 'infiniteGrid';
    return { books: first.books, canPaginate: infinite && first.canPaginate };
  }
  // MD3 排行榜最多补至三页、二十本，翻页失败保留前面已取到的书。
  const books = [...first.books];
  for (let next = 2; first.canPaginate && books.length < 20 && next <= 3; next++) {
    try {
      const result = await load(next);
      if (!result.books.length) break;
      books.push(...result.books);
    } catch (error) {
      if (signal?.aborted || isScriptAbortError(error)) throw error;
      break;
    }
  }
  return { books: books.slice(0, 20), canPaginate: false };
}

/** 仅执行书源配置中的地址脚本，不将响应数据中的地址作为新脚本执行。 */
async function requestExplorePage(
  runtime: SourceRuntime,
  entryUrl: string,
  signal: AbortSignal | undefined,
  page: number,
  entry?: ExploreEntry,
  book?: Record<string, unknown>,
): Promise<ExploreBooksResult & { resolvedUrl: string }> {
  if (signal?.aborted) throw new AppError('CANCELLED', '已取消加载');
  const sourceId = runtime.source.id;
  runtime.temporaryVariable = entry?.homepage?.args;
  const config = readLegadoExploreConfig(runtime.config);
  const runner = createRuleRunner(runtime, { signal });
  const safePage = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
  const values = { baseUrl: runtime.source.url, page: safePage, book };

  try {
    const scripted =
      entry?.homepage || entry?.urlScript || book
        ? await resolveUrlRule(entryUrl, {
            runner,
            values,
            mode: entry?.urlScript ? 'inline' : 'url',
          })
        : null;
    const rule = scripted?.text.trim() ?? entryUrl;
    if (!rule) throw new AppError('RULE_UNSUPPORTED', '地址脚本没有返回可用地址');
    const jsSource = isJsSource(runtime.config);
    const canPaginate =
      jsSource ||
      (scripted?.matched
        ? /\bpage\b/.test(entryUrl)
        : canExplorePagePaginate(rule, config.pageParam));
    const rawEntryUrl = applyExplorePageUrl(
      rule,
      safePage,
      scripted?.matched || jsSource ? null : config.pageParam,
    );
    let requestEntryUrl = rawEntryUrl;

    // 分类地址里的 {{...}} 模板在请求入口求值；页码参数判定（supportsExplorePageParam）已基于原地址完成
    if (hasUrlTemplate(rawEntryUrl)) {
      const inlineOptions = splitUrlOptions(rawEntryUrl).options;
      readOptionHeaders(inlineOptions);
      const inlineCharset = readOptionCharset(inlineOptions) ?? '';
      const rendered = await renderUrlTemplate(rawEntryUrl, {
        runner,
        ...values,
        url: rawEntryUrl,
        // 筛选条写入的 InfoMap：地址里的 {{infoMap[...]}} 表达式按当前选中值拼接参数
        infoMap: runtime.state.infoMap,
        charset: inlineCharset || config.charset || null,
        missingRunner: 'keep',
      });

      if (rendered.text !== '') {
        requestEntryUrl = rendered.text;
      }
    }

    if (!jsSource) {
      requestEntryUrl = resolveExploreRequestUrl(runtime.source.url, requestEntryUrl);
    }
    const { url, options } = /^data:/i.test(requestEntryUrl)
      ? { url: requestEntryUrl, options: {} }
      : splitUrlOptions(requestEntryUrl);
    readOptionHeaders(options);

    // 纯 JS 单文件书源：执行 mainJs 的 explore(url, page)
    if (jsSource) {
      const books = await runJsSourceExplore(runtime, url, safePage, { signal });

      await appendSourceDebugLog({
        sourceId,
        level: 'info',
        message: `JS 源发现页解析成功：${books.length} 条结果`,
        detail: url,
      }).catch(() => undefined);

      return { books, canPaginate, resolvedUrl: url };
    }

    // 地址渲染会跳过选项 JSON。单独处理正文，避免替换结果改写其它请求选项。
    const bodyTemplate = readOptionMethod(options) === 'POST' ? readOptionBody(options) : null;
    const body = bodyTemplate?.includes('{{')
      ? (
          await renderUrlTemplate(bodyTemplate, {
            runner,
            ...values,
            url,
            infoMap: runtime.state.infoMap,
            splitUrlOptions: false,
            formatResult: (text) => text,
          })
        ).text
      : undefined;
    const sourceHeaders = await resolveSourceHeaders(
      config.headerText,
      config.header,
      runner,
      values,
    );
    const response = await requestRuntimeSourceContent(runtime, requestEntryUrl, {
      headers: sourceHeaders,
      body,
      charset: config.charset ?? undefined,
      runScript: runner,
      scriptValues: values,
      sourceUrl: runtime.source.url,
      concurrentRate: runtime.config.concurrentRate,
      signal,
      urlTemplateEvaluated: true,
    });
    // 对齐 Legado BookList.analyzeBookList：发现规则没有 bookList 时回退搜索规则
    const { rules, scope } = resolveExploreBookRules(config);
    if (rules.bookList && !rules.name) {
      throw new AppError('RULE_UNSUPPORTED', '书源缺少书名规则，请检查发现和搜索配置');
    }
    const books = await parseBookList(
      response.text,
      rules,
      response.url,
      runner,
      scope,
      undefined,
      legadoBookTypeOf(config.bookSourceType),
    );

    await appendSourceDebugLog({
      sourceId,
      level: 'info',
      message: `发现页解析成功：${books.length} 条结果`,
      detail: url,
    }).catch(() => undefined);

    return { books, canPaginate, resolvedUrl: response.url };
  } catch (error) {
    if (signal?.aborted || isScriptAbortError(error)) {
      throw error;
    }

    await appendSourceDebugLog({
      sourceId,
      level: 'error',
      message: `发现页书籍解析失败：${getErrorMessage(error)}`,
      detail: entryUrl,
    }).catch(() => undefined);

    throw new AppError('RULE_UNSUPPORTED', `发现页解析失败：${getErrorMessage(error)}`, error);
  } finally {
    await flushSourceRuntime(runtime).catch(() => undefined);
  }
}

export interface RelatedBookModule {
  key: string;
  title: string;
  url: string;
  resolvedUrl: string;
  books: SourceSearchBook[];
}

/** 独立请求各模块，单个模块失败不影响目录。只在地址、请求头及登录检查中传入原书。 */
export async function loadRelatedBooks(
  sourceId: string,
  book: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<RelatedBookModule[]> {
  if (signal?.aborted) throw new AppError('CANCELLED', '已取消加载');
  const runtime = await loadSourceRuntime(sourceId);
  const log = (message: string, detail?: string) =>
    appendSourceDebugLog({ sourceId, level: detail ? 'error' : 'info', message, detail }).catch(
      () => undefined,
    );
  const definitions = parseSourceModules(
    runtime.config.ruleBookInfo.relatedBooks ?? '',
    'relatedBooks',
    (message) => {
      void log('关联书籍配置无效', message);
    },
  );
  if (!definitions.length) return [];
  const load = async ({ key, title, url }: (typeof definitions)[number], index: number) => {
    const label = `关联书籍 relatedBooks[${index + 1}] ${title}`;
    try {
      // 使用一次详情的会话快照，模块私有的 ruleData 和运行期限速调整不串入其它模块。
      const local = {
        ...runtime,
        config: { ...runtime.config },
        state: cloneSessionState(runtime.state),
      };
      const result = await requestExplorePage(local, url, signal, 1, undefined, book);
      const books = result.books.filter((item) => item.bookUrl !== book.bookUrl);
      await log(`${label} 获取 ${result.books.length} 本，过滤当前书籍后 ${books.length} 本`);
      return books.length ? { key, title, url, resolvedUrl: result.resolvedUrl, books } : null;
    } catch (error) {
      if (signal?.aborted || (error instanceof AppError && error.code === 'CANCELLED')) throw error;
      await log(`${label} 加载失败`, getErrorMessage(error));
      return null;
    }
  };
  const modules: (RelatedBookModule | null)[] = [];
  let next = 0;
  const worker = async () => {
    while (next < definitions.length && !signal?.aborted) {
      const index = next++;
      const definition = definitions[index];
      if (definition) modules[index] = await load(definition, index);
    }
  };
  const concurrency = Math.max(1, getNetworkSettings().searchConcurrency || 1);
  await Promise.all(Array.from({ length: Math.min(concurrency, definitions.length) }, worker));
  if (signal?.aborted) throw new AppError('CANCELLED', '已取消加载');
  return modules.filter((item) => item !== null);
}

/** 读取书源发现页 InfoMap（会话存储，供筛选条初始化与回显） */
export async function loadExploreInfoMap(sourceId: string): Promise<Record<string, string>> {
  const session = await loadSourceSession(sourceId);

  return { ...session.infoMap };
}

/** 写入发现页 InfoMap 的若干键（筛选条选中值 / 默认值），只合并传入的键并落库 */
export async function saveExploreInfoMap(
  sourceId: string,
  values: Record<string, string>,
): Promise<Record<string, string>> {
  if (Object.keys(values).length === 0) {
    return loadExploreInfoMap(sourceId);
  }

  const state = await updateSourceSession(sourceId, (current) => ({
    ...current,
    infoMap: { ...current.infoMap, ...values },
  }));

  return { ...state.infoMap };
}

/** 按当前 InfoMap 重新求值发现条目的 viewName（筛选值变化后刷新动态标题） */
export async function resolveExploreEntryViewTexts(
  sourceId: string,
  entries: readonly ExploreEntry[],
  signal?: AbortSignal,
): Promise<ExploreEntry[]> {
  if (!entries.some((entry) => entry.viewName)) return [...entries];
  const runtime = await loadSourceRuntime(sourceId);
  const runner = createRuleRunner(runtime, { signal });

  try {
    return await resolveExploreEntryViewNames(entries, {
      runner,
      infoMap: runtime.state.infoMap,
      baseUrl: runtime.source.url,
    });
  } finally {
    await flushSourceRuntime(runtime).catch(() => undefined);
  }
}

/** 发现页条目 action 执行时可选的宿主动作透传 */
export interface RunExploreActionOptions {
  signal?: AbortSignal;
  browserTemplate?: string;
  /** 书源脚本触发的宿主动作（如 refreshExplore），未传时忽略 */
  onSourceAction?: (action: LegadoJsAction) => void;
}

/** 执行发现页按钮/筛选条目声明的脚本，例如刷新云端配置；action 里的 {{...}} 模板先按 InfoMap 求值 */
export async function runExploreAction(
  sourceId: string,
  action: string,
  onOpenUrl?: (
    url: string,
    title?: string,
    html?: string,
    options?: LegadoBrowserPageOptions,
  ) => void,
  openBrowser?: LegadoBrowserHandler,
  options?: RunExploreActionOptions,
): Promise<string> {
  const runtime = await loadSourceRuntime(sourceId);
  const messages: string[] = [];
  const { signal, browserTemplate, onSourceAction } = options ?? {};
  const hooks = { signal, onOpenUrl, openBrowser, onSourceAction };
  let dismissed: Promise<void> | undefined;

  // 地址模板在两个发现入口都使用全局网页宿主。只等待关闭，不向脚本返回网页内容。
  if (browserTemplate) {
    hooks.onOpenUrl = (url, title, html, pageOptions) => {
      dismissed = new Promise<void>((resolve) => {
        openSourceBrowserPage(url, title, html, { ...pageOptions, onDismiss: resolve }, signal);
      });
    };
  }

  try {
    const context = { infoMap: runtime.state.infoMap, baseUrl: runtime.source.url };
    // 地址动作已取出模板内的脚本，保留原求值上下文，避免二次解释字符串里的占位符。
    const resolvedAction = browserTemplate
      ? action
      : await resolveExploreAction(action, {
          ...context,
          runner: createRuleRunner(runtime, hooks),
        });

    await runSourceScript(runtime, resolvedAction, {
      ...hooks,
      values: browserTemplate
        ? { ...context, url: browserTemplate, page: 1, ruleContext: true }
        : undefined,
      onToast: (message) => messages.push(message.trim()),
    });
  } finally {
    await flushSourceRuntime(runtime).catch(() => undefined);
  }

  // 先写回脚本状态，关闭网页后由调用方重新读取分类。
  if (dismissed) await dismissed;
  return messages.filter(Boolean).pop() ?? '';
}

/** 发现页按书源持有一份完整条目和筛选快照，不按同名分类共享值。 */
export interface ExploreState {
  entries: ExploreEntry[];
  infoMap: Record<string, string>;
}

/** 仅交互入口补齐默认值，调试、测源继续使用只解析条目的 loadExploreEntries。 */
export async function loadExploreState(
  sourceId: string,
  options: ExploreLoadOptions = {},
): Promise<ExploreState> {
  const entries = await loadExploreEntries(sourceId, options);
  if (!entries.some((entry) => classifyExploreEntry(entry) === 'filter')) {
    return { entries, infoMap: {} };
  }

  const infoMap = await loadExploreInfoMap(sourceId);
  if (!Object.keys(initialExploreFilterValues(entries, infoMap)).length) {
    return { entries, infoMap };
  }

  // 两个发现入口可能同时初始化同一来源，事务内再次核对，不能用旧默认值覆盖用户刚提交的内容。
  const state = await updateSourceSession(sourceId, (current) => ({
    ...current,
    infoMap: { ...current.infoMap, ...initialExploreFilterValues(entries, current.infoMap) },
  }));
  return {
    entries: await resolveExploreEntryViewTexts(sourceId, entries, options.signal),
    infoMap: state.infoMap,
  };
}

export type ExploreHostAction = (sourceId: string, action: LegadoJsAction) => void;

/** 缺省 value 表示按钮，空字符串则是明确的筛选值。 */
export interface ExploreChange {
  entry: ExploreEntry;
  value?: string;
}

/** 书源提示可包含任意文本，调用方按执行状态判断是否失败。 */
export interface ExploreChangeFeedback {
  output: string;
  failed: boolean;
}

interface ExploreChangeOptions {
  signal?: AbortSignal;
  onOpenUrl?: (
    url: string,
    title?: string,
    html?: string,
    options?: LegadoBrowserPageOptions,
  ) => void;
  openBrowser?: LegadoBrowserHandler;
  reloadAfterAction?: boolean;
  onSourceAction?: ExploreHostAction;
}

/** 单条目入口也支持书源把搜索输入与提交按钮分开声明。 */
export function changeExploreEntry(
  sourceId: string,
  entries: readonly ExploreEntry[],
  entry: ExploreEntry,
  value?: string,
  options: ExploreChangeOptions & { submitButton?: ExploreEntry } = {},
) {
  const changes: ExploreChange[] = [{ entry, value }];
  if (options.submitButton) changes.push({ entry: options.submitButton });
  return changeExploreEntries(sourceId, entries, changes, options);
}

/** 一次确认只合并改动的键。脚本依次读取完整条件，最后统一重建分类与动态标题。 */
export async function changeExploreEntries(
  sourceId: string,
  entries: readonly ExploreEntry[],
  changes: readonly ExploreChange[],
  options: ExploreChangeOptions = {},
): Promise<ExploreState & ExploreChangeFeedback> {
  const { signal, onOpenUrl, openBrowser } = options;
  if (signal?.aborted) throw new AppError('CANCELLED', '操作已取消');
  const values: Record<string, string> = Object.create(null);
  const actions: { script: string; browserTemplate?: string }[] = [];
  for (const { entry, value } of changes) {
    if (value !== undefined) values[entry.title] = value;
    if (entry.action)
      actions.push({ script: entry.action, browserTemplate: entry.browserTemplate });
  }
  const saved = Object.keys(values).length ? await saveExploreInfoMap(sourceId, values) : null;
  let output = '';
  let failed = false;
  let refresh = false;
  if (actions.length) {
    try {
      for (const { script, browserTemplate } of actions) {
        if (signal?.aborted) throw new AppError('CANCELLED', '操作已取消');
        const message = await runExploreAction(sourceId, script, onOpenUrl, openBrowser, {
          signal,
          browserTemplate,
          onSourceAction: (action) => {
            if (signal?.aborted) return;
            if (action.type === 'refreshExplore') refresh = true;
            else options.onSourceAction?.(sourceId, action);
          },
        });
        if (browserTemplate) refresh = true;
        if (message) output = message;
      }
      if (refresh || options.reloadAfterAction) {
        return { ...(await loadExploreState(sourceId, { signal })), output, failed: false };
      }
    } catch (error) {
      if (signal?.aborted || (error instanceof AppError && error.code === 'CANCELLED')) throw error;
      // 动作失败不回滚已提交的筛选值，仍回读会话并更新列表，避免控件和实际请求不一致。
      failed = true;
      output = (refresh ? '刷新发现失败：' : '书源动作失败：') + getErrorMessage(error);
    }
  }
  const infoMap = saved && !actions.length ? saved : await loadExploreInfoMap(sourceId);
  return {
    entries: await resolveExploreEntryViewTexts(sourceId, entries, signal),
    infoMap,
    output,
    failed,
  };
}
