import { create } from 'zustand';

import {
  loadHomeThemeFollow,
  loadThemeMode,
  queueHomeThemeFollowSave,
  queueThemeModeSave,
  THEME_MODE_ORDER,
  type ThemeMode,
} from '@/services/preferences';

export { THEME_MODE_ORDER, type ThemeMode };

export const THEME_MODE_LABELS: Record<ThemeMode, string> = {
  system: '跟随系统',
  light: '浅色',
  dark: '深色',
};

export interface ThemeState {
  mode: ThemeMode;
  /** 主页是否复用阅读主题的纸面配色。默认关闭，保留早期主页的系统色调。 */
  followThemeColor: boolean;
  setMode: (mode: ThemeMode) => void;
  setFollowThemeColor: (enabled: boolean) => void;
  cycleMode: () => void;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  mode: 'system',
  followThemeColor: false,

  setMode: (mode) => {
    set({ mode });
    queueThemeModeSave(mode);
  },

  setFollowThemeColor: (followThemeColor) => {
    set({ followThemeColor });
    queueHomeThemeFollowSave(followThemeColor);
  },

  cycleMode: () => {
    const { mode, setMode } = get();
    const index = THEME_MODE_ORDER.indexOf(mode);
    setMode(THEME_MODE_ORDER[(index + 1) % THEME_MODE_ORDER.length]);
  },
}));

/** 启动和恢复备份时只读回偏好，不回写，也不覆盖读取期间的新选择。 */
export async function hydrateThemeMode() {
  const previous = useThemeStore.getState();
  const [mode, followThemeColor] = await Promise.all([loadThemeMode(), loadHomeThemeFollow()]);
  if (previous !== useThemeStore.getState()) return;
  useThemeStore.setState({
    ...(mode ? { mode } : {}),
    ...(followThemeColor === null ? {} : { followThemeColor }),
  });
}
