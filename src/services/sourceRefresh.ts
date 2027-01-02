import {
  buildSearchRequest,
  hasRuleBookUrl,
  parseSearchResults,
  readLegadoSearchConfig,
} from '@/engine/source/legadoSearch';
import type { RuleScriptRunner } from '@/engine/rule/script';
import { aggregateSearchUrls, readAggregateBookData } from '@/engine/source/aggregateBook';
import { bookKindForType, type LegadoBookKind } from '@/engine/source/legadoConfig';
import { requestRuntimeSourceContent, type SourceRuntime } from '@/services/sourceScript';
import { AppError } from '@/utils/errors';

/**
 * java.reGetBook() 的落地能力：按书名与作者在该书源精确搜索，返回匹配到的书籍地址。
 *
 * Legado 的 reGetBook 会在 preUpdateJs 中重新搜索书籍并刷新 bookUrl，
 * 这里只负责搜索并返回地址，详情与目录由调用方重新抓取。
 */
export async function searchBookUrlForRefresh(
  runtime: SourceRuntime,
  runner: RuleScriptRunner,
  name: string,
  author: string,
  kind: LegadoBookKind,
  signal?: AbortSignal,
): Promise<string | null> {
  const nameText = name.trim();

  if (!nameText) {
    return null;
  }

  try {
    const searchConfig = readLegadoSearchConfig(runtime.source.rawConfig);
    const request = await buildSearchRequest(runtime.source.url, searchConfig, nameText, runner);
    // 自动换址只能使用当前版本的渠道，不能让默认搜索模式把听书换成同名小说。
    const urls = aggregateSearchUrls(request, runtime.state.variables);
    const tab = kind === 'audio' ? '听书' : '小说';
    const url =
      urls.length === 1
        ? request.url
        : urls.find((item) => readAggregateBookData(item)?.tab === tab);
    if (!url) return null;
    const { url: _url, ...options } = request;
    const response = await requestRuntimeSourceContent(runtime, url, {
      ...options,
      charset: request.charset ?? undefined,
      runScript: runner,
      scriptValues: { key: nameText, page: 1, baseUrl: runtime.source.url },
      sourceUrl: runtime.source.url,
      concurrentRate: runtime.config.concurrentRate,
      signal,
      urlTemplateEvaluated: true,
    });
    const books = await parseSearchResults(
      response.text,
      searchConfig,
      response.url,
      runner,
      undefined,
      url,
    );
    const authorText = author.trim();
    const matches = books.filter(
      (book) =>
        hasRuleBookUrl(book) && book.name === nameText && bookKindForType(book.type, 0) === kind,
    );
    const exact = matches.find((book) => !authorText || book.author === authorText) ?? matches[0];

    return exact?.bookUrl ?? null;
  } catch (error) {
    if (error instanceof AppError && error.code === 'CANCELLED') {
      throw error;
    }

    if (signal?.aborted) {
      throw new AppError('CANCELLED', '已停止测试');
    }

    return null;
  }
}
