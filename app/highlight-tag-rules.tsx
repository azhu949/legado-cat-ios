import {
  BottomSheet,
  Button,
  ContentUnavailableView,
  Host,
  List,
  ProgressView,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  foregroundStyle,
  listRowBackground,
  listStyle,
  scrollContentBackground,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet } from 'react-native';

import { Screen } from '@/components/ui/Screen';
import {
  HighlightTagRuleEditor,
  HighlightTagRuleImportSheet,
  HighlightTagRuleSection,
  showRuleLimitAlert,
} from '@/features/profile/components/HighlightTagRuleForms';
import { HighlightTagRuleRow } from '@/features/profile/components/HighlightTagRuleRow';
import { HIGHLIGHT_TAG_RULE_LIMIT, type HighlightTagRule } from '@/services/highlightTagRules';
import { exportHighlightTagRules } from '@/services/ruleExport';
import { useHighlightTagRulesStore } from '@/stores/highlightTagRulesStore';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';
import { getErrorMessage } from '@/utils/errors';
import { IOS_MAJOR_VERSION } from '@/utils/iosVersion';

const EMPTY_TITLE = '还没有高亮标签规则';
const RULE_HELP =
  '给书源正文中的 i、em 或 span.em 等标签着色，不会改动正文。旧缓存如果没有标签信息，需要重新缓存章节。';
const hasNativeEmptyState = IOS_MAJOR_VERSION >= 17;

function ruleKey(rule: HighlightTagRule) {
  return rule.id;
}

export default function HighlightTagRulesScreen() {
  return (
    <MainPageTheme>
      <HighlightTagRulesContent />
    </MainPageTheme>
  );
}

function HighlightTagRulesContent() {
  const theme = useAppTheme();
  const { colors } = theme;
  const rules = useHighlightTagRulesStore((state) => state.rules);
  const loaded = useHighlightTagRulesStore((state) => state.loaded);
  const load = useHighlightTagRulesStore((state) => state.load);
  const [editingRule, setEditingRule] = useState<HighlightTagRule | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const enabledCount = rules.filter((rule) => rule.enabled).length;

  const openEditor = (rule: HighlightTagRule | null) => {
    if (!rule && rules.length >= HIGHLIGHT_TAG_RULE_LIMIT) {
      showRuleLimitAlert();
      return;
    }

    setEditingRule(rule);
    setEditorOpen(true);
  };

  const openCreate = () => openEditor(null);

  const handleExport = async () => {
    if (exportBusy || !rules.length) {
      return;
    }

    setExportBusy(true);
    try {
      if ((await exportHighlightTagRules(rules)) === 'unavailable') {
        Alert.alert('无法导出', '当前设备不支持系统分享');
      }
    } catch (error) {
      Alert.alert('导出失败', getErrorMessage(error));
    } finally {
      setExportBusy(false);
    }
  };

  return (
    <>
      <Stack.Screen options={mainPageStackOptions(theme)} />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu
          icon="ellipsis"
          tintColor={colors.accent}
          accessibilityLabel="导入或导出规则"
          disabled={!loaded}
        >
          <Stack.Toolbar.MenuAction
            icon="square.and.arrow.down"
            onPress={() => setImportOpen(true)}
          >
            导入规则
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="square.and.arrow.up"
            disabled={exportBusy || rules.length === 0}
            onPress={handleExport}
          >
            {exportBusy ? '正在导出' : '导出规则'}
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Button
          icon="plus"
          tintColor={colors.accent}
          disabled={!loaded}
          onPress={openCreate}
        >
          新建规则
        </Stack.Toolbar.Button>
      </Stack.Toolbar>

      <Screen topInset={false} contentStyle={styles.content}>
        <Host
          style={styles.host}
          alignment="center"
          colorScheme={theme.scheme}
          seedColor={colors.accent}
        >
          {!loaded ? (
            <ProgressView modifiers={[tint(colors.accent), accessibilityLabel('正在读取规则')]} />
          ) : rules.length === 0 && hasNativeEmptyState ? (
            <ContentUnavailableView
              systemImage="highlighter"
              title={EMPTY_TITLE}
              description={RULE_HELP}
              modifiers={[foregroundStyle(colors.label), tint(colors.accent)]}
              actions={
                <Button
                  label="新建规则"
                  onPress={openCreate}
                  modifiers={[buttonStyle('borderedProminent'), foregroundStyle(colors.onAccent)]}
                />
              }
            />
          ) : (
            <List modifiers={[listStyle('insetGrouped'), scrollContentBackground('hidden')]}>
              <HighlightTagRuleSection
                title={
                  rules.length === 0
                    ? EMPTY_TITLE
                    : `已启用 ${enabledCount} 条，共 ${rules.length} 条`
                }
                footer={RULE_HELP}
              >
                {rules.length === 0 ? (
                  <Button
                    label="新建规则"
                    systemImage="plus"
                    onPress={openCreate}
                    modifiers={[listRowBackground(colors.fill), tint(colors.accent)]}
                  />
                ) : (
                  <List.ForEach data={rules} keyExtractor={ruleKey} recycling={false}>
                    {({ item, index }) => (
                      <HighlightTagRuleRow
                        rule={item}
                        first={index === 0}
                        last={index === rules.length - 1}
                        onEdit={() => openEditor(item)}
                      />
                    )}
                  </List.ForEach>
                )}
              </HighlightTagRuleSection>
            </List>
          )}

          <BottomSheet isPresented={editorOpen} onIsPresentedChange={setEditorOpen}>
            <HighlightTagRuleEditor rule={editingRule} onClose={() => setEditorOpen(false)} />
          </BottomSheet>
          <HighlightTagRuleImportSheet
            isPresented={importOpen}
            onIsPresentedChange={setImportOpen}
          />
        </Host>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 0 },
  host: { flex: 1 },
});
