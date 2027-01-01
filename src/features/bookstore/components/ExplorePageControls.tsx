import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Spinner } from '@/components/ui/Spinner';
import { useAppTheme } from '@/theme';

import type { ExploreMoreStatus } from '../useExploreBooks';

interface Props {
  status: ExploreMoreStatus;
  onRetry: () => void;
}

/** 正常翻页由列表触底触发。追加失败时只重试当前页，保留已读位置。 */
export function ExplorePageControls({ status, onRetry }: Props) {
  const theme = useAppTheme();
  if (status === 'idle' || status === 'ready') return null;

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.row, { minHeight: theme.layout.minTouchTarget, gap: theme.spacing.sm }]}
    >
      {status === 'loading' ? <Spinner size="small" /> : null}
      <AppText variant="footnote" color="secondaryLabel">
        {status === 'loading' ? '正在加载更多' : status === 'error' ? '加载失败' : '没有更多书籍'}
      </AppText>
      {status === 'error' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="重试加载更多书籍"
          onPress={onRetry}
          style={({ pressed }) => ({
            minHeight: theme.layout.minTouchTarget,
            minWidth: theme.layout.minTouchTarget,
            justifyContent: 'center',
            opacity: pressed ? 0.5 : 1,
          })}
        >
          <AppText variant="footnote" color="accent">
            重试
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
