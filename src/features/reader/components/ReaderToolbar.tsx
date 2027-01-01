import { Button, Host, Image, Menu } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  contentShape,
  disabled,
  font,
  frame,
  menuIndicator,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import {
  isDarkReaderBackground,
  withReaderColorAlpha,
  type ReaderPalette,
} from '@/theme/readerTheme';
import { getReaderMoreActions, type ReaderTopToolbarAction } from '@/theme/readerToolbar';

type SymbolName = Extract<ComponentProps<typeof SymbolView>['name'], string>;

export const READER_TOP_BAR_HEIGHT = 58;
const CONTROL_SIZE = 44;

export function ReaderToolbarDivider({ color }: { color: string }) {
  return <View style={[styles.divider, { backgroundColor: color }]} />;
}

interface MenuItem {
  label: string;
  symbol: NonNullable<ComponentProps<typeof Image>['systemName']>;
  disabled?: boolean;
  onPress: () => void;
}

interface ReaderTopBarProps {
  title: string;
  chapterTitle?: string;
  palette: ReaderPalette;
  actions: readonly ReaderTopToolbarAction[];
  onBack: () => void;
  onSearch?: () => void;
  onSwitchSource?: () => void;
  menu: Record<Exclude<ReaderTopToolbarAction, 'switchSource'>, MenuItem>;
}

export function ReaderTopBar({
  title,
  chapterTitle,
  palette,
  actions,
  onBack,
  onSearch,
  onSwitchSource,
  menu,
}: ReaderTopBarProps) {
  const insets = useSafeAreaInsets();
  const moreActions = getReaderMoreActions(actions);

  return (
    <View
      collapsable={false}
      style={{
        width: '100%',
        paddingTop: insets.top,
        paddingLeft: insets.left,
        paddingRight: insets.right,
        backgroundColor: palette.background,
      }}
    >
      <View style={styles.topBar}>
        <View style={styles.row}>
          <ReaderIconButton
            symbol="chevron.left"
            weight="semibold"
            color={palette.text}
            label="返回"
            onPress={onBack}
          />
          <View style={styles.title}>
            <AppText
              variant="callout"
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={{ color: palette.text, fontWeight: '600' }}
            >
              {title}
            </AppText>
            {chapterTitle ? (
              <AppText
                variant="caption1"
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                style={{ color: withReaderColorAlpha(palette.text, 0.72) }}
              >
                {chapterTitle}
              </AppText>
            ) : null}
          </View>
          {menu.refresh.disabled ? (
            <ActivityIndicator
              size="small"
              accessibilityLabel="正在刷新本章"
              color={palette.text}
            />
          ) : null}
          {onSearch ? (
            <ReaderIconButton
              symbol="magnifyingglass"
              color={palette.text}
              label="搜索正文"
              onPress={onSearch}
            />
          ) : null}
          {onSwitchSource && actions.includes('switchSource') ? (
            <ReaderIconButton
              symbol="arrow.left.arrow.right"
              color={palette.text}
              label="换源"
              onPress={onSwitchSource}
            />
          ) : null}
          {moreActions.length > 0 ? (
            <Host
              style={styles.iconButton}
              ignoreSafeArea="container"
              alignment="center"
              colorScheme={isDarkReaderBackground(palette.background) ? 'dark' : 'light'}
            >
              <Menu
                label={
                  <Image
                    systemName="ellipsis"
                    color={palette.text}
                    modifiers={[
                      font({ size: 19, weight: 'medium' }),
                      frame({ width: CONTROL_SIZE, height: CONTROL_SIZE }),
                      contentShape(shapes.rectangle()),
                    ]}
                  />
                }
                modifiers={[menuIndicator('hidden'), accessibilityLabel('更多操作')]}
              >
                {moreActions.map((action) => {
                  const item = menu[action];
                  return (
                    <Button
                      key={action}
                      label={item.label}
                      systemImage={item.symbol}
                      modifiers={[disabled(!!item.disabled)]}
                      onPress={item.onPress}
                    />
                  );
                })}
              </Menu>
            </Host>
          ) : null}
        </View>
        <ReaderToolbarDivider color={palette.separator} />
      </View>
    </View>
  );
}

interface ReaderIconButtonProps {
  symbol: SymbolName;
  weight?: ComponentProps<typeof SymbolView>['weight'];
  color: string;
  label: string;
  onPress: () => void;
}

function ReaderIconButton({
  symbol,
  weight = 'medium',
  color,
  label,
  onPress,
}: ReaderIconButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
    >
      <SymbolView name={symbol} size={20} weight={weight} tintColor={color} />
    </Pressable>
  );
}

interface ReaderToolbarButtonProps {
  symbol: SymbolName;
  color: string;
  label: string;
  accessibilityHint?: string;
  onPress: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  selected?: boolean;
  selectedColor?: string;
}

/** 底部工具栏的图标和短标签在选中时一起切换为强调色。 */
export function ReaderToolbarButton({
  symbol,
  color,
  label,
  accessibilityHint,
  onPress,
  onLongPress,
  disabled = false,
  selected = false,
  selectedColor,
}: ReaderToolbarButtonProps) {
  const tintColor = selected && selectedColor ? selectedColor : color;

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [
        styles.toolbarButton,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <SymbolView name={symbol} size={22} weight="medium" tintColor={tintColor} />
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.4}
        style={[styles.toolbarButtonLabel, { color: tintColor }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  topBar: {
    height: READER_TOP_BAR_HEIGHT,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 8,
    paddingRight: 11,
  },
  title: {
    flex: 1,
    minWidth: 0,
    marginHorizontal: 4,
    gap: 2,
  },
  iconButton: {
    width: CONTROL_SIZE,
    height: CONTROL_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    marginHorizontal: 22,
    height: StyleSheet.hairlineWidth,
  },
  toolbarButton: {
    flex: 1,
    minWidth: CONTROL_SIZE,
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  toolbarButtonLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  pressed: {
    opacity: 0.45,
  },
  disabled: {
    opacity: 0.38,
  },
});
