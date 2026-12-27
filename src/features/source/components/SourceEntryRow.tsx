import { Button, HStack, Host, Image, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  disabled as disabledModifier,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  padding,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAppTheme } from '@/theme';

/** SF Symbols 名称（iOS 原生图标） */
export type SourceEntrySymbol = NonNullable<ComponentProps<typeof Image>['systemName']>;

/** 占满父容器宽度时给 frame 的上限，远大于屏宽即可 */
const ROW_MAX_WIDTH = 10000;
/** 左侧图标槽宽度，分隔线从文字起始处开始 */
const ICON_SLOT = 26;

interface SourceEntryRowProps {
  symbol: SourceEntrySymbol;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  /** 右侧状态文案，例如「已收藏」或「处理中」。 */
  trailing?: string;
  /** 只展示信息，不允许触发操作。 */
  disabled?: boolean;
  /** 危险操作使用系统语义红色。 */
  destructive?: boolean;
  showDivider?: boolean;
}

/**
 * 书源页面功能入口行（SwiftUI 原生 Button）：单色图标、标题与说明、右侧箭头。
 */
export function SourceEntryRow({
  symbol,
  title,
  subtitle,
  onPress,
  trailing,
  disabled = false,
  destructive = false,
  showDivider = false,
}: SourceEntryRowProps) {
  const theme = useAppTheme();
  const dividerInset = theme.layout.cardPadding + ICON_SLOT + theme.spacing.md;
  const inactive = disabled || !onPress;
  const rowColor = destructive ? theme.colors.danger : theme.colors.label;

  return (
    <View>
      {/* 安全区由外层滚动容器处理，避免入口滚出屏幕后内容偏移。 */}
      <Host
        matchContents={{ vertical: true }}
        ignoreSafeArea="container"
        colorScheme={theme.scheme}
        seedColor={theme.colors.accent}
        style={styles.host}
      >
        <Button
          onPress={onPress ?? (() => undefined)}
          modifiers={[buttonStyle('plain'), disabledModifier(inactive), accessibilityLabel(title)]}
        >
          <HStack
            spacing={theme.spacing.md}
            alignment="center"
            modifiers={[
              padding({
                horizontal: theme.layout.cardPadding,
                vertical: theme.spacing.md,
              }),
              frame({ maxWidth: ROW_MAX_WIDTH }),
              contentShape(shapes.rectangle()),
            ]}
          >
            <Image
              systemName={symbol}
              color={rowColor}
              modifiers={[
                font({ size: 19, weight: 'regular' }),
                frame({ width: ICON_SLOT, alignment: 'center' }),
              ]}
            />

            <VStack
              alignment="leading"
              spacing={2}
              modifiers={[frame({ maxWidth: ROW_MAX_WIDTH, alignment: 'leading' })]}
            >
              <Text
                modifiers={[
                  font({ size: theme.typography.body.fontSize, weight: 'regular' }),
                  foregroundStyle(rowColor),
                ]}
              >
                {title}
              </Text>

              {subtitle ? (
                <Text
                  modifiers={[
                    font({ size: theme.typography.footnote.fontSize, weight: 'regular' }),
                    foregroundStyle(theme.colors.secondaryLabel),
                    lineLimit(2),
                  ]}
                >
                  {subtitle}
                </Text>
              ) : null}
            </VStack>

            {trailing ? (
              <Text
                modifiers={[
                  font({ size: theme.typography.subheadline.fontSize, weight: 'regular' }),
                  foregroundStyle(theme.colors.secondaryLabel),
                ]}
              >
                {trailing}
              </Text>
            ) : null}

            {!inactive ? (
              <Image
                systemName="chevron.right"
                color={theme.colors.tertiaryLabel}
                modifiers={[font({ size: 13, weight: 'semibold' })]}
              />
            ) : null}
          </HStack>
        </Button>
      </Host>

      {showDivider ? (
        <View
          pointerEvents="none"
          style={[
            styles.divider,
            {
              left: dividerInset,
              height: theme.layout.hairline,
              backgroundColor: theme.colors.separator,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    alignSelf: 'stretch',
  },
  divider: {
    position: 'absolute',
    right: 0,
    bottom: 0,
  },
});
