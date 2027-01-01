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

/** 跟随阅读主题的页面与朗读共用纸面和对比度算法，页面组件仍通过应用语义色取色。 */
function createReaderPageTheme(palette: ReaderPalette, accentOnFill: boolean): AppTheme {
  const paper = resolveTtsPalette(palette);
  const panel = resolveTtsPanelColors(palette);
  const accent = accentOnFill ? panel.accent : paper.accent;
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
      accent,
      onAccent: paper.background,
      accentSoft: panel.highlight,
      warning: accent,
      danger: accent,
      success: accent,
      shadow: paper.shadow,
      overlay: paper.scrim,
    },
  };
}

export function useReaderPageTheme(
  forcedScheme?: ColorSchemeName,
  accentOnFill = false,
  followThemeColor = true,
) {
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
    if (!followThemeColor) return app;
    const palette = resolveReaderPalette(effective, background ? { background } : undefined);
    const theme = createReaderPageTheme(palette, accentOnFill);
    // 手动浅色保留浅色纸面，夜间、墨黑及深色自定义纸面回退到纸张。
    return forcedScheme === 'light' && theme.scheme === 'dark'
      ? createReaderPageTheme(resolveReaderPalette('paper'), accentOnFill)
      : theme;
  }, [effective, background, forcedScheme, accentOnFill, followThemeColor, app]);
}

interface PageThemeProps {
  children: ReactNode;
  /** 分组底板、选中标签上使用小号强调色文字时，按这些底色校正对比度。 */
  accentOnFill?: boolean;
}

/** 主页及其子页面共用同一个外观优先级。 */
export function MainPageTheme(props: PageThemeProps) {
  const mode = useThemeStore((state) => state.mode);
  return <ReaderPageTheme {...props} forcedScheme={mode === 'system' ? undefined : mode} />;
}

/** 原生导航栏在页面主题作用域之外渲染，需要显式传入页面颜色。 */
export function mainPageStackOptions({ colors, scheme }: AppTheme) {
  return {
    headerStyle: { backgroundColor: colors.background },
    headerTitleStyle: { color: colors.label },
    headerTintColor: colors.accent,
    headerUserInterfaceStyle: scheme,
    contentStyle: { backgroundColor: colors.background },
  };
}

/** 主页、子页面和书籍详情共用开关，阅读器内部直接使用阅读配色。 */
export function ReaderPageTheme({
  children,
  forcedScheme,
  accentOnFill,
}: PageThemeProps & { forcedScheme?: ColorSchemeName }) {
  const followThemeColor = useThemeStore((state) => state.followThemeColor);
  const theme = useReaderPageTheme(forcedScheme, accentOnFill, followThemeColor);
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
