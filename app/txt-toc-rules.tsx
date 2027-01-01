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
  shapes,
  scrollContentBackground,
  tint,
  toggleStyle,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import { TXT_TITLE_MAX_LENGTH, type TxtTocRule } from '@/features/local-books/txt/tocRules';
import {
  TxtTocRuleEditor,
  TxtTocRuleImportSheet,
  showRuleLimit,
} from '@/features/profile/components/TxtTocRuleSheets';
import { exportTxtTocRules } from '@/services/ruleExport';
import { TXT_TOC_RULE_LIMIT } from '@/services/txtTocRules';
import { useTxtTocRulesStore } from '@/stores/txtTocRulesStore';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';
import { getErrorMessage } from '@/utils/errors';

const ruleKey = (rule: TxtTocRule) => rule.id;
const RULE_HELP = `导入 TXT 和「重新分章」时，按顺序逐行匹配启用的规则。取首条命中规则的第一个捕获组作为标题，没有捕获内容时取整行。超过 ${TXT_TITLE_MAX_LENGTH} 字或以句号、逗号等收尾的行会跳过。全部关闭时，整篇作为一章导入。`;

export default function TxtTocRulesScreen() {
  return (
    <MainPageTheme>
      <TxtTocRulesContent />
    </MainPageTheme>
  );
}

function TxtTocRulesContent() {
  const theme = useAppTheme();
  const { colors } = theme;
  const rules = useTxtTocRulesStore((state) => state.rules);
  const loaded = useTxtTocRulesStore((state) => state.loaded);
  const load = useTxtTocRulesStore((state) => state.load);
  const moveRule = useTxtTocRulesStore((state) => state.moveRule);
  const setRuleEnabled = useTxtTocRulesStore((state) => state.setRuleEnabled);
  const [editingRule, setEditingRule] = useState<TxtTocRule | null>(null);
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
    if (rules.length >= TXT_TOC_RULE_LIMIT) {
      showRuleLimit();
      return;
    }

    setEditingRule(null);
    setEditorOpen(true);
  };

  const handleExport = async () => {
    if (exportBusy || rules.length === 0) {
      return;
    }

    setExportBusy(true);
    try {
      const result = await exportTxtTocRules(rules);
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
    ({ item, index }: { item: TxtTocRule; index: number }) => {
      const title = item.name || item.rule;
      const size = theme.layout.minTouchTarget;

      return (
        <HStack
          spacing={0}
          modifiers={[listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)]}
        >
          <Button
            onPress={() => {
              setEditingRule(item);
              setEditorOpen(true);
            }}
            modifiers={[buttonStyle('plain'), accessibilityLabel(`编辑规则 ${title}`)]}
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
                  foregroundStyle(item.enabled ? colors.label : colors.secondaryLabel),
                ]}
              >
                {title}
              </Text>
              {item.name ? (
                <Text
                  modifiers={[
                    font({ textStyle: 'caption', design: 'monospaced' }),
                    foregroundStyle(colors.secondaryLabel),
                    lineLimit(1),
                  ]}
                >
                  {item.rule}
                </Text>
              ) : null}
            </VStack>
          </Button>

          {([-1, 1] as const).map((direction) => (
            <Button
              key={direction}
              onPress={() => moveRule(item.id, direction)}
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
          ))}

          <Toggle
            label={`启用规则 ${title}`}
            isOn={item.enabled}
            onIsOnChange={(enabled) => setRuleEnabled(item.id, enabled)}
            modifiers={[toggleStyle('switch'), labelsHidden(), fixedSize()]}
          />
        </HStack>
      );
    },
    [colors, moveRule, rules.length, setRuleEnabled, theme.layout.minTouchTarget, theme.spacing.xs],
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

      <Host
        style={{ flex: 1, backgroundColor: colors.background }}
        alignment="center"
        colorScheme={theme.scheme}
        seedColor={colors.accent}
      >
        {!loaded ? (
          <ProgressView modifiers={[tint(colors.accent)]}>
            <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>正在加载规则</Text>
          </ProgressView>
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
                header={
                  <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>还没有目录规则</Text>
                }
                footer={
                  <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>
                    没有启用的规则时，TXT 会整篇作为一章导入。也可以从右上角的更多菜单导入规则。
                  </Text>
                }
              >
                <Button
                  label="新建规则"
                  systemImage="plus"
                  onPress={openCreate}
                  modifiers={[listRowBackground(colors.fill), tint(colors.accent)]}
                />
              </Section>
            ) : (
              <Section
                header={
                  <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>
                    {`已启用 ${enabledCount} 条，共 ${rules.length} 条`}
                  </Text>
                }
                footer={
                  <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>{RULE_HELP}</Text>
                }
              >
                <List.ForEach data={rules} keyExtractor={ruleKey}>
                  {renderRule}
                </List.ForEach>
              </Section>
            )}
          </List>
        )}

        <BottomSheet isPresented={editorOpen} onIsPresentedChange={setEditorOpen}>
          <TxtTocRuleEditor rule={editingRule} onClose={() => setEditorOpen(false)} />
        </BottomSheet>
        <TxtTocRuleImportSheet open={importOpen} onOpenChange={setImportOpen} />
      </Host>
    </>
  );
}
