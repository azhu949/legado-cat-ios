import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef } from 'react';
import { Alert } from 'react-native';

import { importHttpTtsRulesFromUrl, planHttpTtsImport } from '@/services/httpTtsImport';
import { HTTP_TTS_ENGINE_LIMIT } from '@/services/preferences';
import { useAppStore } from '@/stores/appStore';
import { useReaderSettingsStore } from '@/stores/readerSettingsStore';
import { readHttpTtsImportUrl } from '@/utils/legadoDeepLink';

async function importEngines(url: string, signal: AbortSignal) {
  const result = await importHttpTtsRulesFromUrl(url, signal);
  if (signal.aborted) return;

  const existing = useReaderSettingsStore.getState().httpTtsEngines;
  const { additions, conflicts, duplicates } = planHttpTtsImport(result.engines, existing);

  const apply = (overwrite: boolean) => {
    if (signal.aborted) return;
    const store = useReaderSettingsStore.getState();
    if (store.httpTtsEngines !== existing) {
      Alert.alert('引擎列表已变更', '本次未导入，请重新打开规则链接。');
      return;
    }

    const pending = overwrite ? additions : [...additions, ...conflicts.map(({ draft }) => draft)];
    const available = Math.max(0, HTTP_TTS_ENGINE_LIMIT - existing.length);
    const added = pending.slice(0, available);
    if (overwrite) {
      for (const { id, draft } of conflicts) store.updateHttpTtsEngine(id, draft);
    }
    for (const draft of added) store.addHttpTtsEngine(draft);

    const lines = [`新增 ${added.length} 个`, `更新 ${overwrite ? conflicts.length : 0} 个`];
    if (duplicates) lines.push(`重复 ${duplicates} 个`);
    if (result.skipped) lines.push(`规则无效 ${result.skipped} 个`);
    if (pending.length > added.length) lines.push(`超出上限 ${pending.length - added.length} 个`);
    Alert.alert('TTS 规则导入完成', lines.join(' · '));
  };

  if (!conflicts.length) {
    apply(false);
    return;
  }

  const names = conflicts
    .slice(0, 3)
    .map(({ draft }) => draft.name)
    .join('、');
  Alert.alert(
    '发现同名 TTS 引擎',
    `${names}${conflicts.length > 3 ? '等' : ''}共 ${conflicts.length} 个引擎与本地引擎同名，接口地址相同或仅语速占位符不同。另存为新引擎会保留原配置，超过 ${HTTP_TTS_ENGINE_LIMIT} 个的部分将跳过。`,
    [
      { text: '取消导入', style: 'cancel' },
      { text: '另存为新引擎', onPress: () => apply(false) },
      { text: '覆盖同名配置', style: 'destructive', onPress: () => apply(true) },
    ],
  );
}

/** 仅在阅读设置恢复完成且本页聚焦时消费一次导入链接。 */
export function useHttpTtsImport() {
  const { mode, url, url64, ts } = useLocalSearchParams<{
    mode?: string;
    url?: string;
    url64?: string;
    ts?: string;
  }>();
  const ready = useAppStore((state) => state.bootstrapStatus === 'ready');
  const handled = useRef<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!ready || mode !== 'deeplink') return;
      const target = readHttpTtsImportUrl({ url, url64 });
      const key = `${target}#${ts ?? ''}`;
      if (!/^https?:\/\//i.test(target) || handled.current === key) return;

      const controller = new AbortController();
      const { signal } = controller;
      // 推迟到本轮聚焦稳定后再标记已处理，避免首次挂载重建 effect 时丢失链接。
      const timer = setTimeout(() => {
        handled.current = key;
        void importEngines(target, signal).catch((error: unknown) => {
          if (signal.aborted) return;
          Alert.alert(
            'TTS 规则导入失败',
            error instanceof Error ? error.message : '无法读取规则文件',
          );
        });
      }, 0);

      return () => {
        clearTimeout(timer);
        controller.abort();
      };
    }, [mode, ready, ts, url, url64]),
  );
}
