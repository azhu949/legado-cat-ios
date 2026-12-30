import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useAppTheme } from '@/theme';

interface Props {
  count?: number | null;
  action?: string;
  onOpen?: () => void;
  latest?: string | null;
  updateTime?: string | null;
  onLatest?: () => void;
  first?: string | null;
  onFirst?: () => void;
}

export function BookCatalog({
  count,
  action,
  onOpen,
  latest,
  updateTime,
  onLatest,
  first,
  onFirst,
}: Props) {
  const { colors } = useAppTheme();
  const label = action ?? (count ? `全部 ${count} 章` : count === 0 ? '暂无章节' : '查看全部');
  return (
    <View style={[styles.section, { borderColor: colors.separator }]}>
      <Pressable
        accessibilityRole={onOpen ? 'button' : 'header'}
        accessibilityLabel={`目录，${label}`}
        disabled={!onOpen}
        onPress={onOpen}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <AppText variant="title3" style={styles.heading}>
          目录
        </AppText>
        <AppText variant="footnote" color="secondaryLabel">
          {label}
        </AppText>
        {onOpen ? <ChevronRight size={16} color={colors.secondaryLabel} /> : null}
      </Pressable>
      {latest || updateTime ? (
        <Pressable
          disabled={!latest || !onLatest}
          onPress={onLatest}
          accessibilityRole={latest && onLatest ? 'button' : 'text'}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <AppText variant="footnote" color="accent" style={styles.tag}>
            {latest ? '最新' : '更新'}
          </AppText>
          {latest ? (
            <AppText variant="callout" numberOfLines={1} style={styles.title}>
              {latest}
            </AppText>
          ) : null}
          {updateTime ? (
            <AppText
              variant="footnote"
              color="secondaryLabel"
              numberOfLines={1}
              style={latest ? styles.time : styles.title}
            >
              {updateTime}
            </AppText>
          ) : null}
          {onLatest && !updateTime ? (
            <ChevronRight size={16} color={colors.secondaryLabel} />
          ) : null}
        </Pressable>
      ) : null}
      {first ? (
        <Pressable
          disabled={!onFirst}
          onPress={onFirst}
          accessibilityRole={onFirst ? 'button' : 'text'}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <AppText variant="footnote" color="secondaryLabel" style={styles.tag}>
            首章
          </AppText>
          <AppText variant="callout" numberOfLines={1} style={styles.title}>
            {first}
          </AppText>
          {onFirst ? <ChevronRight size={16} color={colors.secondaryLabel} /> : null}
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 18, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44, paddingVertical: 6 },
  heading: { flex: 1, fontFamily: 'Songti SC', fontWeight: '700', letterSpacing: 1 },
  tag: { marginRight: 7, fontWeight: '500' },
  title: { flex: 1 },
  time: { maxWidth: '34%' },
  pressed: { opacity: 0.55 },
});
