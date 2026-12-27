import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { HTTP_TTS_ENGINE_LIMIT } from '@/services/preferences';
import {
  type HttpTtsEngineInput,
  type HttpTtsEngineRecord,
  useReaderSettingsStore,
} from '@/stores/readerSettingsStore';
import { parseHttpTtsHeaders } from '@/utils/httpTtsHeaders';
import { useHttpTtsImport } from './useHttpTtsImport';

export function useTtsEnginesScreen() {
  const router = useRouter();
  useHttpTtsImport();

  const engines = useReaderSettingsStore((state) => state.httpTtsEngines);
  const activeEngineId = useReaderSettingsStore((state) => state.httpTtsEngineId);
  const addHttpTtsEngine = useReaderSettingsStore((state) => state.addHttpTtsEngine);
  const updateHttpTtsEngine = useReaderSettingsStore((state) => state.updateHttpTtsEngine);
  const removeHttpTtsEngine = useReaderSettingsStore((state) => state.removeHttpTtsEngine);
  const setHttpTtsEngineId = useReaderSettingsStore((state) => state.setHttpTtsEngineId);

  const [editingEngine, setEditingEngine] = useState<HttpTtsEngineRecord | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);

  const selectedId = engines.find((engine) => engine.id === activeEngineId)?.id ?? engines[0]?.id;

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace('/(tabs)/profile');
  };

  const canAddEngine = () => {
    if (engines.length < HTTP_TTS_ENGINE_LIMIT) return true;

    Alert.alert(
      '引擎已达上限',
      `最多支持 ${HTTP_TTS_ENGINE_LIMIT} 个 HTTP TTS 引擎，请先删除不用的引擎。`,
    );
    return false;
  };

  const openEditor = (engine: HttpTtsEngineRecord | null) => {
    if (!engine && !canAddEngine()) return;
    setEditingEngine(engine);
    setEditorOpen(true);
  };

  const closeEditor = () => setEditorOpen(false);

  const handleSave = (draft: HttpTtsEngineInput) => {
    const url = draft.url.trim();

    if (!/^https?:\/\//i.test(url)) {
      Alert.alert('无法保存', '请填写 http 或 https 开头的接口地址。');
      return;
    }

    const headers = draft.headers.trim();

    if (headers) {
      try {
        parseHttpTtsHeaders(headers);
      } catch (error) {
        Alert.alert('请求头格式有误', error instanceof Error ? error.message : '请检查请求头。');
        return;
      }
    }

    const payload: HttpTtsEngineInput = {
      ...draft,
      name: draft.name.trim(),
      url,
      headers,
    };

    if (editingEngine) {
      updateHttpTtsEngine(editingEngine.id, payload);
    } else {
      // 编辑期间通过深链导入的引擎也会占用名额。
      if (!canAddEngine()) return;
      addHttpTtsEngine(payload);
    }

    closeEditor();
  };

  const handleDelete = () => {
    if (!editingEngine) return;

    const { id, name, url } = editingEngine;
    Alert.alert('删除引擎', `确定删除「${name || url || '这个引擎'}」？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          removeHttpTtsEngine(id);
          closeEditor();
        },
      },
    ]);
  };

  return {
    engines,
    selectedId,
    setHttpTtsEngineId,
    goBack,
    editorOpen,
    editingEngine,
    openEditor,
    closeEditor,
    handleSave,
    handleDelete,
  };
}
