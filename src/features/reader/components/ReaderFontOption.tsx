import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type { CatalogFont } from '@/services/readerFontDownloads';
import { layout, radius, spacing, typography } from '@/theme';
import type { ReaderPanelColors } from './ReaderSettingsControls';

// 原字库排印的「明月松间照」，透明字样随阅读主题着色，下载前也能离线对比。
const SAMPLES: Record<CatalogFont['id'], number> = {
  'noto-serif-sc': require('../../../../assets/images/reader-fonts/noto-serif-sc.png'),
  'lxgw-wenkai-lite': require('../../../../assets/images/reader-fonts/lxgw-wenkai-lite.png'),
  'ma-shan-zheng': require('../../../../assets/images/reader-fonts/ma-shan-zheng.png'),
  'zcool-kuaile': require('../../../../assets/images/reader-fonts/zcool-kuaile.png'),
};

interface FontOptionProps {
  colors: ReaderPanelColors;
  name: string;
  catalogId?: CatalogFont['id'];
  imported?: boolean;
  selected?: boolean;
  detail?: string;
  action?: 'download' | 'retry' | 'cancel' | 'verify';
  disabled?: boolean;
  onPress?: () => void;
  onRemove?: () => void;
}

const ACTIONS = {
  download: { label: '下载', symbol: 'icloud.and.arrow.down' },
  retry: { label: '重试', symbol: 'arrow.clockwise' },
  cancel: { label: '取消下载', symbol: 'stop.circle' },
  verify: { label: '正在校验' },
} as const;

/** 免费字体使用双栏字帖。系统字样和导入文件名占整行，删除有独立的触控区。 */
export function ReaderFontOption({
  colors,
  name,
  catalogId,
  imported,
  selected = false,
  detail,
  action,
  disabled = false,
  onPress,
  onRemove,
}: FontOptionProps) {
  const label = action ? ACTIONS[action].label : '使用';
  const value = action === 'verify' || action === 'retry' ? undefined : detail;
  const title = (
    <View style={styles.line}>
      <AppText
        variant={imported ? 'callout' : 'footnote'}
        numberOfLines={2}
        maxFontSizeMultiplier={1.4}
        style={[
          styles.name,
          { color: selected ? colors.accent : colors.text, fontWeight: selected ? '600' : '500' },
        ]}
      >
        {name}
      </AppText>
      {selected ? (
        <SymbolView name="checkmark.circle.fill" size={18} tintColor={colors.accent} />
      ) : null}
    </View>
  );

  return (
    <View
      style={[
        styles.option,
        catalogId && styles.tile,
        { backgroundColor: selected ? colors.highlight : colors.group },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}${name}`}
        accessibilityValue={value ? { text: value } : undefined}
        accessibilityState={{ selected, disabled, busy: action === 'verify' }}
        onPress={onPress}
        disabled={disabled}
        style={({ pressed }) => [
          styles.button,
          catalogId && styles.gridButton,
          pressed && { backgroundColor: colors.control },
        ]}
      >
        {catalogId ? (
          <Image
            source={SAMPLES[catalogId]}
            cachePolicy="memory"
            accessible={false}
            tintColor={colors.text}
            contentFit="contain"
            style={styles.sample}
          />
        ) : null}
        {title}
        {catalogId ? (
          <AppText
            variant="caption1"
            maxFontSizeMultiplier={1.3}
            style={[
              styles.detail,
              { color: action === 'retry' ? colors.accent : colors.secondary },
            ]}
          >
            {action === 'cancel' ? `${detail} · 取消` : detail}
          </AppText>
        ) : !imported ? (
          <AppText
            variant="title3"
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.3}
            style={{ color: colors.text, fontWeight: '400', letterSpacing: 0 }}
          >
            明月松间照，清泉石上流。
          </AppText>
        ) : null}
        {action ? (
          <View style={[styles.gridAction, disabled && action !== 'verify' && styles.disabled]}>
            {action === 'verify' ? (
              <ActivityIndicator size="small" color={colors.secondary} />
            ) : (
              <SymbolView name={ACTIONS[action].symbol} size={20} tintColor={colors.accent} />
            )}
          </View>
        ) : null}
      </Pressable>
      {onRemove ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`删除字体 ${name}`}
          onPress={onRemove}
          style={({ pressed }) => [
            styles.remove,
            catalogId && styles.gridAction,
            pressed && { backgroundColor: colors.control },
          ]}
        >
          <SymbolView name="trash" size={16} tintColor={colors.secondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  tile: {
    flexGrow: 1,
    flexBasis: '46%',
  },
  button: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.xs,
    minHeight: layout.minTouchTarget,
  },
  gridButton: {
    justifyContent: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg,
    gap: spacing.sm,
  },
  sample: {
    width: '100%',
    maxWidth: typography.title1.fontSize * 5,
    aspectRatio: 4,
  },
  line: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  name: { flexShrink: 1 },
  detail: {
    marginTop: 'auto',
    marginRight: layout.minTouchTarget - spacing.md,
    fontVariant: ['tabular-nums'],
  },
  gridAction: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  remove: {
    alignSelf: 'stretch',
    width: layout.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.48 },
});
