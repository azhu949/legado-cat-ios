import { BookOpen, BookPlus, Headphones, List } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { useAppTheme } from '@/theme';

interface Props {
  audio?: boolean;
  label: string;
  onRead: () => void;
  disabled?: boolean;
  busy?: boolean;
  secondary?: {
    kind: 'shelf' | 'catalog';
    label: string;
    onPress: () => void;
    disabled?: boolean;
    busy?: boolean;
  };
}

/** 未入架时保留独立加架操作，入架后同一位置打开目录。 */
export function BookDetailActionBar({ audio, label, onRead, disabled, busy, secondary }: Props) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const Icon = secondary?.kind === 'shelf' ? BookPlus : List;
  const ActionIcon = audio ? Headphones : BookOpen;
  const inactive = !!(disabled || busy);
  const secondaryInactive = !!(secondary?.disabled || secondary?.busy);

  return (
    <View
      style={[
        styles.row,
        { borderColor: colors.separator, paddingBottom: Math.max(12, insets.bottom) },
      ]}
    >
      {secondary ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: secondaryInactive, busy: secondary.busy }}
          disabled={secondaryInactive}
          onPress={secondary.onPress}
          style={({ pressed }) => [
            styles.secondary,
            { opacity: secondaryInactive || pressed ? 0.55 : 1 },
          ]}
        >
          {secondary.busy ? (
            <ActivityIndicator color={colors.label} />
          ) : (
            <Icon size={21} color={colors.label} />
          )}
          <AppText
            variant="subheadline"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={styles.label}
          >
            {secondary.label}
          </AppText>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: inactive, busy }}
        disabled={inactive}
        onPress={onRead}
        style={({ pressed }) => [
          styles.primary,
          { backgroundColor: colors.accent, opacity: inactive ? 0.55 : pressed ? 0.8 : 1 },
        ]}
      >
        {busy ? (
          <ActivityIndicator color={colors.onAccent} />
        ) : (
          <ActionIcon size={20} color={colors.onAccent} />
        )}
        <AppText
          variant="button"
          color="onAccent"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={styles.label}
        >
          {label}
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    paddingHorizontal: 24,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  primary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 9,
    borderRadius: 14,
  },
  secondary: {
    maxWidth: '39%',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  label: { flexShrink: 1, fontWeight: '600', letterSpacing: 0.5 },
});
