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
  listRowBackground,
  listRowSeparatorTint,
  listStyle,
  menuOrder,
  scrollContentBackground,
  shapes,
  tint,
  toggleStyle,
  truncationMode,
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { useState } from 'react';

import { DictRuleEditor, DictRuleImportSheet } from '@/features/dictRules/DictRuleSheets';
import { useDictRulesScreen } from '@/features/dictRules/useDictRulesScreen';
import { isValidDictUrlRule, type DictRule } from '@/services/dictRules';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';

function ruleKey(rule: DictRule) {
  return rule.id;
}

export default function DictRulesScreen() {
  return (
    <MainPageTheme>
      <DictRulesContent />
    </MainPageTheme>
  );
}

function DictRulesContent() {
  const theme = useAppTheme();
  const { colors } = theme;
  const [importOpen, setImportOpen] = useState(false);
  const {
    rules,
    loaded,
    loadError,
    load,
    saving,
    enabledCount,
    setRuleEnabled,
    moveRule,
    editorOpen,
    editingRule,
    openEditor,
    closeEditor,
    trialDraft,
    runTrial,
    onEditorDismiss,
    handleSave,
    handleDelete,
    exportBusy,
    handleExport,
  } = useDictRulesScreen();
  const openCreate = () => openEditor(null);
  const openImport = () => setImportOpen(true);
  const row = [listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)];
  const caption = (text: string) => (
    <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>{text}</Text>
  );

  const renderRule = ({ item: rule, index }: { item: DictRule; index: number }) => {
    const title = rule.name || rule.urlRule || '未命名词典';
    const invalid = !isValidDictUrlRule(rule.urlRule);
    const size = theme.layout.minTouchTarget;

    return (
      <HStack spacing={theme.spacing.sm} modifiers={row}>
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
                foregroundStyle(rule.enabled ? colors.label : colors.secondaryLabel),
              ]}
            >
              {title}
            </Text>
            {invalid ? (
              <Text modifiers={[font({ textStyle: 'footnote' }), foregroundStyle(colors.danger)]}>
                查询地址无效，点此修正
              </Text>
            ) : rule.name ? (
              <Text
                modifiers={[
                  font({ textStyle: 'footnote' }),
                  foregroundStyle(colors.secondaryLabel),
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
          modifiers={[toggleStyle('switch'), labelsHidden(), disabled(invalid)]}
        />
        {rules.length > 1 ? (
          <Menu
            label={
              <Image
                systemName="arrow.up.arrow.down"
                color={colors.secondaryLabel}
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
      <Stack.Screen options={mainPageStackOptions(theme)} />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu
          icon="ellipsis"
          tintColor={colors.accent}
          accessibilityLabel="更多操作"
          disabled={!loaded || saving}
        >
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
        <Stack.Toolbar.Button
          icon="plus"
          tintColor={colors.accent}
          disabled={!loaded || saving}
          onPress={openCreate}
        >
          新建词典
        </Stack.Toolbar.Button>
      </Stack.Toolbar>

      <Host
        style={{ flex: 1, backgroundColor: colors.background }}
        alignment="center"
        colorScheme={theme.scheme}
        seedColor={colors.accent}
      >
        {loadError ? (
          <VStack spacing={theme.spacing.md}>
            {caption(loadError)}
            <Button label="重新读取" systemImage="arrow.clockwise" onPress={() => void load()} />
          </VStack>
        ) : !loaded ? (
          <ProgressView modifiers={[tint(colors.accent)]}>{caption('正在读取词典')}</ProgressView>
        ) : (
          <List
            modifiers={[
              listStyle('insetGrouped'),
              scrollContentBackground('hidden'),
              tint(colors.accent),
              disabled(saving),
            ]}
          >
            {rules.length === 0 ? (
              <Section
                header={caption('还没有词典')}
                footer={caption('添加词典后，阅读时长按选中文字，点「词典」即可查询。')}
              >
                <Button label="新建词典" systemImage="plus" onPress={openCreate} modifiers={row} />
                <Button
                  label="导入规则"
                  systemImage="square.and.arrow.down"
                  onPress={openImport}
                  modifiers={row}
                />
              </Section>
            ) : (
              <Section
                header={caption(`已启用 ${enabledCount} 个，共 ${rules.length} 个`)}
                footer={caption(
                  '阅读时长按选中文字，点「词典」即可在内置浏览器中查询。点词典名称可编辑查询地址。',
                )}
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
          onDismiss={onEditorDismiss}
          onIsPresentedChange={(open) => {
            if (!open) closeEditor();
          }}
        >
          <DictRuleEditor
            rule={editingRule}
            trialDraft={trialDraft}
            onTrial={runTrial}
            saving={saving}
            onClose={closeEditor}
            onSave={handleSave}
            onDelete={handleDelete}
          />
        </BottomSheet>
        <DictRuleImportSheet isPresented={importOpen} onIsPresentedChange={setImportOpen} />
      </Host>
    </>
  );
}
