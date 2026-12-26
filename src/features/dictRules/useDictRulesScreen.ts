import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import {
  DICT_RULE_LIMIT,
  fetchDictRulesFromUrl,
  isValidDictUrlRule,
  parseImportedDictRules,
  type DictRule,
  type DictRuleDraft,
} from '@/services/dictRules';
import { exportDictRules } from '@/services/ruleExport';
import { useDictRulesStore } from '@/stores/dictRulesStore';
import { getErrorMessage } from '@/utils/errors';

export interface ImportNotice {
  title: string;
  message: string;
}

export function useDictRulesScreen() {
  const router = useRouter();
  const loaded = useDictRulesStore((state) => state.loaded);
  const rules = useDictRulesStore((state) => state.rules);
  const load = useDictRulesStore((state) => state.load);
  const addRule = useDictRulesStore((state) => state.addRule);
  const updateRule = useDictRulesStore((state) => state.updateRule);
  const removeRule = useDictRulesStore((state) => state.removeRule);
  const setRuleEnabled = useDictRulesStore((state) => state.setRuleEnabled);
  const moveRule = useDictRulesStore((state) => state.moveRule);
  const importRules = useDictRulesStore((state) => state.importRules);

  const [editingRule, setEditingRule] = useState<DictRule | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const enabledCount = rules.filter((rule) => rule.enabled).length;

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace('/(tabs)/profile');
  };

  const openEditor = (rule: DictRule | null) => {
    if (!rule && rules.length >= DICT_RULE_LIMIT) {
      Alert.alert('规则已达上限', `最多支持 ${DICT_RULE_LIMIT} 个词典，请先删除不用的词典。`);
      return;
    }

    setEditingRule(rule);
    setEditorOpen(true);
  };

  const closeEditor = () => setEditorOpen(false);

  const handleSave = (draft: DictRuleDraft) => {
    const name = draft.name.trim();
    const urlRule = draft.urlRule.trim();

    if (name.length === 0) {
      Alert.alert('无法保存', '请填写词典名称，例如：百科。');
      return;
    }

    if (!urlRule) {
      Alert.alert('无法保存', '请填写查询地址，并用 %s 表示关键词位置。');
      return;
    }

    if (!isValidDictUrlRule(urlRule)) {
      Alert.alert('地址写法有误', '查询地址必须以 http(s):// 开头，并包含 %s 占位符。');
      return;
    }

    const payload: DictRuleDraft = { name, urlRule };

    if (editingRule) {
      updateRule(editingRule.id, payload);
    } else if (addRule(payload) === null) {
      Alert.alert('规则已达上限', `最多支持 ${DICT_RULE_LIMIT} 个词典，请先删除不用的词典。`);
      return;
    }

    closeEditor();
  };

  const handleDelete = () => {
    if (!editingRule) {
      return;
    }

    Alert.alert('删除词典', `确定删除「${editingRule.name || '这个词典'}」？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          removeRule(editingRule.id);
          closeEditor();
        },
      },
    ]);
  };

  const handleImport = async (input: string): Promise<ImportNotice | undefined> => {
    if (importBusy) {
      return;
    }

    const raw = input.trim();

    if (raw.length === 0) {
      Alert.alert('无法导入', '请填写规则地址或粘贴规则 JSON。');
      return;
    }

    setImportBusy(true);

    try {
      const { rules: imported } = /^https?:\/\//i.test(raw)
        ? await fetchDictRulesFromUrl(raw)
        : parseImportedDictRules(raw);
      const added = importRules(imported);

      if (added === 0) {
        return { title: '没有新增词典', message: '这批规则都已存在，或词典总数已达上限。' };
      }

      const skipped = imported.length - added;
      return {
        title: '导入完成',
        message:
          skipped > 0
            ? `新增 ${added} 个，跳过 ${skipped} 个（重复或超出上限）。`
            : `新增 ${added} 个词典。`,
      };
    } catch (error) {
      Alert.alert('导入失败', getErrorMessage(error));
    } finally {
      setImportBusy(false);
    }
  };

  const handleExport = async () => {
    if (exportBusy) {
      return;
    }

    if (rules.length === 0) {
      Alert.alert('没有可导出的规则');
      return;
    }

    setExportBusy(true);

    try {
      const result = await exportDictRules(rules);

      if (result === 'unavailable') {
        Alert.alert('无法导出', '当前设备不支持系统分享');
      }
    } catch (error) {
      Alert.alert('导出失败', getErrorMessage(error));
    } finally {
      setExportBusy(false);
    }
  };

  return {
    rules,
    loaded,
    enabledCount,
    goBack,
    setRuleEnabled,
    moveRule,
    editorOpen,
    editingRule,
    openEditor,
    closeEditor,
    handleSave,
    handleDelete,
    importBusy,
    handleImport,
    exportBusy,
    handleExport,
  };
}
