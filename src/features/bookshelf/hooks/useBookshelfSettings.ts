import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import {
  loadBookshelfUpdateSettings,
  saveBookshelfUpdateSettings,
  type BookshelfUpdateSettings,
} from '@/services/bookshelfUpdate';
import {
  loadStartupSettings,
  saveStartupSettings,
  type StartupSettings,
} from '@/services/startupSettings';
import { useAppStore } from '@/stores/appStore';
import { useBookshelfStore } from '@/stores/bookshelfStore';
import { getErrorMessage } from '@/utils/errors';

type Settings = BookshelfUpdateSettings & StartupSettings;

// 快速返回再进入时，先等上一个页面的最后一次修改落盘。
let pendingSave = Promise.resolve();

export function useBookshelfSettings() {
  const ready = useAppStore((state) => state.bootstrapStatus === 'ready');
  const [settings, setSettings] = useState<Settings | null>(null);
  const [savingSort, setSavingSort] = useState(false);
  // 原生按钮可能在禁用状态渲染前收到点按，回调也要同步拦住旧的默认值。
  const savingSortRef = useRef(false);
  const saved = useRef<Settings | null>(null);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    void pendingSave
      .then(() => Promise.all([loadBookshelfUpdateSettings(), loadStartupSettings()]))
      .then(([update, startup]) => {
        if (!active) return;
        saved.current = { ...update, ...startup };
        setSettings(saved.current);
      });
    return () => {
      active = false;
    };
  }, [ready]);

  function change<K extends keyof Settings>(key: K, value: Settings[K]) {
    if (key === 'defaultBookshelfSortKey') {
      savingSortRef.current = true;
      setSavingSort(true);
    }
    setSettings((current) => current && { ...current, [key]: value });

    // 连续点按步进器时立即反馈。逐项合并到已保存的值，失败的改动不会被下一次写入带回。
    const write = pendingSave.then(async () => {
      const previous = saved.current;
      if (!previous || previous[key] === value) return;
      const next = { ...previous, [key]: value };
      try {
        if (key === 'defaultHomePage' || key === 'defaultBookshelfSortKey') {
          const startup = await saveStartupSettings(next);
          saved.current = { ...previous, ...startup };
          const shelf = useBookshelfStore.getState();
          if (key === 'defaultBookshelfSortKey' && !shelf.sortCustomized) {
            shelf.followDefaultSort(startup.defaultBookshelfSortKey);
          }
        } else {
          const update = await saveBookshelfUpdateSettings(next);
          saved.current = { ...previous, ...update };
        }
      } catch (error) {
        Alert.alert('保存失败', getErrorMessage(error));
      }
    });
    pendingSave = write;
    void write.then(() => {
      if (pendingSave !== write) return;
      setSettings(saved.current);
      savingSortRef.current = false;
      setSavingSort(false);
    });
  }

  function applyDefaultSort() {
    if (savingSortRef.current || !saved.current) return;
    useBookshelfStore.getState().followDefaultSort(saved.current.defaultBookshelfSortKey);
  }

  return { settings, change, savingSort, applyDefaultSort };
}
