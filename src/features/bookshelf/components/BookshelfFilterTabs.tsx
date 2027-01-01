import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useAppTheme, type ThemeColors } from '@/theme';

export interface BookshelfFilterTab {
  key: string;
  label: string;
  selected: boolean;
}

interface BookshelfFilterTabsProps {
  tabs: readonly BookshelfFilterTab[];
  classic?: boolean;
  ink: Pick<ThemeColors, 'label' | 'secondaryLabel'>;
  onSelect: (key: string) => void;
}

/**
 * 原木布局用下划线标识当前分组，经典布局用胶囊。
 * 横向滚动区域贴到页面两侧边缘，首尾再按页面边距留白。
 */
export function BookshelfFilterTabs({
  tabs,
  classic = false,
  ink,
  onSelect,
}: BookshelfFilterTabsProps) {
  const theme = useAppTheme();
  const selectedColor = classic ? theme.colors.onAccent : ink.label;
  const unselectedColor = classic ? theme.colors.label : ink.secondaryLabel;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{
        marginHorizontal: -theme.layout.screenPadding,
        borderBottomWidth: classic ? 0 : StyleSheet.hairlineWidth,
        borderBottomColor: theme.colors.separator,
      }}
      contentContainerStyle={[
        styles.content,
        {
          gap: classic ? theme.spacing.sm : theme.spacing.xl,
          paddingHorizontal: theme.layout.screenPadding,
        },
      ]}
    >
      {tabs.map((tab) => (
        <Pressable
          key={tab.key}
          onPress={() => onSelect(tab.key)}
          accessibilityRole="tab"
          accessibilityState={{ selected: tab.selected }}
          style={({ pressed }) => [
            styles.tab,
            classic
              ? {
                  minHeight: 34,
                  paddingHorizontal: theme.spacing.lg,
                  borderRadius: theme.radius.pill,
                  backgroundColor: tab.selected ? theme.colors.accent : theme.colors.fill,
                }
              : {
                  minHeight: theme.layout.minTouchTarget,
                  minWidth: theme.layout.minTouchTarget,
                  paddingVertical: theme.spacing.sm,
                },
            { opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <AppText
            variant={classic ? 'subheadline' : 'callout'}
            numberOfLines={1}
            style={{
              color: tab.selected ? selectedColor : unselectedColor,
              fontWeight: !classic && tab.selected ? '700' : '500',
            }}
          >
            {tab.label}
          </AppText>
          {!classic && tab.selected ? (
            <View style={[styles.indicator, { backgroundColor: theme.colors.accent }]} />
          ) : null}
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    alignItems: 'center',
  },
  tab: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  indicator: {
    position: 'absolute',
    width: 24,
    height: 3,
    borderRadius: 1.5,
    bottom: 0,
  },
});
