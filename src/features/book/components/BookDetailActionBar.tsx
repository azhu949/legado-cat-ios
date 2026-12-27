import { StyleSheet, View } from 'react-native';

import { SourceActionButton } from '@/features/source/components/SourceActionButton';
import { useAppTheme } from '@/theme';

interface BookDetailActionBarProps {
  primaryLabel: string;
  primarySymbol: string;
  onPrimary: () => void;
  primaryDisabled?: boolean;
  primaryBusy?: boolean;
  secondaryLabel?: string;
  secondarySymbol?: string;
  onSecondary?: () => void;
  secondaryDisabled?: boolean;
}

/** 详情页共用的主操作区，保持搜索预览与书架详情的按钮位置和触控尺寸一致。 */
export function BookDetailActionBar({
  primaryLabel,
  primarySymbol,
  onPrimary,
  primaryDisabled = false,
  primaryBusy = false,
  secondaryLabel,
  secondarySymbol = 'list.bullet',
  onSecondary,
  secondaryDisabled = false,
}: BookDetailActionBarProps) {
  const theme = useAppTheme();
  const hasSecondary = Boolean(secondaryLabel && onSecondary);

  return (
    <View style={[styles.row, { marginTop: theme.spacing.xl, gap: theme.spacing.md }]}>
      <SourceActionButton
        label={primaryLabel}
        symbol={primarySymbol}
        disabled={primaryDisabled}
        busy={primaryBusy}
        flex={hasSecondary}
        fullWidth={!hasSecondary}
        onPress={onPrimary}
      />

      {hasSecondary ? (
        <SourceActionButton
          label={secondaryLabel ?? ''}
          symbol={secondarySymbol}
          variant="secondary"
          flex
          disabled={secondaryDisabled}
          onPress={() => onSecondary?.()}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
});
