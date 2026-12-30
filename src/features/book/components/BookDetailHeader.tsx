import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { SourceNavButton } from '@/features/source/components/SourceNavButton';
import { useAppTheme } from '@/theme';

interface BookDetailHeaderProps {
  onBack: () => void;
  right?: ReactNode;
}

/** 搜索预览与书架详情共用的 iOS 页面标题栏。 */
export function BookDetailHeader({ onBack, right }: BookDetailHeaderProps) {
  const theme = useAppTheme();

  return (
    <View style={[styles.row, { minHeight: theme.layout.minTouchTarget }]}>
      <SourceNavButton symbol="chevron.left" label="返回" onPress={onBack} />
      <AppText
        variant="headline"
        accessibilityRole="header"
        numberOfLines={1}
        adjustsFontSizeToFit
        pointerEvents="none"
        style={styles.title}
      >
        书籍详情
      </AppText>
      <View style={styles.right}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    marginHorizontal: 8,
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    position: 'absolute',
    right: 90,
    left: 90,
    textAlign: 'center',
    letterSpacing: 1,
  },
  right: {
    minWidth: 44,
    alignItems: 'flex-end',
  },
});
