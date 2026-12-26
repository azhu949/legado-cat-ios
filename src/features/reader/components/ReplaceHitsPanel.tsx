/**
 * 本章替换命中面板。
 *
 * 只展示本章实际命中的规则与片段，另列出本书已停用的规则以便恢复。
 * 面板不持有规则数据，替换与停用都交给阅读页和规则 store。
 */

import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import {
  SettingsGroup,
  SettingsRow,
  useReaderPanelColors,
} from '@/features/reader/components/ReaderSettingsControls';
import {
  ReaderSettingsSheet,
  useReaderSettingsPages,
} from '@/features/reader/components/ReaderSettingsSheet';
import type { ReplaceRule, ReplaceRuleHit } from '@/services/replaceRules';
import type { ReaderPalette } from '@/theme/readerTheme';

interface ReplaceHitsPanelProps {
  visible: boolean;
  palette: ReaderPalette;
  bottomInset: number;
  hits: readonly ReplaceRuleHit[];
  totalHits: number;
  /** 本书已停用的规则，包含本章未命中的 */
  disabledRules: readonly ReplaceRule[];
  onToggleDisabled: (ruleId: string, disabled: boolean) => void;
  onManage: () => void;
  onClose: () => void;
}

function compact(value: string, limit: number): string {
  const flat = value.replace(/\s+/g, ' ').trim();

  return flat.length > limit ? `${flat.slice(0, limit)}…` : flat;
}

export function ReplaceHitsPanel({
  visible,
  palette,
  bottomInset,
  hits,
  totalHits,
  disabledRules,
  onToggleDisabled,
  onManage,
  onClose,
}: ReplaceHitsPanelProps) {
  const colors = useReaderPanelColors(palette);
  const { navigation } = useReaderSettingsPages(visible, 'main');

  const renderRuleAction = (ruleId: string, name: string, action: 'disable' | 'restore') => {
    const disable = action === 'disable';

    return (
      <Pressable
        onPress={() => onToggleDisabled(ruleId, disable)}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={`本书${disable ? '停用' : '恢复'}规则 ${name}`}
        style={({ pressed }) => [styles.ruleAction, pressed && styles.pressed]}
      >
        <AppText variant="subheadline" style={{ color: colors.accent }}>
          {disable ? '本书停用' : '恢复'}
        </AppText>
      </Pressable>
    );
  };

  return (
    <ReaderSettingsSheet
      visible={visible}
      palette={palette}
      colors={colors}
      bottomInset={bottomInset}
      title="替换净化"
      closeLabel="关闭替换净化面板"
      pageKey="replace-hits"
      layout="main"
      navigation={navigation}
      onClose={onClose}
    >
      {hits.length > 0 ? (
        <SettingsGroup colors={colors} header={`本章按规则替换 ${totalHits} 处`}>
          {hits.map((hit) => (
            <View key={hit.ruleId}>
              <SettingsRow
                colors={colors}
                label={compact(hit.ruleName, 40)}
                accessory={renderRuleAction(hit.ruleId, hit.ruleName, 'disable')}
              />

              <View style={styles.details}>
                <AppText variant="footnote" style={{ color: colors.secondary }}>
                  命中 {hit.count} 处
                </AppText>
                {hit.samples.map((sample, index) => (
                  <AppText
                    key={index}
                    variant="footnote"
                    style={{ color: colors.secondary }}
                    numberOfLines={2}
                  >
                    {compact(sample.before, 40)} →{' '}
                    {sample.after.length > 0 ? compact(sample.after, 30) : '删除'}
                  </AppText>
                ))}
              </View>
            </View>
          ))}
        </SettingsGroup>
      ) : (
        <AppText variant="subheadline" style={[styles.empty, { color: colors.secondary }]}>
          本章没有命中任何规则。
        </AppText>
      )}

      {disabledRules.length > 0 ? (
        <SettingsGroup colors={colors} header={`本书已停用 ${disabledRules.length} 条`}>
          {disabledRules.map((rule) => {
            const name = rule.name || rule.pattern;

            return (
              <SettingsRow
                key={rule.id}
                colors={colors}
                label={compact(name, 40)}
                value={rule.enabled ? undefined : '规则已关闭'}
                accessory={renderRuleAction(rule.id, name, 'restore')}
              />
            );
          })}
        </SettingsGroup>
      ) : null}

      <SettingsGroup
        colors={colors}
        footer="替换只影响阅读显示，不改动缓存正文。可在管理页新建、排序或在线导入规则。"
      >
        <SettingsRow
          colors={colors}
          label="管理替换规则"
          tone="accent"
          chevron
          onPress={onManage}
        />
      </SettingsGroup>
    </ReaderSettingsSheet>
  );
}

const styles = StyleSheet.create({
  empty: {
    paddingVertical: 8,
    textAlign: 'center',
  },
  details: {
    gap: 4,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  ruleAction: {
    minWidth: 44,
    minHeight: 28,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
});
