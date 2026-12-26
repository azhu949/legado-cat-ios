import {
  BottomSheet,
  Button,
  Host,
  HStack,
  Image,
  List,
  ProgressView,
  Section,
  Text,
  Toggle,
  VStack,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  disabled,
  fixedSize,
  font,
  foregroundStyle,
  frame,
  labelsHidden,
  lineLimit,
  listStyle,
  shapes,
  toggleStyle,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import {
  ReplaceRuleEditor,
  ReplaceRuleImportSheet,
} from '@/features/profile/components/ReplaceRuleSheets';
import { REPLACE_RULE_LIMIT, type ReplaceRule } from '@/services/replaceRules';
import { exportReplaceRules } from '@/services/ruleExport';
import { useReplaceRulesStore } from '@/stores/replaceRulesStore';
import { useAppTheme } from '@/theme';
import { getErrorMessage } from '@/utils/errors';

function compact(value: string, limit: number): string {
  const flat = value.replace(/\s+/g, ' ').trim();

  return flat.length > limit ? `${flat.slice(0, limit)}…` : flat;
}

function ruleKey(rule: ReplaceRule) {
  return rule.id;
}

export default function ReplaceRulesScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const rules = useReplaceRulesStore((state) => state.rules);
  const loaded = useReplaceRulesStore((state) => state.loaded);
  const load = useReplaceRulesStore((state) => state.load);
  const setRuleEnabled = useReplaceRulesStore((state) => state.setRuleEnabled);
  const moveRule = useReplaceRulesStore((state) => state.moveRule);

  const [editingRule, setEditingRule] = useState<ReplaceRule | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const enabledCount = rules.filter((rule) => rule.enabled).length;

  const openCreate = () => {
    if (rules.length >= REPLACE_RULE_LIMIT) {
      Alert.alert(
        '规则已达上限',
        `最多支持 ${REPLACE_RULE_LIMIT} 条替换规则，请先删除不用的规则。`,
      );
      return;
    }

    setEditingRule(null);
    setEditorOpen(true);
  };

  const handleExport = async () => {
    if (exportBusy || !rules.length) {
      return;
    }

    setExportBusy(true);
    try {
      const result = await exportReplaceRules(rules);
      if (result === 'unavailable') {
        Alert.alert('无法导出', '当前设备不支持系统分享');
      }
    } catch (error) {
      Alert.alert('导出失败', getErrorMessage(error));
    } finally {
      setExportBusy(false);
    }
  };

  const renderRule = useCallback(
    ({ item: rule, index }: { item: ReplaceRule; index: number }) => {
      const title = rule.name || rule.pattern;
      const replacement = rule.replacement.length
        ? compact(rule.replacement, 30) || '空白'
        : '删除';
      const summary = `${rule.isRegex ? '正则' : '文本'} · ${compact(rule.pattern, 40)} → ${replacement}`;
      const size = theme.layout.minTouchTarget;

      return (
        <HStack spacing={0}>
          <Button
            onPress={() => {
              setEditingRule(rule);
              setEditorOpen(true);
            }}
            modifiers={[buttonStyle('plain'), accessibilityLabel(`编辑规则 ${title}，${summary}`)]}
          >
            <VStack
              alignment="leading"
              spacing={theme.spacing.xs}
              modifiers={[
                frame({ minWidth: 0, maxWidth: Infinity, minHeight: size, alignment: 'leading' }),
                contentShape(shapes.rectangle()),
              ]}
            >
              <Text
                modifiers={[
                  lineLimit(1),
                  foregroundStyle(rule.enabled ? theme.colors.label : theme.colors.secondaryLabel),
                ]}
              >
                {title}
              </Text>
              <Text
                modifiers={[
                  font({ textStyle: 'footnote' }),
                  foregroundStyle(theme.colors.secondaryLabel),
                  lineLimit(1),
                ]}
              >
                {summary}
              </Text>
            </VStack>
          </Button>
          {rules.length > 1
            ? ([-1, 1] as const).map((direction) => (
                <Button
                  key={direction}
                  onPress={() => moveRule(rule.id, direction)}
                  modifiers={[
                    buttonStyle('plain'),
                    disabled(direction === -1 ? index === 0 : index === rules.length - 1),
                    accessibilityLabel(`${direction === -1 ? '上移' : '下移'}规则 ${title}`),
                  ]}
                >
                  <Image
                    systemName={direction === -1 ? 'chevron.up' : 'chevron.down'}
                    modifiers={[
                      font({ textStyle: 'subheadline', weight: 'medium' }),
                      frame({ width: size, height: size }),
                      contentShape(shapes.rectangle()),
                    ]}
                  />
                </Button>
              ))
            : null}
          <Toggle
            label={`启用规则 ${title}`}
            isOn={rule.enabled}
            onIsOnChange={(enabled) => setRuleEnabled(rule.id, enabled)}
            modifiers={[toggleStyle('switch'), labelsHidden(), fixedSize()]}
          />
        </HStack>
      );
    },
    [moveRule, rules.length, setRuleEnabled, theme],
  );

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: '替换净化',
          headerBackButtonDisplayMode: 'minimal',
          headerTintColor: theme.colors.label,
          headerStyle: { backgroundColor: theme.colors.background },
          headerShadowVisible: false,
        }}
      />
      {!router.canGoBack() ? (
        <Stack.Toolbar placement="left">
          <Stack.Toolbar.Button
            icon="chevron.left"
            onPress={() => router.replace('/(tabs)/profile')}
          >
            返回
          </Stack.Toolbar.Button>
        </Stack.Toolbar>
      ) : null}
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel="导入或导出规则" disabled={!loaded}>
          <Stack.Toolbar.MenuAction icon="link" onPress={() => setImportOpen(true)}>
            从地址导入
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="square.and.arrow.up"
            disabled={exportBusy || !rules.length}
            onPress={handleExport}
          >
            {exportBusy ? '正在导出' : '导出规则'}
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Button icon="plus" disabled={!loaded} onPress={openCreate}>
          新建规则
        </Stack.Toolbar.Button>
      </Stack.Toolbar>

      <Host
        style={{ flex: 1 }}
        alignment="center"
        colorScheme={theme.scheme}
        seedColor={theme.colors.accent}
      >
        {!loaded ? (
          <ProgressView>
            <Text>正在读取规则</Text>
          </ProgressView>
        ) : (
          <List modifiers={[listStyle('insetGrouped')]}>
            {rules.length === 0 ? (
              <Section
                title="还没有替换规则"
                footer={
                  <Text>
                    用规则去掉广告、水印或重复的求票文字。也可以从右上角的更多菜单导入规则。
                  </Text>
                }
              >
                <Button label="新建规则" systemImage="plus" onPress={openCreate} />
              </Section>
            ) : (
              <Section
                title={`已启用 ${enabledCount} 条，共 ${rules.length} 条`}
                footer={<Text>规则按顺序执行，只影响阅读时的显示，不改动缓存正文。</Text>}
              >
                <List.ForEach data={rules} keyExtractor={ruleKey}>
                  {renderRule}
                </List.ForEach>
              </Section>
            )}
          </List>
        )}

        <BottomSheet isPresented={editorOpen} onIsPresentedChange={setEditorOpen}>
          <ReplaceRuleEditor rule={editingRule} onClose={() => setEditorOpen(false)} />
        </BottomSheet>
        <ReplaceRuleImportSheet isPresented={importOpen} onIsPresentedChange={setImportOpen} />
      </Host>
    </>
  );
}
