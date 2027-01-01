import { SymbolView } from 'expo-symbols';
import { useMemo, useState, type ReactElement } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { SearchInput } from '@/components/ui/SearchInput';
import { useAppTheme } from '@/theme';

import type { PillTab } from './PillTabs';

interface Props {
  kind: 'source' | 'category';
  items: readonly (PillTab & { detail?: string })[];
  header?: ReactElement;
  onSelect: (key: string) => void;
  onClose: () => void;
}

/** 长列表按需渲染，当前项置顶；只搜索显示名和站点，不展示书源原始地址。 */
export function ExplorePickerSheet({ kind, items, header, onSelect, onClose }: Props) {
  const theme = useAppTheme();
  const [query, setQuery] = useState('');
  const label = kind === 'source' ? '书源' : '分类';
  const matches = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const filtered = keyword
      ? items.filter((item) =>
          [item.label, item.detail].some((text) => text?.toLowerCase().includes(keyword)),
        )
      : items;
    return [
      ...filtered.filter((item) => item.selected),
      ...filtered.filter((item) => !item.selected),
    ];
  }, [items, query]);

  return (
    <View
      style={{
        flex: 1,
        paddingHorizontal: theme.layout.screenPadding,
      }}
    >
      <View style={[styles.row, { marginBottom: theme.spacing.sm }]}>
        <AppText variant="title3" accessibilityRole="header" style={styles.title}>
          {kind === 'source' ? '书源与合集' : '选择分类'} · {matches.length}
        </AppText>
        <Pressable
          accessibilityRole="button"
          onPress={onClose}
          style={{ minHeight: theme.layout.minTouchTarget, justifyContent: 'center' }}
        >
          <AppText color="accent">取消</AppText>
        </Pressable>
      </View>
      <SearchInput
        value={query}
        onChangeText={setQuery}
        placeholder={kind === 'source' ? '搜索书源名称或站点' : '搜索分类'}
      />
      <FlatList
        key={query.trim()}
        data={matches}
        keyExtractor={(item) => item.key}
        style={{ marginTop: theme.spacing.sm }}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListHeaderComponent={query.trim() ? undefined : header}
        contentContainerStyle={{ paddingBottom: theme.spacing.huge }}
        ListEmptyComponent={
          <AppText color="secondaryLabel" style={{ marginTop: theme.spacing.xl }}>
            没有匹配的{label}
          </AppText>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: item.selected }}
            onPress={() => onSelect(item.key)}
            style={({ pressed }) => [
              styles.row,
              {
                minHeight: theme.layout.minTouchTarget,
                paddingVertical: theme.spacing.md,
                borderBottomWidth: theme.layout.hairline,
                borderBottomColor: theme.colors.separator,
                opacity: pressed ? 0.6 : 1,
              },
            ]}
          >
            <View style={styles.title}>
              <AppText color={item.selected ? 'accent' : 'label'}>{item.label}</AppText>
              {item.detail ? (
                <AppText variant="footnote" color="secondaryLabel" numberOfLines={1}>
                  {item.detail}
                </AppText>
              ) : null}
            </View>
            {item.selected ? (
              <SymbolView name="checkmark" tintColor={theme.colors.accent} size={18} />
            ) : null}
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1 },
});
