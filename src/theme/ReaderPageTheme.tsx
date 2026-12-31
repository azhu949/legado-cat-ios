import { isRunningInExpoGo } from 'expo';
import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { useReaderSettingsStore } from '@/stores/readerSettingsStore';
import { useThemeStore } from '@/stores/themeStore';
import {
  createTheme,
  resolveEffectiveReaderTheme,
  resolveReaderPalette,
  resolveTtsPalette,
  resolveTtsPanelColors,
  useAppTheme,
  type AppTheme,
  type ColorSchemeName,
  type ReaderPalette,
} from '@/theme';
import { AppThemeScope } from '@/theme/ThemeProvider';

const isExpoGo = isRunningInExpoGo();

/** 四个主页和书籍详情页与朗读共用纸面和对比度算法，页面组件仍通过应用语义色取色。 */
function createReaderPageTheme(palette: ReaderPalette): AppTheme {
  const paper = resolveTtsPalette(palette);
  const panel = resolveTtsPanelColors(palette);
  const base = createTheme(panel.dark ? 'dark' : 'light');
  return {
    ...base,
    colors: {
      ...base.colors,
      background: paper.background,
      surface: paper.background,
      tabBar: paper.background,
      surfaceElevated: panel.raised,
      fill: panel.group,
      label: panel.text,
      secondaryLabel: panel.secondary,
      tertiaryLabel: panel.secondary,
      separator: paper.separator,
      accent: paper.accent,
      onAccent: paper.background,
      accentSoft: panel.highlight,
      warning: paper.accent,
      danger: paper.accent,
      success: paper.accent,
      shadow: paper.shadow,
      overlay: paper.scrim,
    },
  };
}

export function useReaderPageTheme(forcedScheme?: ColorSchemeName) {
  const app = useAppTheme();
  const system = useColorScheme();
  const selected = useReaderSettingsStore((state) => state.theme);
  const follow = useReaderSettingsStore((state) => state.followSystemAppearance);
  const override = useReaderSettingsStore((state) => state.themeOverride);
  const background = useReaderSettingsStore(
    (state) =>
      (
        state.customThemes.find((item) => item.id === state.activeCustomThemeId) ??
        state.customThemes[0]
      )?.background,
  );
  // 主页手动指定外观时，阅读器的跟随系统开关和临时切换只影响阅读相关页面。
  const effective = forcedScheme
    ? resolveEffectiveReaderTheme(selected, forcedScheme, false, null)
    : resolveEffectiveReaderTheme(selected, app.scheme, follow, system, override);
  return useMemo(() => {
    const palette = resolveReaderPalette(effective, background ? { background } : undefined);
    const theme = createReaderPageTheme(palette);
    // 手动浅色保留浅色纸面，夜间、墨黑及深色自定义纸面回退到纸张。
    return forcedScheme === 'light' && theme.scheme === 'dark'
      ? createReaderPageTheme(resolveReaderPalette('paper'))
      : theme;
  }, [effective, background, forcedScheme]);
}

/** 主页和书架设置共用同一个外观优先级。 */
export function MainPageTheme({ children }: { children: ReactNode }) {
  const mode = useThemeStore((state) => state.mode);
  return (
    <ReaderPageTheme forcedScheme={mode === 'system' ? undefined : mode}>
      {children}
    </ReaderPageTheme>
  );
}

export function ReaderPageTheme({
  children,
  forcedScheme,
}: {
  children: ReactNode;
  forcedScheme?: ColorSchemeName;
}) {
  const theme = useReaderPageTheme(forcedScheme);
  const focused = useIsFocused();

  return (
    <AppThemeScope value={theme}>
      {focused && !isExpoGo ? (
        <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
      ) : null}
      {children}
    </AppThemeScope>
  );
}
