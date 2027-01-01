import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type { ExploreEntry } from '@/engine/source/legadoExplore';
import type { ExploreChange } from '@/services/sourceExplore';
import { useAppTheme } from '@/theme';

import { discoverLabel, discoverOptionLabels, type DiscoverGroup } from '../discoverFilters';
import {
  selectedExploreValue,
  type ExploreButtonItem,
  type ExploreCategoryItem,
  type ExploreFilterItem,
} from '../exploreFilterBar';
import type { useExplorePins } from '../useExplorePins';
import { DiscoverAction, PanelBody } from './DiscoverPanel';
import { ExplorePickerSheet } from './ExplorePickerSheet';

export interface FilterSection {
  sourceId: string;
  title?: string;
  groups: DiscoverGroup[];
  actions: ExploreButtonItem[];
}

interface Props {
  sections: FilterSection[];
  categories?: ExploreCategoryItem[];
  pins?: ReturnType<typeof useExplorePins>;
  onClose: () => void;
  onApply: (edits: Map<string, ExploreChange[]>, category?: ExploreEntry) => void;
}

function draftKey(sourceId: string, item: ExploreFilterItem) {
  return JSON.stringify([sourceId, item.infoMapKey]);
}

/** 草稿只在当前抽屉有效。顶部显示是独立的按源偏好，不改动书源会话。 */
export function DiscoverFilterPanel({ sections, categories = [], pins, onClose, onApply }: Props) {
  const theme = useAppTheme();
  const [values, setValues] = useState(() => new Map<string, string>());
  const [categoryKey, setCategoryKey] = useState(categories.find((item) => item.selected)?.key);
  const [choosing, setChoosing] = useState(false);

  const reset = () => {
    Keyboard.dismiss();
    const defaults = new Map<string, string>();
    for (const { sourceId, groups } of sections) {
      for (const { item } of groups) {
        if (item) defaults.set(draftKey(sourceId, item), item.defaultValue);
      }
    }
    setValues(defaults);
    setCategoryKey(categories[0]?.key);
  };

  const apply = (actionSource?: string, action?: ExploreEntry) => {
    const edits = new Map<string, ExploreChange[]>();
    for (const { sourceId, groups } of sections) {
      // 顶部常用组的展示优先级不能改变书源声明的脚本执行顺序。
      const changes = new Map<string, ExploreChange>();
      const fields = groups
        .flatMap(({ item }) => (item ? [item] : []))
        .sort((left, right) => left.index - right.index);
      for (const item of fields) {
        const value = values.get(draftKey(sourceId, item));
        if (value !== undefined && value !== item.value) {
          changes.set(item.infoMapKey, { entry: item.entry, value });
        }
      }
      const ordered = [...changes.values()];
      if (action && actionSource === sourceId) ordered.push({ entry: action });
      if (ordered.length) edits.set(sourceId, ordered);
    }
    const category = categories.find((item) => item.key === categoryKey && !item.selected);
    onApply(edits, category?.entry);
  };

  // 在同一个原生抽屉中进入长分类列表，返回时保留其它组的草稿。
  if (choosing) {
    const back = () => {
      Keyboard.dismiss();
      setChoosing(false);
    };
    return (
      <ExplorePickerSheet
        kind="category"
        items={categories.map(({ key, label }) => ({
          key,
          label: discoverLabel(label),
          selected: key === categoryKey,
        }))}
        onClose={back}
        onSelect={(key) => {
          setCategoryKey(key);
          back();
        }}
      />
    );
  }

  const hasGroups = sections.some((section) => section.groups.length > 0);
  const footer = hasGroups ? (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={reset}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: theme.colors.fill, borderRadius: theme.radius.sm },
          pressed && styles.pressed,
        ]}
      >
        <AppText variant="subheadline" style={styles.bold}>
          重置
        </AppText>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => apply()}
        style={({ pressed }) => [
          styles.button,
          styles.flex,
          { backgroundColor: theme.colors.accent, borderRadius: theme.radius.sm },
          pressed && styles.pressed,
        ]}
      >
        <AppText variant="subheadline" color="onAccent" style={styles.bold}>
          查看结果
        </AppText>
      </Pressable>
    </>
  ) : null;

  return (
    <PanelBody title="筛选" onClose={onClose} footer={footer}>
      {sections.map(({ sourceId, title, groups, actions }) => (
        <View key={sourceId}>
          {title ? (
            <AppText variant="headline" accessibilityRole="header" style={styles.section}>
              {title}
            </AppText>
          ) : null}
          {groups.map(({ id, label, item }) => {
            const key = item ? draftKey(sourceId, item) : id;
            const pinned = pins?.ids.includes(id);
            return (
              <View key={item?.key ?? id} style={{ marginBottom: theme.spacing.sm }}>
                <View style={styles.row}>
                  <AppText variant="subheadline" style={[styles.flex, styles.bold]}>
                    {label}
                  </AppText>
                  {pins && id !== 'sort' ? (
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityLabel={'顶部显示' + label}
                      accessibilityState={{ checked: pinned, disabled: pins.busy }}
                      disabled={pins.busy}
                      onPress={() => void pins.toggle(id)}
                      style={[styles.row, { gap: theme.spacing.xs }]}
                    >
                      <SymbolView
                        name={pinned ? 'checkmark.square.fill' : 'square'}
                        size={16}
                        tintColor={pinned ? theme.colors.accent : theme.colors.secondaryLabel}
                      />
                      <AppText variant="caption1" color={pinned ? 'accent' : 'secondaryLabel'}>
                        顶部显示
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>
                {item ? (
                  <FilterField
                    item={item}
                    label={label}
                    value={values.get(key) ?? item.value}
                    onChange={(value) => setValues((prev) => new Map(prev).set(key, value))}
                  />
                ) : (
                  <>
                    <View style={styles.wrap}>
                      {categories.slice(0, 12).map((category) => (
                        <FilterOption
                          key={category.key}
                          label={discoverLabel(category.label)}
                          selected={categoryKey === category.key}
                          onPress={() => setCategoryKey(category.key)}
                        />
                      ))}
                    </View>
                    <DiscoverAction
                      title="全部分类"
                      detail={discoverLabel(
                        categories.find((c) => c.key === categoryKey)?.label ?? '',
                      )}
                      onPress={() => {
                        Keyboard.dismiss();
                        setChoosing(true);
                      }}
                    />
                  </>
                )}
              </View>
            );
          })}
          {actions.map(({ key, label, entry }) => (
            <DiscoverAction
              key={key}
              title={discoverLabel(label)}
              onPress={() => apply(sourceId, entry)}
            />
          ))}
        </View>
      ))}
      {pins?.error ? (
        <AppText variant="footnote" color="danger">
          顶部设置失败 · {pins.error}
        </AppText>
      ) : null}
      {pins && (pins.custom || pins.error) ? (
        <Pressable
          accessibilityRole="button"
          disabled={pins.busy}
          onPress={() => void pins.restore()}
          style={styles.row}
        >
          <AppText variant="footnote" color="accent">
            恢复默认顶部布局
          </AppText>
        </Pressable>
      ) : null}
    </PanelBody>
  );
}

function FilterField({
  item,
  label,
  value,
  onChange,
}: {
  item: ExploreFilterItem;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const theme = useAppTheme();
  if (item.type?.toLowerCase() === 'text') {
    return (
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        returnKeyType="done"
        clearButtonMode="while-editing"
        keyboardAppearance={theme.scheme}
        autoCorrect={false}
        autoCapitalize="none"
        style={{
          minHeight: theme.layout.minTouchTarget,
          paddingHorizontal: theme.spacing.md,
          borderRadius: theme.radius.sm,
          backgroundColor: theme.colors.fill,
          color: theme.colors.label,
          fontSize: theme.typography.callout.fontSize,
        }}
      />
    );
  }
  const labels = discoverOptionLabels(item);
  return (
    <View style={styles.wrap}>
      {item.options.map((option, index) => (
        <FilterOption
          key={option.key}
          label={labels[index]}
          selected={option.value === value}
          onPress={() => {
            const next = selectedExploreValue(item, option.key, value);
            if (next !== undefined) onChange(next);
          }}
        />
      ))}
      {!labels.length ? (
        <AppText variant="footnote" color="secondaryLabel">
          暂无选项
        </AppText>
      ) : null}
    </View>
  );
}

function FilterOption({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      hitSlop={3}
      style={({ pressed }) => [
        styles.option,
        {
          backgroundColor: selected ? theme.colors.accent : theme.colors.fill,
          borderRadius: theme.radius.sm,
        },
        pressed && styles.pressed,
      ]}
    >
      <AppText
        variant="footnote"
        color={selected ? 'onAccent' : 'label'}
        style={selected && styles.bold}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 },
  flex: { flex: 1, minWidth: 0 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bold: { fontWeight: '600' },
  section: { marginTop: 16 },
  pressed: { opacity: 0.6 },
  button: { alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingHorizontal: 18 },
  option: { justifyContent: 'center', minHeight: 34, maxWidth: '100%', paddingHorizontal: 15 },
});
