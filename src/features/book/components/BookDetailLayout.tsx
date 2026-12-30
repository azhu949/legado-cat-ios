import { isRunningInExpoGo } from 'expo';
import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo, type ReactNode } from 'react';
import { ScrollView, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/components/ui/Screen';
import { useReaderSettingsStore } from '@/stores/readerSettingsStore';
import {
  createTheme,
  resolveEffectiveReaderTheme,
  resolveReaderPalette,
  resolveTtsPalette,
  resolveTtsPanelColors,
  useAppTheme,
  type AppTheme,
  type ReaderPalette,
} from '@/theme';
import { AppThemeScope } from '@/theme/ThemeProvider';

import { BookDetailHeader } from './BookDetailHeader';

const isExpoGo = isRunningInExpoGo();

/** 详情页与朗读页共用纸面和对比度算法。目录、编辑弹层及书单沿用应用语义色接口。 */
function createDetailTheme(palette: ReaderPalette): AppTheme {
  const paper = resolveTtsPalette(palette);
  const panel = resolveTtsPanelColors(palette);
  const base = createTheme(panel.dark ? 'dark' : 'light');
  return {
    ...base,
    colors: {
      ...base.colors,
      background: paper.background,
      surface: paper.background,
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

export function BookDetailTheme({ children }: { children: ReactNode }) {
  const app = useAppTheme();
  const system = useColorScheme();
  const focused = useIsFocused();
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
  const effective = resolveEffectiveReaderTheme(selected, app.scheme, follow, system, override);
  const theme = useMemo(
    () =>
      createDetailTheme(resolveReaderPalette(effective, background ? { background } : undefined)),
    [effective, background],
  );

  return (
    <AppThemeScope value={theme}>
      {focused && !isExpoGo ? (
        <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
      ) : null}
      {children}
    </AppThemeScope>
  );
}

interface LayoutProps {
  onBack: () => void;
  right?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}

export function BookDetailLayout({ onBack, right, actions, children }: LayoutProps) {
  const insets = useSafeAreaInsets();
  const theme = useAppTheme();

  return (
    <Screen contentStyle={{ paddingHorizontal: 0 }}>
      <BookDetailHeader onBack={onBack} right={right} />
      <ScrollView
        style={{ flex: 1 }}
        automaticallyAdjustContentInsets={false}
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.xxl,
          paddingBottom: theme.spacing.xxl + (actions ? 0 : insets.bottom),
        }}
      >
        {children}
      </ScrollView>
      {actions}
    </Screen>
  );
}
