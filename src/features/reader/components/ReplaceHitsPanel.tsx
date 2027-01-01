/**
 * 本章替换命中面板。
 *
 * 只展示本章实际命中的规则与片段，并保留本书已停用的规则以便恢复。
 * 面板不持有规则数据，替换与停用都交给阅读页和规则 store。
 */

import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import {
  SettingsGroup,
  useReaderPanelColors,
} from '@/features/reader/components/ReaderSettingsControls';
import {
  ReaderSettingsSheet,
  useReaderSettingsPages,
} from '@/features/reader/components/ReaderSettingsSheet';
import type { ReplaceRule, ReplaceRuleHit } from '@/services/replaceRules';
import { layout, spacing, type ReaderPalette } from '@/theme';

type Destination = 'reader' | 'manage';

interface ReplaceHitsPanelProps {
  palette: ReaderPalette;
  hits: readonly ReplaceRuleHit[];
  totalHits: number;
  rules: readonly ReplaceRule[];
  disabledRuleIds?: readonly string[];
  onToggleDisabled: (ruleId: string, disabled: boolean) => void;
  onDismiss: (destination: Destination) => void;
}

function compact(value: string, limit: number): string {
  const flat = value.replace(/\s+/g, ' ').trim();

  return flat.length > limit ? `${flat.slice(0, limit)}…` : flat;
}

/** 每条规则最多采样三次，重复的替换只展示一行，次数仍用完整统计。 */
function distinctSamples(samples: ReplaceRuleHit['samples']) {
  return samples.filter(
    ({ before, after }, index) =>
      samples.findIndex((item) => item.before === before && item.after === after) === index,
  );
}

export function ReplaceHitsPanel({
  palette,
  hits,
  totalHits,
  rules,
  disabledRuleIds,
  onToggleDisabled,
  onDismiss,
}: ReplaceHitsPanelProps) {
  const colors = useReaderPanelColors(palette, 'tts');
  // 等原生抽屉退场后再打开管理页，下滑关闭只返回阅读页。
  const [dismissTo, setDismissTo] = useState<Destination | null>(null);
  const visible = dismissTo === null;
  const { navigation } = useReaderSettingsPages(visible, 'main');
  const dismiss = (destination: Destination) => setDismissTo((target) => target ?? destination);

  // 以管理页的规则顺序合并命中和停用项，切换开关时当前行留在原位。
  const rows = useMemo(() => {
    const disabled = new Set(disabledRuleIds);
    const byId = new Map(hits.map((hit) => [hit.ruleId, hit]));
    return rules
      .filter((rule) => disabled.has(rule.id) || byId.has(rule.id))
      .map((rule) => ({ rule, hit: byId.get(rule.id) }));
  }, [rules, hits, disabledRuleIds]);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <ReaderSettingsSheet
      visible={visible}
      palette={palette}
      colors={colors}
      presentation="native"
      compactHeight={rows.length === 0 ? 250 : rows.length >= 4 ? 400 : 360}
      title="替换净化"
      closeLabel="关闭替换净化面板"
      headerLeading={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="管理替换规则"
          onPress={() => dismiss('manage')}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <AppText variant="callout" maxFontSizeMultiplier={1.4} style={{ color: colors.accent }}>
            管理
          </AppText>
        </Pressable>
      }
      pageKey="replace-hits"
      layout="sections"
      navigation={navigation}
      onClose={() => dismiss('reader')}
      onDismiss={() => onDismiss(dismissTo ?? 'reader')}
    >
      {rows.length ? (
        <View>
          <View style={styles.heading}>
            <AppText
              variant="footnote"
              accessibilityLiveRegion="polite"
              style={{ color: colors.secondary }}
            >
              {totalHits ? `本章已替换 ${totalHits} 处` : '本章暂无替换'}
            </AppText>
            <AppText variant="footnote" style={{ color: colors.secondary }}>
              本书启用
            </AppText>
          </View>
          <SettingsGroup
            colors={colors}
            separatorInset={36}
            footer="开关仅对本书生效，缓存原文会保留。"
          >
            {rows.map(({ rule, hit }) => {
              const name = rule.name || rule.pattern;
              const expanded = expandedId === rule.id;
              const status = hit ? `${hit.count} 处` : rule.enabled ? '已停用' : '全局已关';

              return (
                <View key={rule.id} style={styles.row}>
                  <View style={styles.content}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${name}，${status}`}
                      accessibilityState={{ expanded }}
                      onPress={() => setExpandedId(expanded ? null : rule.id)}
                      style={({ pressed }) => [styles.summary, pressed && styles.pressed]}
                    >
                      <SymbolView
                        name={expanded ? 'chevron.down' : 'chevron.right'}
                        size={15}
                        weight="semibold"
                        tintColor={expanded ? colors.accent : colors.secondary}
                      />
                      <AppText
                        variant="callout"
                        numberOfLines={2}
                        style={[styles.name, { color: colors.text }]}
                      >
                        {compact(name, 40)}
                      </AppText>
                      <AppText
                        variant="footnote"
                        style={[styles.count, { color: colors.secondary }]}
                      >
                        {status}
                      </AppText>
                    </Pressable>
                    {expanded ? (
                      <View style={styles.details}>
                        {hit ? (
                          distinctSamples(hit.samples).map(({ before, after }, index) => (
                            <View
                              key={index}
                              style={styles.sample}
                              accessible
                              accessibilityLabel={
                                after ? `将${before}替换为${after}` : `删除${before}`
                              }
                            >
                              <AppText
                                variant="subheadline"
                                numberOfLines={2}
                                style={[styles.before, { color: colors.secondary }]}
                              >
                                {compact(before, 40)}
                              </AppText>
                              <SymbolView
                                name="arrow.right"
                                size={15}
                                tintColor={colors.secondary}
                              />
                              <AppText
                                variant="subheadline"
                                numberOfLines={2}
                                style={[
                                  styles.after,
                                  { color: after ? colors.accent : colors.secondary },
                                ]}
                              >
                                {after ? compact(after, 30) : '删除'}
                              </AppText>
                            </View>
                          ))
                        ) : (
                          <AppText variant="footnote" style={{ color: colors.secondary }}>
                            {rule.enabled
                              ? '已在本书停用，其他书籍不受影响。'
                              : '恢复只会解除本书的停用状态。全局规则仍需在管理页开启。'}
                          </AppText>
                        )}
                      </View>
                    ) : null}
                  </View>
                  {rule.enabled ? (
                    <Switch
                      style={styles.ruleSwitch}
                      accessibilityLabel={`在本书启用${name}`}
                      value={Boolean(hit)}
                      trackColor={{ false: colors.control, true: colors.accent }}
                      ios_backgroundColor={colors.control}
                      onValueChange={(enabled) => onToggleDisabled(rule.id, !enabled)}
                    />
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`解除本书停用规则 ${name}`}
                      accessibilityHint="全局规则仍保持关闭"
                      onPress={() => onToggleDisabled(rule.id, false)}
                      style={({ pressed }) => [styles.action, pressed && styles.pressed]}
                    >
                      <AppText variant="subheadline" style={{ color: colors.accent }}>
                        恢复
                      </AppText>
                    </Pressable>
                  )}
                </View>
              );
            })}
          </SettingsGroup>
        </View>
      ) : (
        <View style={styles.empty}>
          <SymbolView name="eraser.fill" size={28} tintColor={colors.secondary} />
          <AppText variant="subheadline" style={{ color: colors.text }}>
            {rules.length ? '本章没有命中任何规则' : '还没有替换规则'}
          </AppText>
          <AppText variant="footnote" style={{ color: colors.secondary }}>
            可在管理页新建或导入规则
          </AppText>
        </View>
      )}
    </ReaderSettingsSheet>
  );
}

const styles = StyleSheet.create({
  empty: { paddingVertical: spacing.xxl, alignItems: 'center', gap: spacing.sm },
  action: {
    minWidth: layout.minTouchTarget,
    minHeight: layout.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.5 },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: spacing.md, gap: spacing.md },
  // iOS Switch 默认使用 alignSelf: 'flex-start'，会覆盖整行的居中对齐。
  ruleSwitch: { alignSelf: 'center' },
  content: { flex: 1 },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.md,
  },
  name: { flex: 1 },
  count: { fontVariant: ['tabular-nums'] },
  details: { paddingLeft: 36, paddingBottom: spacing.md, gap: spacing.sm },
  sample: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  before: { flexShrink: 1, textDecorationLine: 'line-through' },
  after: { flexShrink: 1, fontWeight: '500' },
});
