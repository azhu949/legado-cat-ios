import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { ReaderGlass } from '@/features/reader/components/ReaderGlass';
import { useReaderPanelColors } from '@/features/reader/components/ReaderSettingsControls';
import { buildReaderToolbarVeil, type ReaderPalette } from '@/theme/readerTheme';

interface AutoReadBarProps {
  palette: ReaderPalette;
  paused: boolean;
  onOpenSettings: () => void;
}

/** 自动阅读运行态的常驻入口，点击后打开完整设置面板。 */
export function AutoReadBar({ palette, paused, onOpenSettings }: AutoReadBarProps) {
  const colors = useReaderPanelColors(palette);

  return (
    <ReaderGlass
      dark={colors.dark}
      veil={buildReaderToolbarVeil(palette.background, 0.64)}
      borderColor={palette.separator}
      interactive
      style={styles.card}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          paused ? '自动阅读已暂停，打开自动阅读设置' : '自动阅读中，打开自动阅读设置'
        }
        onPress={onOpenSettings}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <SymbolView
          name={paused ? 'pause.circle.fill' : 'timer'}
          size={17}
          weight="medium"
          tintColor={paused ? colors.text : colors.accent}
        />
        <AppText
          variant="footnote"
          numberOfLines={1}
          style={[styles.label, { color: colors.text }]}
        >
          {paused ? '自动阅读已暂停 · 设置' : '自动阅读中 · 设置'}
        </AppText>
        <SymbolView name="chevron.up" size={13} weight="semibold" tintColor={colors.secondary} />
      </Pressable>
    </ReaderGlass>
  );
}

const styles = StyleSheet.create({
  card: {
    minWidth: 188,
    maxWidth: 260,
    borderRadius: 18,
    overflow: 'hidden',
  },
  button: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 14,
  },
  label: {
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.55,
  },
});
