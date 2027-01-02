import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert } from 'react-native';

import {
  DICT_RULE_LIMIT,
  buildDictQueryUrl,
  dictUrlRuleError,
  type DictRule,
  type DictRuleDraft,
} from '@/services/dictRules';
import { exportDictRules } from '@/services/ruleExport';
import { useDictRulesStore } from '@/stores/dictRulesStore';
import { getErrorMessage } from '@/utils/errors';

export interface DictTrialDraft extends DictRuleDraft {
  keyword: string;
}

export function useDictRulesScreen() {
  const router = useRouter();
  const { rules, loaded, loadError, saving, load, saveRule, removeRule, setRuleEnabled, moveRule } =
    useDictRulesStore();

  const [editingRule, setEditingRule] = useState<DictRule | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [trialDraft, setTrialDraft] = useState<DictTrialDraft | null>(null);
  const pendingTrial = useRef<{ url: string; title: string; keyword: string } | null>(null);
  const resumeEditor = useRef(false);
  const submitting = useRef(false);
  const [exportBusy, setExportBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void load();
      if (resumeEditor.current) {
        resumeEditor.current = false;
        setEditorOpen(true);
      }
    }, [load]),
  );

  const enabledCount = rules.filter((rule) => rule.enabled).length;

  const openEditor = (rule: DictRule | null) => {
    if (!rule && rules.length >= DICT_RULE_LIMIT) {
      Alert.alert('规则已达上限', `最多支持 ${DICT_RULE_LIMIT} 个词典，请先删除不用的词典。`);
      return;
    }

    setTrialDraft(null);
    setEditingRule(rule);
    setEditorOpen(true);
  };

  const closeEditor = () => setEditorOpen(false);

  function runTrial(draft: DictTrialDraft) {
    if (pendingTrial.current || submitting.current) return;
    const error = dictUrlRuleError(draft.urlRule);
    const keyword = draft.keyword.trim();
    if (error || !keyword) {
      Alert.alert('无法试运行', error ?? '请填写测试关键词。');
      return;
    }

    setTrialDraft(draft);
    pendingTrial.current = {
      url: buildDictQueryUrl(draft.urlRule, keyword),
      title: draft.name.trim() || '词典试运行',
      keyword,
    };
    closeEditor();
  }

  // 等原生面板收起后再打开查询页，返回时恢复草稿和原来的编辑对象。
  function onEditorDismiss() {
    const params = pendingTrial.current;
    if (!params) return;
    pendingTrial.current = null;
    resumeEditor.current = true;
    router.push({ pathname: '/dict-query', params });
  }

  async function submitEditor(action: () => Promise<void>) {
    if (submitting.current || pendingTrial.current) return;
    submitting.current = true;
    try {
      await action();
      closeEditor();
    } catch (error) {
      Alert.alert('未能保存修改', getErrorMessage(error));
    } finally {
      submitting.current = false;
    }
  }

  const handleSave = (draft: DictRuleDraft) =>
    submitEditor(() => saveRule(editingRule?.id ?? null, draft));

  const handleDelete = () => {
    if (!editingRule) return;

    Alert.alert('删除词典', `确定删除「${editingRule.name || '这个词典'}」？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => void submitEditor(() => removeRule(editingRule.id)),
      },
    ]);
  };

  function saveListChange(change: Promise<void>) {
    void change.catch((error) => Alert.alert('未能保存修改', getErrorMessage(error)));
  }

  const handleExport = async () => {
    if (exportBusy) return;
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
    loadError,
    load,
    saving,
    enabledCount,
    setRuleEnabled: (id: string, enabled: boolean) => saveListChange(setRuleEnabled(id, enabled)),
    moveRule: (id: string, direction: -1 | 1) => saveListChange(moveRule(id, direction)),
    editorOpen,
    editingRule,
    openEditor,
    closeEditor,
    trialDraft,
    runTrial,
    onEditorDismiss,
    handleSave,
    handleDelete,
    exportBusy,
    handleExport,
  };
}
