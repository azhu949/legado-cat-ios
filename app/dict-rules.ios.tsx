import {
  BottomSheet,
  Button,
  Host,
  HStack,
  Image,
  List,
  Menu,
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
  font,
  foregroundStyle,
  frame,
  labelsHidden,
  lineLimit,
  listStyle,
  menuOrder,
  shapes,
  toggleStyle,
  truncationMode,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';

import { DictRuleEditor, DictRuleImportSheet } from '@/features/dictRules/DictRuleSheets';
import { useDictRulesScreen } from '@/features/dictRules/useDictRulesScreen';
import type { DictRule } from '@/services/dictRules';
import { useAppTheme } from '@/theme';

function ruleKey(rule: DictRule) {
  return rule.id;
}

export default function DictRulesScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const [importOpen, setImportOpen] = useState(false);
  const {
    rules,
    loaded,
    enabledCount,
    goBack,
    setRuleEnabled,
    moveRule,
    editorOpen,
    editingRule,
    openEditor,
    closeEditor,
    handleSave,
    handleDelete,
    importBusy,
    handleImport,
    exportBusy,
    handleExport,
  } = useDictRulesScreen();
  const openCreate = () => openEditor(null);
  const openImport = () => setImportOpen(true);

  const renderRule = ({ item: rule, index }: { item: DictRule; index: number }) => {
    const title = rule.name || rule.urlRule;
    const size = theme.layout.minTouchTarget;

    return (
      <HStack spacing={theme.spacing.sm}>
        <Button
          onPress={() => openEditor(rule)}
          modifiers={[buttonStyle('plain'), accessibilityLabel(`编辑词典 ${title}`)]}
        >
          <VStack
            alignment="leading"
            spacing={theme.spacing.xs}
            modifiers={[
              frame({ maxWidth: Infinity, minHeight: size, alignment: 'leading' }),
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
            {rule.name ? (
              <Text
                modifiers={[
                  font({ textStyle: 'footnote' }),
                  foregroundStyle(theme.colors.secondaryLabel),
                  lineLimit(1),
                  truncationMode('middle'),
                ]}
              >
                {rule.urlRule}
              </Text>
            ) : null}
          </VStack>
        </Button>
        <Toggle
          label={`启用词典 ${title}`}
          isOn={rule.enabled}
          onIsOnChange={(enabled) => setRuleEnabled(rule.id, enabled)}
          modifiers={[toggleStyle('switch'), labelsHidden()]}
        />
        {rules.length > 1 ? (
          <Menu
            label={
              <Image
                systemName="arrow.up.arrow.down"
                color={theme.colors.secondaryLabel}
                modifiers={[frame({ width: size, height: size }), contentShape(shapes.rectangle())]}
              />
            }
            modifiers={[menuOrder('fixed'), accessibilityLabel(`调整词典顺序 ${title}`)]}
          >
            <Button
              label="上移词典"
              systemImage="arrow.up"
              modifiers={[disabled(index === 0)]}
              onPress={() => moveRule(rule.id, -1)}
            />
            <Button
              label="下移词典"
              systemImage="arrow.down"
              modifiers={[disabled(index === rules.length - 1)]}
              onPress={() => moveRule(rule.id, 1)}
            />
          </Menu>
        ) : null}
      </HStack>
    );
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: '词典规则',
          headerBackButtonDisplayMode: 'minimal',
          headerTintColor: theme.colors.label,
          headerStyle: { backgroundColor: theme.colors.background },
          headerShadowVisible: false,
        }}
      />
      {!router.canGoBack() ? (
        <Stack.Toolbar placement="left">
          <Stack.Toolbar.Button icon="chevron.left" onPress={goBack}>
            返回
          </Stack.Toolbar.Button>
        </Stack.Toolbar>
      ) : null}
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel="更多操作" disabled={!loaded}>
          <Stack.Toolbar.MenuAction icon="square.and.arrow.down" onPress={openImport}>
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
        <Stack.Toolbar.Button icon="plus" disabled={!loaded} onPress={openCreate}>
          新建词典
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
            <Text>正在读取词典</Text>
          </ProgressView>
        ) : (
          <List modifiers={[listStyle('insetGrouped')]}>
            {rules.length === 0 ? (
              <Section
                title="还没有词典"
                footer={<Text>添加词典后，阅读时长按选中文字，点「词典」即可查询。</Text>}
              >
                <Button label="新建词典" systemImage="plus" onPress={openCreate} />
                <Button label="导入规则" systemImage="square.and.arrow.down" onPress={openImport} />
              </Section>
            ) : (
              <Section
                title={`已启用 ${enabledCount} 个，共 ${rules.length} 个`}
                footer={
                  <Text>
                    阅读时长按选中文字，点「词典」即可在内置浏览器中查询。点词典名称可编辑查询地址。
                  </Text>
                }
              >
                <List.ForEach data={rules} keyExtractor={ruleKey}>
                  {renderRule}
                </List.ForEach>
              </Section>
            )}
          </List>
        )}

        <BottomSheet
          isPresented={editorOpen}
          onIsPresentedChange={(open) => {
            if (!open) closeEditor();
          }}
        >
          <DictRuleEditor
            rule={editingRule}
            onClose={closeEditor}
            onSave={handleSave}
            onDelete={handleDelete}
          />
        </BottomSheet>
        <DictRuleImportSheet
          isPresented={importOpen}
          onIsPresentedChange={setImportOpen}
          busy={importBusy}
          onImport={handleImport}
        />
      </Host>
    </>
  );
}
