import { useFocusEffect } from 'expo-router';
import { ArrowLeftRight } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { loadBookSource } from '@/services/bookSources';
import { resolveChannel } from '@/services/sourceSwitch';
import { useAppTheme } from '@/theme';

interface Props {
  sourceId: string | null;
  bookUrl: string | null;
  originalUrl?: string;
  onSwitch?: () => void;
}

function SourceField({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.field} accessible accessibilityLabel={label + '，' + value}>
      <AppText variant="footnote" color="secondaryLabel">
        {label}
      </AppText>
      <AppText variant="callout" style={styles.name} numberOfLines={2}>
        {value}
      </AppText>
    </View>
  );
}

export function BookSourceRow({ sourceId, bookUrl, originalUrl, onSwitch }: Props) {
  const { colors } = useAppTheme();
  const [source, setSource] = useState<{ id: string; name: string } | null>(null);
  const channel = useMemo(
    () => resolveChannel(bookUrl) ?? resolveChannel(originalUrl ?? null),
    [bookUrl, originalUrl],
  );

  useFocusEffect(
    useCallback(() => {
      if (!sourceId) return;
      let active = true;
      void loadBookSource(sourceId).then(
        ({ source }) => {
          if (active) setSource({ id: sourceId, name: source.name.trim() || '未命名书源' });
        },
        () => {
          if (active) setSource({ id: sourceId, name: '书源不可用' });
        },
      );
      return () => {
        active = false;
      };
    }, [sourceId]),
  );

  const name = !sourceId ? '未关联书源' : source?.id === sourceId ? source.name : '读取中…';
  return (
    <View style={[styles.row, { borderColor: colors.separator }]}>
      {channel ? <SourceField label="来源" value={channel} /> : null}
      <SourceField label="书源" value={name} />
      {onSwitch ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="换源"
          onPress={onSwitch}
          style={({ pressed }) => [styles.button, { opacity: pressed ? 0.55 : 1 }]}
        >
          <ArrowLeftRight size={18} color={colors.accent} />
          <AppText variant="callout" color="accent" style={styles.name}>
            换源
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  field: { flex: 1, gap: 5 },
  name: { fontWeight: '500' },
  button: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44 },
});
