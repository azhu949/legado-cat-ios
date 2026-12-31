import type { PropsWithChildren } from 'react';
import { View } from 'react-native';

import { PaperBackdrop, usePaperLayout } from '@/components/ui/PaperBackdrop';
import { useAppTheme } from '@/theme';

// 两张插画的窗台和投影都在第 412 行内，切换日夜时诗句保持原位。
const WINDOW_BOTTOM = 0.36;

export function ProfileBackdrop({
  children,
  topInset = true,
}: PropsWithChildren<{ topInset?: boolean }>) {
  const { layout, scheme, spacing } = useAppTheme();
  const { top: safeTop, artWidth, sceneHeight } = usePaperLayout();
  // 只有延伸到状态栏下方的页面需要向上补齐插画。
  const top = topInset ? safeTop : 0;

  return (
    <View style={{ minHeight: sceneHeight * WINDOW_BOTTOM - top, paddingTop: spacing.md }}>
      <PaperBackdrop
        top={top}
        right={-layout.screenPadding}
        artWidth={artWidth}
        source={
          scheme === 'dark'
            ? require('../../../../assets/images/profile-landscape-night.webp')
            : require('../../../../assets/images/profile-landscape-day.webp')
        }
      />
      {children}
    </View>
  );
}
