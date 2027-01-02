import { create } from 'zustand';

import {
  DICT_RULE_LIMIT,
  createEmptyDictRule,
  dictUrlRuleError,
  loadDictRules,
  saveDictRules,
  type DictRule,
  type DictRuleDraft,
} from '@/services/dictRules';

export interface DictRulesState {
  rules: DictRule[];
  loaded: boolean;
  loadError: string | null;
  saving: boolean;
  load: () => Promise<void>;
  saveRule: (id: string | null, draft: DictRuleDraft) => Promise<void>;
  removeRule: (id: string) => Promise<void>;
  setRuleEnabled: (id: string, enabled: boolean) => Promise<void>;
  moveRule: (id: string, direction: -1 | 1) => Promise<void>;
  importRules: (additions: readonly DictRuleDraft[]) => Promise<void>;
}

function checkAddress(urlRule: string, rules: readonly DictRule[], id?: string) {
  const error = dictUrlRuleError(urlRule);
  if (error) throw new Error(error);
  if (rules.some((rule) => rule.id !== id && rule.urlRule === urlRule)) {
    throw new Error('这个查询地址已存在，请编辑已有词典或更换地址。');
  }
}

function appendRule(rules: DictRule[], draft: DictRuleDraft) {
  if (rules.length >= DICT_RULE_LIMIT) {
    throw new Error(`最多支持 ${DICT_RULE_LIMIT} 个词典，请先删除不用的词典。`);
  }
  const urlRule = draft.urlRule.trim();
  checkAddress(urlRule, rules);
  rules.push({
    ...createEmptyDictRule(),
    name: draft.name.trim().slice(0, 60),
    urlRule,
    enabled: draft.enabled ?? true,
    order: rules.length,
  });
}

export const useDictRulesStore = create<DictRulesState>((set, get) => {
  let loading: Promise<void> | null = null;
  let queue = Promise.resolve();

  // 整表保存。每次都从上次成功写入的快照开始，失败不影响后续操作。
  function mutate(change: (rules: DictRule[]) => void) {
    const result = queue.then(async () => {
      if (!get().loaded) throw new Error('请先重新读取词典规则。');
      const rules = [...get().rules];
      change(rules);
      set({ saving: true });
      try {
        await saveDictRules(rules);
        set({ rules });
      } catch {
        throw new Error('词典规则未能保存，原有规则未更改，请重试。');
      } finally {
        set({ saving: false });
      }
    });
    queue = result.catch(() => undefined);
    return result;
  }

  function indexOf(rules: DictRule[], id: string) {
    const index = rules.findIndex((rule) => rule.id === id);
    if (index < 0) throw new Error('词典已不存在，请重新打开列表。');
    return index;
  }

  function reorder(rules: DictRule[]) {
    rules.forEach((rule, order) => {
      if (rule.order !== order) rules[order] = { ...rule, order };
    });
  }

  return {
    rules: [],
    loaded: false,
    loadError: null,
    saving: false,

    load: async () => {
      if (get().loaded) return;
      if (loading) return loading;

      set({ loadError: null });
      loading = loadDictRules()
        .then((rules) => set({ rules, loaded: true }))
        .catch(() =>
          set({ loaded: false, loadError: '未能读取本地词典，已暂停修改以保护原有规则。' }),
        )
        .finally(() => {
          loading = null;
        });
      return loading;
    },

    saveRule: (id, draft) =>
      mutate((rules) => {
        const name = draft.name.trim();
        if (!name) throw new Error('请填写词典名称。');
        if (!id) {
          appendRule(rules, draft);
          return;
        }

        const index = indexOf(rules, id);
        const urlRule = draft.urlRule.trim();
        checkAddress(urlRule, rules, id);
        rules[index] = { ...rules[index], name: name.slice(0, 60), urlRule };
      }),

    removeRule: (id) =>
      mutate((rules) => {
        rules.splice(indexOf(rules, id), 1);
        reorder(rules);
      }),

    setRuleEnabled: (id, enabled) =>
      mutate((rules) => {
        const index = indexOf(rules, id);
        const rule = rules[index];
        if (enabled && dictUrlRuleError(rule.urlRule)) {
          throw new Error('请先编辑词典并修正查询地址。');
        }
        rules[index] = { ...rule, enabled };
      }),

    moveRule: (id, direction) =>
      mutate((rules) => {
        const index = indexOf(rules, id);
        const target = index + direction;
        if (target < 0 || target >= rules.length) return;
        const [moved] = rules.splice(index, 1);
        rules.splice(target, 0, moved);
        reorder(rules);
      }),

    importRules: (additions) =>
      mutate((rules) => {
        // 只写入确认过的条目。预览后如有冲突，整批保留在预览页。
        for (const draft of additions) appendRule(rules, draft);
      }),
  };
});
