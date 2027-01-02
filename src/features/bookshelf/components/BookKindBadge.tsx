import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { BOOK_KIND_LABELS } from '@/features/book/bookKind';
import { useAppTheme, withReaderColorAlpha } from '@/theme';

interface BookKindBadgeProps {
  kind: keyof typeof BOOK_KIND_LABELS;
  coverWidth: number;
}

/** 书架和书城共用的封面角标，读屏由整行提供类型。 */
export function BookKindBadge({ kind, coverWidth }: BookKindBadgeProps) {
  const { colors, bookMaterials } = useAppTheme();
  if (kind !== 'audio' && kind !== 'text') return null;
  const audio = kind === 'audio';

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      style={[
        styles.badge,
        coverWidth < 76 && styles.compact,
        { backgroundColor: audio ? colors.accent : withReaderColorAlpha(colors.shadow, 0.72) },
      ]}
    >
      <AppText
        variant="caption2"
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
        style={{ color: audio ? colors.onAccent : bookMaterials.title, fontWeight: '600' }}
      >
        {BOOK_KIND_LABELS[kind]}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  compact: { bottom: 4, left: 4, paddingHorizontal: 4, paddingVertical: 1 },
});
