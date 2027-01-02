import { createRepositories, getDatabase } from '@/database';
import { createId } from '@/utils/id';

/**
 * 词典规则。
 *
 * 规则只描述「如何用关键词打开一个查询页」：`urlRule` 里的 `%s`
 * 会被替换成编码后的关键词，阅读页长按选词后在内置 WebView 打开。
 * 与其它规则一致存 app_settings 的 JSON，不新增表。
 */

const RULES_KEY = 'dict.rules';
export const DICT_RULE_LIMIT = 50;
const MAX_NAME_LENGTH = 60;
const MAX_URL_LENGTH = 2000;
const MAX_IMPORT_CHARS = 2_000_000;

export interface DictRule {
  id: string;
  name: string;
  /** 查询地址，%s 会被替换为编码后的关键词 */
  urlRule: string;
  enabled: boolean;
  order: number;
}

export interface DictRuleDraft {
  name: string;
  urlRule: string;
  /** 不填表示启用 */
  enabled?: boolean;
}

export function createEmptyDictRule(): DictRule {
  return {
    id: createId('dict'),
    name: '',
    urlRule: '',
    enabled: true,
    order: 0,
  };
}

function isHttpAddress(value: string): boolean {
  if (!/^https?:\/\/[^/?#]/i.test(value) || /[\s\\]/.test(value)) return false;
  try {
    return !!new URL(value).hostname;
  } catch {
    return false;
  }
}

export function dictUrlRuleError(urlRule: string): string | undefined {
  const value = urlRule.trim();
  if (!value) return '请填写查询地址。';
  if (value.length > MAX_URL_LENGTH) return `查询地址不能超过 ${MAX_URL_LENGTH} 个字符。`;
  if (!isHttpAddress(value)) return '请填写有效的 HTTP 或 HTTPS 地址，地址中不能有空格。';
  if (!value.includes('%s')) return '请用 %s 表示关键词位置。';
}

export function isValidDictUrlRule(urlRule: string): boolean {
  return !dictUrlRuleError(urlRule);
}

/** 用关键词生成查询地址；关键词会做 URL 编码 */
export function buildDictQueryUrl(urlRule: string, keyword: string): string {
  const target = urlRule.trim();
  const term = keyword.trim();

  if (!term || !isValidDictUrlRule(target)) return '';

  return target.split('%s').join(encodeURIComponent(term));
}

export function normalizeDictRules(value: unknown, keepInvalid = false): DictRule[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .flatMap((item, index): DictRule[] => {
      if (!item || typeof item !== 'object') {
        return [];
      }

      const record = item as Record<string, unknown>;
      if (typeof record.urlRule !== 'string') return [];
      const urlRule = record.urlRule.trim();
      const valid = isValidDictUrlRule(urlRule);
      if (!valid && !keepInvalid) return [];

      return [
        {
          id: typeof record.id === 'string' && record.id.length > 0 ? record.id : createId('dict'),
          name: typeof record.name === 'string' ? record.name.slice(0, MAX_NAME_LENGTH) : '',
          urlRule,
          enabled: valid && record.enabled !== false,
          order:
            typeof record.order === 'number' && Number.isFinite(record.order)
              ? record.order
              : index,
        },
      ];
    })
    .sort((left, right) => left.order - right.order)
    .slice(0, DICT_RULE_LIMIT)
    .map((rule, index) => ({ ...rule, order: index }));
}

export async function loadDictRules(): Promise<DictRule[]> {
  const db = await getDatabase();
  const raw = await createRepositories(db).settings.get(RULES_KEY);
  if (raw === null) return [];

  const parsed: unknown = JSON.parse(raw);
  // 旧版本允许保存无效地址，保留原文供修正。遇到无法还原的记录时禁止整表覆盖。
  const rules = normalizeDictRules(parsed, true);
  if (!Array.isArray(parsed) || rules.length !== parsed.length) {
    throw new Error('本地词典规则格式有误');
  }
  return rules;
}

export async function saveDictRules(
  rules: readonly DictRule[],
  options?: { throwOnError?: boolean },
): Promise<void> {
  try {
    const db = await getDatabase();
    const repositories = createRepositories(db);

    await repositories.settings.set(
      RULES_KEY,
      JSON.stringify(
        rules.map((rule) => ({
          id: rule.id,
          name: rule.name,
          urlRule: rule.urlRule,
          enabled: rule.enabled,
          order: rule.order,
        })),
      ),
    );
  } catch (error) {
    if (options?.throwOnError !== false) {
      throw error;
    }
  }
}

export interface ParsedDictRules {
  rules: DictRuleDraft[];
  invalid: number;
}

/** 兼容本应用与 Legado 的词典数组。无效项也计入预览，整批无效时仍可返回修改。 */
export function parseImportedDictRules(raw: string): ParsedDictRules {
  if (raw.length > MAX_IMPORT_CHARS) {
    throw new Error('规则内容过大，请分批导入');
  }
  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('内容不是有效的 JSON，请检查规则地址或粘贴的规则内容');
  }

  let list: unknown = parsed;

  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const record = parsed as Record<string, unknown>;
    list = record.rules ?? record.dictRules ?? null;
  }

  if (!Array.isArray(list)) {
    throw new Error('未找到规则数组');
  }

  const rules = list.flatMap((item): DictRuleDraft[] => {
    if (!item || typeof item !== 'object') {
      return [];
    }

    const record = item as Record<string, unknown>;
    const urlRule =
      typeof record.urlRule === 'string'
        ? record.urlRule
        : typeof record.url === 'string'
          ? record.url
          : '';
    const value = urlRule.trim();

    if (!isValidDictUrlRule(value)) {
      return [];
    }

    return [
      {
        name: typeof record.name === 'string' ? record.name.trim().slice(0, MAX_NAME_LENGTH) : '',
        urlRule: value,
        enabled: record.enabled !== false && record.enable !== false,
      },
    ];
  });

  return { rules, invalid: list.length - rules.length };
}

/** 文件内与本地已有的地址统一去重，每条记录只计入一个类别。 */
export function planDictImport(parsed: ParsedDictRules, current: readonly DictRule[]) {
  const seen = new Set(current.map((rule) => rule.urlRule));
  const additions: DictRuleDraft[] = [];
  let duplicates = 0;
  let overLimit = 0;
  for (const rule of parsed.rules) {
    if (seen.has(rule.urlRule)) {
      duplicates++;
      continue;
    }
    seen.add(rule.urlRule);
    if (current.length + additions.length >= DICT_RULE_LIMIT) overLimit++;
    else additions.push(rule);
  }

  return { additions, duplicates, overLimit, invalid: parsed.invalid };
}

export type DictImportPlan = ReturnType<typeof planDictImport>;

/** 从地址拉取规则文本；15 秒内没有响应就中断 */
export async function fetchDictRulesFromUrl(url: string): Promise<ParsedDictRules> {
  const target = url.trim();

  if (!isHttpAddress(target)) {
    throw new Error('请填写有效的 HTTP 或 HTTPS 地址');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(target, { signal: controller.signal });

    if (!response.ok) {
      throw new Error(`请求失败（HTTP ${response.status}）`);
    }

    return parseImportedDictRules(await response.text());
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('请求超时，请检查网络或地址');
    }

    throw error;
  } finally {
    clearTimeout(timer);
  }
}
