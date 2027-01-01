import { Button, HStack, Host, ScrollView, Text } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  background,
  buttonStyle,
  contentShape,
  disabled as disabledModifier,
  font,
  foregroundStyle,
  frame,
  opacity,
  padding,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import type { StyleProp, ViewStyle } from 'react-native';

import { useAppTheme } from '@/theme';

export interface PillTab {
  key: string;
  label: string;
  selected: boolean;
}

interface PillTabsProps {
  tabs: readonly PillTab[];
  onSelect: (key: string) => void;
  /** 整组禁用：筛选写入与动作脚本执行期间锁定，避免连续点击重复触发 */
  disabled?: boolean;
  /** 横向滚动区域贴到页面两侧边缘，首尾再按页面边距留白 */
  bleed?: boolean;
  /** 条件找书的紧凑横排，仅给选中项加底色。 */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * 横向胶囊标签（SwiftUI 原生横向 ScrollView + Button）：
 * 选中项填充强调色，其余为浅灰填充。
 * 书城的发现书源/分类与搜索结果筛选共用。
 */
export function PillTabs({
  tabs,
  onSelect,
  disabled = false,
  bleed = false,
  compact = false,
  style,
}: PillTabsProps) {
  const theme = useAppTheme();
  // 紧凑筛选行中，滚动容器与按钮等高，和左侧文字共用行中心线。
  const tabHeight = compact ? 32 : 34;
  const shape = compact ? shapes.roundedRectangle({ cornerRadius: 8 }) : shapes.capsule();

  return (
    <Host
      colorScheme={theme.scheme}
      seedColor={theme.colors.accent}
      style={[
        { height: tabHeight, alignSelf: compact ? 'center' : 'stretch' },
        bleed ? { marginHorizontal: -theme.layout.screenPadding } : null,
        style,
      ]}
    >
      <ScrollView axes="horizontal" showsIndicators={false}>
        <HStack
          spacing={compact ? theme.spacing.xs : theme.spacing.sm}
          alignment="center"
          modifiers={bleed ? [padding({ horizontal: theme.layout.screenPadding })] : undefined}
        >
          {tabs.map((tab) => (
            <Button
              key={tab.key}
              onPress={() => onSelect(tab.key)}
              modifiers={[
                buttonStyle('plain'),
                accessibilityLabel(compact && tab.selected ? tab.label + '，已选中' : tab.label),
                ...(disabled ? [disabledModifier(true)] : []),
              ]}
            >
              <Text
                modifiers={[
                  font({
                    size: compact
                      ? theme.typography.footnote.fontSize
                      : theme.typography.subheadline.fontSize,
                    weight: compact && tab.selected ? 'bold' : 'medium',
                  }),
                  foregroundStyle(tab.selected ? theme.colors.onAccent : theme.colors.label),
                  padding({ horizontal: compact ? 10 : theme.spacing.lg }),
                  frame({ height: tabHeight }),
                  background(
                    tab.selected
                      ? theme.colors.accent
                      : compact
                        ? 'transparent'
                        : theme.colors.fill,
                    shape,
                  ),
                  contentShape(shape),
                  ...(disabled && !(compact && tab.selected) ? [opacity(0.55)] : []),
                ]}
              >
                {tab.label}
              </Text>
            </Button>
          ))}
        </HStack>
      </ScrollView>
    </Host>
  );
}
