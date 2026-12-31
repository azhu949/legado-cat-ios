import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { ReaderGlass } from '@/features/reader/components/ReaderGlass';
import { useAppTheme, withReaderColorAlpha } from '@/theme';

/** 回退毛玻璃上叠一层卡片底色，让 iOS 26 以下的玻璃贴近页面配色 */
const FALLBACK_VEIL_ALPHA = 0.4;

interface BookshelfGlassProps {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * 批量选择时顶部和底部工具栏共用的玻璃底板，深浅跟随阅读纸面。
 */
export function BookshelfGlass({ style, children }: BookshelfGlassProps) {
  const theme = useAppTheme();

  return (
    <ReaderGlass
      dark={theme.scheme === 'dark'}
      veil={withReaderColorAlpha(theme.colors.surface, FALLBACK_VEIL_ALPHA)}
      borderColor={theme.colors.separator}
      style={style}
    >
      {children}
    </ReaderGlass>
  );
}
