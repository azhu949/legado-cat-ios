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
  listRowBackground,
  listRowSeparatorTint,
  listStyle,
  scrollContentBackground,
  shapes,
  tint,
  toggleStyle,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useFocusEffect } from 'expo-router';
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
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';
import { getErrorMessage } from '@/utils/errors';

function compact(value: string, limit: number): string {
  const flat = value.replace(/\s+/g, ' ').trim();

  return flat.length > limit ? `${flat.slice(0, limit)}…` : flat;
}

function ruleKey(rule: ReplaceRule) {
  return rule.id;
}

export default function ReplaceRulesScreen() {
  return (
    <MainPageTheme>
      <ReplaceRulesContent />
    </MainPageTheme>
  );
}

function ReplaceRulesContent() {
  const theme = useAppTheme();
  const { colors, layout, spacing } = theme;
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
  const caption = (text: string) => (
    <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>{text}</Text>
  );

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
      const size = layout.minTouchTarget;

      return (
        <HStack
          spacing={0}
          modifiers={[listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)]}
        >
          <Button
            onPress={() => {
              setEditingRule(rule);
              setEditorOpen(true);
            }}
            modifiers={[buttonStyle('plain'), accessibilityLabel(`编辑规则 ${title}，${summary}`)]}
          >
            <VStack
              alignment="leading"
              spacing={spacing.xs}
              modifiers={[
                frame({ minWidth: 0, maxWidth: Infinity, minHeight: size, alignment: 'leading' }),
                contentShape(shapes.rectangle()),
              ]}
            >
              <Text
                modifiers={[
                  lineLimit(1),
                  foregroundStyle(rule.enabled ? colors.label : colors.secondaryLabel),
                ]}
              >
                {title}
              </Text>
              <Text
                modifiers={[
                  font({ textStyle: 'footnote' }),
                  foregroundStyle(colors.secondaryLabel),
                  lineLimit(1),
                ]}
              >
                {summary}
              </Text>
            </VStack>
          </Button>
          {rules.length > 1
            ? ([-1, 1] as const).map((direction) => {
                const atBoundary = direction === -1 ? index === 0 : index === rules.length - 1;
                return (
                  <Button
                    key={direction}
                    onPress={() => moveRule(rule.id, direction)}
                    modifiers={[
                      buttonStyle('plain'),
                      disabled(atBoundary),
                      accessibilityLabel(`${direction === -1 ? '上移' : '下移'}规则 ${title}`),
                    ]}
                  >
                    <Image
                      systemName={direction === -1 ? 'chevron.up' : 'chevron.down'}
                      color={atBoundary ? colors.tertiaryLabel : colors.accent}
                      modifiers={[
                        font({ textStyle: 'subheadline', weight: 'medium' }),
                        frame({ width: size, height: size }),
                        contentShape(shapes.rectangle()),
                      ]}
                    />
                  </Button>
                );
              })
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
    [colors, layout, moveRule, rules.length, setRuleEnabled, spacing],
  );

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
        <Stack.Toolbar.Button
          icon="plus"
          tintColor={colors.accent}
          disabled={!loaded}
          onPress={openCreate}
        >
          新建规则
        </Stack.Toolbar.Button>
      </Stack.Toolbar>

      <Host
        style={{ flex: 1, backgroundColor: colors.background }}
        alignment="center"
        colorScheme={theme.scheme}
        seedColor={colors.accent}
      >
        {!loaded ? (
          <ProgressView modifiers={[tint(colors.accent)]}>{caption('正在读取规则')}</ProgressView>
        ) : (
          <List
            modifiers={[
              listStyle('insetGrouped'),
              scrollContentBackground('hidden'),
              tint(colors.accent),
            ]}
          >
            {rules.length === 0 ? (
              <Section
                header={caption('还没有替换规则')}
                footer={caption(
                  '用规则去掉广告、水印或重复的求票文字。也可以从右上角的更多菜单导入规则。',
                )}
              >
                <Button
                  label="新建规则"
                  systemImage="plus"
                  onPress={openCreate}
                  modifiers={[listRowBackground(colors.fill)]}
                />
              </Section>
            ) : (
              <Section
                header={caption(`已启用 ${enabledCount} 条，共 ${rules.length} 条`)}
                footer={caption('规则按顺序执行，只影响阅读时的显示，不改动缓存正文。')}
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
