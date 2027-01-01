import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { deleteReaderFontFile, pickReaderFontFile } from '@/services/readerFonts';
import { getActiveReaderFont, useReaderSettingsStore } from '@/stores/readerSettingsStore';
import { layout, spacing } from '@/theme';
import {
  READER_FONT_LIMIT,
  READER_SYSTEM_FONT_ID,
  type ReaderFontRecord,
} from '@/theme/readerFonts';
import { ReaderFontDownloads } from './ReaderFontDownloads';
import { ReaderFontOption } from './ReaderFontOption';
import type { ReaderPanelColors } from './ReaderSettingsControls';

export function ReaderFontSettings({
  colors,
  onOpenLicense,
}: {
  colors: ReaderPanelColors;
  onOpenLicense: () => void;
}) {
  const activeFont = useReaderSettingsStore(getActiveReaderFont);
  const setFontFamily = useReaderSettingsStore((state) => state.setFontFamily);
  const customFonts = useReaderSettingsStore((state) => state.customFonts);
  const addCustomFont = useReaderSettingsStore((state) => state.addCustomFont);
  const removeCustomFont = useReaderSettingsStore((state) => state.removeCustomFont);
  const [fontBusy, setFontBusy] = useState(false);
  const fontLimitReached = customFonts.length >= READER_FONT_LIMIT;

  const handlePickFont = async () => {
    if (fontBusy || fontLimitReached) {
      return;
    }

    setFontBusy(true);

    try {
      const result = await pickReaderFontFile();

      if (result.status === 'error') {
        Alert.alert('字体导入失败', result.message);
        return;
      }

      if (result.status === 'cancelled') {
        return;
      }

      addCustomFont(result.font);
    } finally {
      setFontBusy(false);
    }
  };

  const handleRemoveFont = (font: ReaderFontRecord) => {
    const fallback = activeFont?.id === font.id ? '将切换到系统字体。' : '';
    Alert.alert('删除字体', `删除「${font.name}」后需要重新导入字体文件。${fallback}`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          void deleteReaderFontFile(font.uri);
          removeCustomFont(font.id);
        },
      },
    ]);
  };

  return (
    <View style={styles.fontPage}>
      <View style={styles.fontSection}>
        <View style={styles.fontHeading}>
          <AppText
            variant="subheadline"
            accessibilityRole="header"
            maxFontSizeMultiplier={1.4}
            style={[styles.fontHeadingText, { color: colors.text }]}
          >
            我的字体
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={fontLimitReached ? '已达导入上限' : '导入字体'}
            accessibilityHint="选择 TTF 或 OTF 文件，导入后自动使用"
            accessibilityState={{ disabled: fontBusy || fontLimitReached, busy: fontBusy }}
            disabled={fontBusy || fontLimitReached}
            onPress={handlePickFont}
            style={({ pressed }) => [styles.fontAction, pressed && styles.pressed]}
          >
            {fontBusy ? (
              <ActivityIndicator size="small" color={colors.secondary} />
            ) : !fontLimitReached ? (
              <SymbolView name="plus" size={14} weight="semibold" tintColor={colors.accent} />
            ) : null}
            <AppText
              variant="footnote"
              maxFontSizeMultiplier={1.4}
              style={{ color: fontLimitReached ? colors.secondary : colors.accent }}
            >
              {fontBusy ? '正在导入' : fontLimitReached ? '已达导入上限' : '导入字体'}
            </AppText>
          </Pressable>
        </View>
        <ReaderFontOption
          colors={colors}
          name="系统字体"
          selected={!activeFont}
          onPress={() => setFontFamily(READER_SYSTEM_FONT_ID)}
        />
        {customFonts.map((font) => (
          <ReaderFontOption
            key={font.id}
            colors={colors}
            name={font.name}
            imported
            selected={activeFont?.id === font.id}
            onPress={() => setFontFamily(font.id)}
            onRemove={() => handleRemoveFont(font)}
          />
        ))}
        {customFonts.length > 0 ? (
          <AppText variant="caption1" style={{ color: colors.secondary }}>
            已导入 {customFonts.length}/{READER_FONT_LIMIT} 个字体
          </AppText>
        ) : null}
      </View>

      <View style={styles.fontSection}>
        <View style={styles.fontHeading}>
          <AppText
            variant="subheadline"
            accessibilityRole="header"
            maxFontSizeMultiplier={1.4}
            style={[styles.fontHeadingText, { color: colors.text }]}
          >
            免费字体
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="字体许可，SIL OFL 1.1"
            onPress={onOpenLicense}
            style={({ pressed }) => [styles.fontAction, pressed && styles.pressed]}
          >
            <AppText
              variant="footnote"
              maxFontSizeMultiplier={1.4}
              style={{ color: colors.secondary }}
            >
              字体许可
            </AppText>
            <SymbolView
              name="chevron.right"
              size={11}
              weight="semibold"
              tintColor={colors.secondary}
            />
          </Pressable>
        </View>
        <ReaderFontDownloads colors={colors} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fontPage: { gap: spacing.md },
  fontSection: { gap: spacing.sm },
  fontHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
    marginBottom: -spacing.sm,
  },
  fontHeadingText: { flexShrink: 1, fontWeight: '600' },
  fontAction: {
    minHeight: layout.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  pressed: { opacity: 0.6 },
});
