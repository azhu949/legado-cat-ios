import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Spinner } from '@/components/ui/Spinner';
import type { ExploreEntry } from '@/engine/source/legadoExplore';
import { useAppTheme } from '@/theme';

import {
  discoverLabel,
  discoverOptionLabels,
  discoverValue,
  type DiscoverFilters,
  type DiscoverGroup,
} from '../discoverFilters';
import {
  selectedExploreValue,
  type ExploreCategoryItem,
  type ExploreFilterItem,
} from '../exploreFilterBar';
import type { useExplorePins } from '../useExplorePins';
import { TextFilter } from './ExploreControls';
import { PillTabs } from './PillTabs';
import { DiscoverAction } from './DiscoverPanel';

type Commit = (entry: ExploreEntry, value?: string, submitButton?: ExploreEntry) => void;

export interface DiscoverControlsProps {
  filters: DiscoverFilters;
  categories: ExploreCategoryItem[];
  updatingFilters: readonly string[];
  pins: ReturnType<typeof useExplorePins>;
  disabled: boolean;
  onChange: Commit;
  onSelect: (entry: ExploreEntry) => void;
  onCategories: () => void;
}

function SearchField({
  item,
  button,
  disabled,
  onChange,
  onSearch,
}: {
  item?: ExploreFilterItem;
  button?: ExploreEntry;
  disabled: boolean;
  onChange: Commit;
  onSearch?: (query: string) => void;
}) {
  const theme = useAppTheme();
  const [draft, setDraft] = useState(item?.value ?? '');
  const submit = (text: string) => {
    if (disabled || (!text.trim() && !item?.value)) return;
    Keyboard.dismiss();
    if (item) onChange(item.entry, text, text.trim() ? button : undefined);
    else if (text.trim()) onSearch?.(text.trim());
  };

  return (
    <View style={[styles.row, { marginBottom: theme.spacing.sm }]}>
      <View
        style={[
          styles.row,
          styles.flex,
          {
            backgroundColor: theme.colors.fill,
            borderRadius: theme.radius.sm,
            paddingHorizontal: theme.spacing.md,
          },
        ]}
      >
        <SymbolView name="magnifyingglass" size={17} tintColor={theme.colors.secondaryLabel} />
        <TextInput
          accessibilityLabel="搜索书名或作者"
          placeholder="搜索书名或作者"
          placeholderTextColor={theme.colors.tertiaryLabel}
          style={[
            styles.flex,
            {
              height: 40,
              paddingHorizontal: theme.spacing.sm,
              paddingVertical: 0,
              fontSize: theme.typography.callout.fontSize,
              color: theme.colors.label,
            },
          ]}
          value={draft}
          editable={!disabled}
          onChangeText={setDraft}
          onSubmitEditing={({ nativeEvent }) => submit(nativeEvent.text)}
          selectionColor={theme.colors.accent}
          keyboardAppearance={theme.scheme}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
        {draft || item?.value ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="清空搜索"
            hitSlop={8}
            disabled={disabled}
            onPress={() => {
              setDraft('');
              if (item?.value) submit('');
            }}
          >
            <SymbolView
              name="xmark.circle.fill"
              size={17}
              tintColor={theme.colors.secondaryLabel}
            />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function choices(item: ExploreFilterItem, change: Commit) {
  const labels = discoverOptionLabels(item);
  return {
    tabs: item.options.map((option, index) => ({
      key: option.key,
      selected: option.selected,
      label: labels[index],
    })),
    onSelect: (key: string) => {
      const value = selectedExploreValue(item, key);
      if (value !== undefined) change(item.entry, value);
    },
  };
}

function changed(group: DiscoverGroup, categories: ExploreCategoryItem[]) {
  if (group.item) return group.item.value !== group.item.defaultValue;
  return categories.some((item, index) => index > 0 && item.selected);
}

function reset(group: DiscoverGroup, props: DiscoverControlsProps) {
  if (group.item) props.onChange(group.item.entry, group.item.defaultValue);
  else if (props.categories[0]) props.onSelect(props.categories[0].entry);
}

function GroupRow({ group, controls }: { group: DiscoverGroup; controls: DiscoverControlsProps }) {
  const theme = useAppTheme();
  const { disabled, categories, onSelect, onChange, onCategories } = controls;
  const { item, label } = group;
  const updating = item && controls.updatingFilters.includes(item.infoMapKey);
  if (item?.type?.toLowerCase() === 'text') {
    return (
      <TextFilter
        key={item.value}
        item={item}
        disabled={disabled}
        onApply={(value) => onChange(item.entry, value)}
      />
    );
  }

  const options = item
    ? choices(item, onChange)
    : {
        tabs: categories.map(({ key, selected, label: name }) => ({
          key,
          selected,
          label: discoverLabel(name),
        })),
        onSelect: (key: string) => {
          const category = categories.find((candidate) => candidate.key === key);
          if (category && !category.selected) onSelect(category.entry);
        },
      };

  return (
    <View style={[styles.row, { minHeight: 39, gap: theme.spacing.sm }]}>
      <AppText
        variant="footnote"
        color={updating ? 'accent' : 'secondaryLabel'}
        numberOfLines={1}
        style={styles.label}
      >
        {label}
      </AppText>
      <PillTabs compact {...options} disabled={disabled} style={styles.flex} />
      {updating ? <Spinner size="small" /> : null}
      {!item ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="全部分类"
          hitSlop={8}
          disabled={disabled}
          onPress={onCategories}
        >
          <SymbolView name="list.bullet" size={18} tintColor={theme.colors.secondaryLabel} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function DiscoverSortPanel({
  item,
  disabled,
  onChange,
  onReselect,
}: {
  item: ExploreFilterItem;
  disabled: boolean;
  onChange: Commit;
  onReselect: () => void;
}) {
  const { tabs } = choices(item, onChange);
  return tabs.map((tab) => (
    <DiscoverAction
      key={tab.key}
      title={tab.label}
      selected={tab.selected}
      disabled={disabled}
      onPress={() => {
        const value = selectedExploreValue(item, tab.key);
        if (value === undefined) onReselect();
        else onChange(item.entry, value);
      }}
    />
  ));
}

export function DiscoverToolbar({
  controls,
  result,
  onSearch,
  onFilters,
  onSort,
}: {
  controls: DiscoverControlsProps;
  result: string;
  onSearch?: (query: string) => void;
  onFilters: () => void;
  onSort: () => void;
}) {
  const theme = useAppTheme();
  const { filters, pins, categories, disabled, onChange } = controls;
  const { search, searchButton, sort, groups } = filters;
  const pinned = groups.filter((group) => pins.ids.includes(group.id));
  const active = groups.filter((group) => changed(group, categories));
  const hidden = active.filter((group) => !pins.ids.includes(group.id));
  const selectedCategory = categories.find((item) => item.selected);
  const hasFilters = Boolean(groups.length || filters.actions.length);
  const sortLabel = sort ? discoverValue(sort) : '';

  return (
    <>
      {search || searchButton || onSearch || pinned.length ? (
        <View
          style={{
            paddingVertical: theme.spacing.xs,
            borderBottomColor: theme.colors.separator,
            borderBottomWidth: theme.layout.hairline,
          }}
        >
          {search || (onSearch && !searchButton) ? (
            <SearchField
              key={search?.value}
              item={search}
              button={searchButton?.entry}
              disabled={disabled}
              onChange={onChange}
              onSearch={onSearch}
            />
          ) : searchButton ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={discoverLabel(searchButton.label)}
              disabled={disabled}
              onPress={() => onChange(searchButton.entry)}
              style={({ pressed }) => [
                styles.row,
                {
                  minHeight: 40,
                  marginBottom: theme.spacing.sm,
                  paddingHorizontal: theme.spacing.md,
                  gap: theme.spacing.sm,
                  backgroundColor: theme.colors.fill,
                  borderRadius: theme.radius.sm,
                  opacity: disabled || pressed ? 0.55 : 1,
                },
              ]}
            >
              <SymbolView
                name="magnifyingglass"
                size={17}
                tintColor={theme.colors.secondaryLabel}
              />
              <AppText
                variant="subheadline"
                color="secondaryLabel"
                numberOfLines={1}
                style={styles.flex}
              >
                {discoverLabel(searchButton.label)}
              </AppText>
            </Pressable>
          ) : null}
          {pinned.map((group) => (
            <GroupRow key={group.item?.key ?? group.id} group={group} controls={controls} />
          ))}
        </View>
      ) : null}
      <View style={[styles.row, { minHeight: 48, gap: theme.spacing.md }]}>
        <AppText
          variant="subheadline"
          accessibilityLiveRegion="polite"
          accessibilityState={{ busy: controls.updatingFilters.length > 0 }}
          numberOfLines={1}
          style={[styles.flex, { fontWeight: '600' }]}
        >
          {result}
        </AppText>
        {sort ? (
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={onSort}
            accessibilityLabel={'排序，当前为' + sortLabel}
            style={[styles.row, styles.tap, { maxWidth: '42%', gap: theme.spacing.xs }]}
          >
            <AppText variant="footnote" color="accent" numberOfLines={1} style={{ flexShrink: 1 }}>
              {sortLabel.endsWith('排序') ? sortLabel : sortLabel + '排序'}
            </AppText>
            <SymbolView name="chevron.down" size={12} tintColor={theme.colors.accent} />
          </Pressable>
        ) : null}
        {hasFilters ? (
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={onFilters}
            style={[styles.row, styles.tap, { gap: theme.spacing.xs }]}
          >
            <SymbolView
              name="line.3.horizontal.decrease"
              size={16}
              tintColor={theme.colors.accent}
            />
            <AppText variant="subheadline" color="accent">
              {active.length ? '筛选 · ' + active.length : '筛选'}
            </AppText>
          </Pressable>
        ) : null}
      </View>
      <ActiveFilters
        disabled={disabled}
        items={hidden.map((group) => ({
          key: group.item?.key ?? group.id,
          label: group.label,
          value: group.item
            ? discoverValue(group.item)
            : discoverLabel(selectedCategory?.label ?? ''),
          clear: () => reset(group, controls),
        }))}
      />
    </>
  );
}

export function ActiveFilters({
  items,
  disabled,
}: {
  items: { key: string; label: string; value: string; clear: () => void }[];
  disabled: boolean;
}) {
  const theme = useAppTheme();
  if (!items.length) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: theme.spacing.sm }}
    >
      {items.map(({ key, label, value, clear }) => (
        <Pressable
          key={key}
          accessibilityRole="button"
          accessibilityLabel={'清除' + label + '，当前为' + value}
          disabled={disabled}
          onPress={clear}
          style={[
            styles.row,
            {
              paddingHorizontal: theme.spacing.sm,
              gap: theme.spacing.xs,
              minHeight: 32,
              backgroundColor: theme.colors.accentSoft,
              borderRadius: theme.radius.sm,
            },
          ]}
        >
          <AppText variant="footnote" color="accent" numberOfLines={1} style={{ maxWidth: 200 }}>
            {label} · {value}
          </AppText>
          <SymbolView name="xmark" size={12} tintColor={theme.colors.accent} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1, minWidth: 0 },
  tap: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  label: { minWidth: 32, maxWidth: '28%' },
});
