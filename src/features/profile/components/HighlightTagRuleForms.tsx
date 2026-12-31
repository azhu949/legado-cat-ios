import {
  BottomSheet,
  Button,
  ColorPicker,
  Form,
  Grid,
  Image,
  NavigationStack,
  ProgressView,
  Section,
  Text,
  TextField,
  Toolbar,
  ToolbarItem,
  useNativeState,
  type TextFieldProps,
} from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityLabel,
  autocorrectionDisabled,
  background,
  buttonStyle,
  contentShape,
  disabled,
  foregroundStyle,
  frame,
  interactiveDismissDisabled,
  lineLimit,
  listRowBackground,
  listRowSeparatorTint,
  navigationBarTitleDisplayMode,
  navigationTitle,
  preferredColorScheme,
  presentationBackground,
  presentationDragIndicator,
  scrollContentBackground,
  scrollDismissesKeyboard,
  shapes,
  textInputAutocapitalization,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { useRef, useState, type ReactNode } from 'react';
import { Alert } from 'react-native';

import { isValidMarkColor } from '@/features/reader/utils/tagMarks';
import {
  DEFAULT_HIGHLIGHT_TAG_COLOR,
  HIGHLIGHT_TAG_COLORS,
  HIGHLIGHT_TAG_RULE_LIMIT,
  fetchHighlightTagRulesFromUrl,
  isValidTagSelector,
  parseImportedHighlightTagRules,
  type HighlightTagRule,
} from '@/services/highlightTagRules';
import { useHighlightTagRulesStore } from '@/stores/highlightTagRulesStore';
import { useAppTheme, type ThemeColors } from '@/theme';
import { getErrorMessage } from '@/utils/errors';

const INPUT_MODIFIERS = [textInputAutocapitalization('never'), autocorrectionDisabled(true)];
const PALETTE_COLUMNS = 4;

export function showRuleLimitAlert() {
  Alert.alert(
    '规则已达上限',
    `最多支持 ${HIGHLIGHT_TAG_RULE_LIMIT} 条高亮标签规则，请先删除不用的规则。`,
  );
}

export function HighlightTagRuleSection({
  title,
  footer,
  error = false,
  children,
}: {
  title: string;
  footer?: string;
  error?: boolean;
  children: ReactNode;
}) {
  const { colors } = useAppTheme();
  return (
    <Section
      header={<Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>{title}</Text>}
      footer={
        footer ? (
          <Text modifiers={[foregroundStyle(error ? colors.danger : colors.secondaryLabel)]}>
            {footer}
          </Text>
        ) : undefined
      }
    >
      {children}
    </Section>
  );
}

function formRow(colors: ThemeColors) {
  return [listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)];
}

function RuleTextField({ placeholder, modifiers = [], ...props }: TextFieldProps) {
  const { colors } = useAppTheme();
  return (
    <TextField
      {...props}
      modifiers={[...formRow(colors), foregroundStyle(colors.label), ...modifiers]}
    >
      <TextField.Placeholder>
        <Text modifiers={[foregroundStyle(colors.tertiaryLabel)]}>{placeholder}</Text>
      </TextField.Placeholder>
    </TextField>
  );
}

interface RuleFormProps {
  title: string;
  action: string;
  busy?: boolean;
  canSubmit: boolean;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}

function RuleForm({
  title,
  action,
  busy = false,
  canSubmit,
  onSubmit,
  onClose,
  children,
}: RuleFormProps) {
  const { colors, scheme } = useAppTheme();

  return (
    <NavigationStack
      modifiers={[
        preferredColorScheme(scheme),
        tint(colors.accent),
        presentationBackground(colors.background),
        presentationDragIndicator('visible'),
        interactiveDismissDisabled(busy),
      ]}
    >
      <Toolbar>
        <Form
          modifiers={[
            navigationTitle(title),
            navigationBarTitleDisplayMode('inline'),
            scrollContentBackground('hidden'),
            background(colors.background),
            scrollDismissesKeyboard('interactively'),
            disabled(busy),
          ]}
        >
          {children}
        </Form>
        <Toolbar.Content>
          <ToolbarItem placement="cancellationAction">
            <Button label="取消" role="cancel" onPress={onClose} modifiers={[disabled(busy)]} />
          </ToolbarItem>
          <ToolbarItem placement="confirmationAction">
            {busy ? (
              <ProgressView modifiers={[tint(colors.accent), accessibilityLabel('正在导入规则')]} />
            ) : (
              <Button label={action} onPress={onSubmit} modifiers={[disabled(!canSubmit)]} />
            )}
          </ToolbarItem>
        </Toolbar.Content>
      </Toolbar>
    </NavigationStack>
  );
}

function ColorPresets({ value, onSelect }: { value: string; onSelect: (value: string) => void }) {
  const { colors, layout, typography } = useAppTheme();

  return (
    <Grid horizontalSpacing={0} verticalSpacing={0} modifiers={formRow(colors)}>
      {Array.from(
        { length: Math.ceil(HIGHLIGHT_TAG_COLORS.length / PALETTE_COLUMNS) },
        (_, row) => {
          const start = row * PALETTE_COLUMNS;
          return (
            <Grid.Row key={row}>
              {HIGHLIGHT_TAG_COLORS.slice(start, start + PALETTE_COLUMNS).map((color) => {
                const selected = value.toLowerCase() === color.value.toLowerCase();
                return (
                  <Button
                    key={color.value}
                    onPress={() => onSelect(color.value)}
                    modifiers={[
                      buttonStyle('plain'),
                      accessibilityLabel(`选择${color.label}色`),
                      ...(selected ? [accessibilityAddTraits(['isSelected'])] : []),
                    ]}
                  >
                    <Image
                      systemName={selected ? 'checkmark.circle.fill' : 'circle.fill'}
                      color={color.value}
                      size={typography.title1.fontSize}
                      modifiers={[
                        frame({
                          minWidth: layout.minTouchTarget,
                          maxWidth: layout.maxContentWidth,
                          minHeight: layout.minTouchTarget,
                        }),
                        contentShape(shapes.rectangle()),
                      ]}
                    />
                  </Button>
                );
              })}
            </Grid.Row>
          );
        },
      )}
    </Grid>
  );
}

interface EditorProps {
  rule: HighlightTagRule | null;
  onClose: () => void;
}

/** BottomSheet 每次展示时挂载一个新表单，取消编辑不会把草稿带到下一条规则。 */
export function HighlightTagRuleEditor({ rule, onClose }: EditorProps) {
  const { colors } = useAppTheme();
  const addRule = useHighlightTagRulesStore((state) => state.addRule);
  const updateRule = useHighlightTagRulesStore((state) => state.updateRule);
  const removeRule = useHighlightTagRulesStore((state) => state.removeRule);
  const nameInput = useNativeState(rule?.name ?? '');
  const tagInput = useNativeState(rule?.tag ?? '');
  const colorInput = useNativeState(rule?.color ?? DEFAULT_HIGHLIGHT_TAG_COLOR);
  const [tag, setTag] = useState(rule?.tag ?? '');
  const [color, setColor] = useState(rule?.color ?? DEFAULT_HIGHLIGHT_TAG_COLOR);
  const validTag = isValidTagSelector(tag);
  const validColor = isValidMarkColor(color);

  const selectColor = (value: string) => {
    colorInput.set(value);
    setColor(value);
  };

  const save = () => {
    if (!validTag || !validColor) {
      return;
    }

    const draft = { name: nameInput.get(), tag: tag.trim(), color: color.trim() };
    if (rule) {
      updateRule(rule.id, draft);
    } else if (addRule(draft) === null) {
      showRuleLimitAlert();
      return;
    }
    onClose();
  };

  const confirmDelete = () => {
    if (!rule) {
      return;
    }
    Alert.alert('删除规则', `确定删除「${rule.name || rule.tag}」？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          removeRule(rule.id);
          onClose();
        },
      },
    ]);
  };

  const tagError = tag.trim().length > 0 && !validTag;
  return (
    <RuleForm
      title={rule ? '编辑规则' : '新建规则'}
      action={rule ? '保存' : '添加'}
      canSubmit={validTag && validColor}
      onSubmit={save}
      onClose={onClose}
    >
      <HighlightTagRuleSection title="规则名称">
        <RuleTextField
          text={nameInput}
          placeholder="选填，例如作者批注"
          modifiers={[accessibilityLabel('规则名称')]}
        />
      </HighlightTagRuleSection>
      <HighlightTagRuleSection
        title="高亮标签"
        error={tagError}
        footer={
          tagError
            ? '只支持标签名或“标签名.class”，例如 span.em。'
            : '填 i 可匹配所有 i 标签。填 span.em 只匹配带 em 类的 span 标签。'
        }
      >
        <RuleTextField
          text={tagInput}
          placeholder="例如 i、em、span.em"
          onTextChange={setTag}
          modifiers={[...INPUT_MODIFIERS, accessibilityLabel('高亮标签')]}
        />
      </HighlightTagRuleSection>
      <HighlightTagRuleSection
        title="颜色"
        error={!validColor}
        footer={
          validColor
            ? '支持 #RGB、#RRGGBB、rgb() 和 rgba()。'
            : '颜色写法有误，请输入 #RGB、#RRGGBB、rgb() 或 rgba()。'
        }
      >
        <ColorPresets value={color.trim()} onSelect={selectColor} />
        <ColorPicker
          label="自定义颜色"
          selection={validColor ? color.trim() : DEFAULT_HIGHLIGHT_TAG_COLOR}
          supportsOpacity={false}
          onSelectionChange={selectColor}
          modifiers={[...formRow(colors), foregroundStyle(colors.label)]}
        />
        <RuleTextField
          text={colorInput}
          placeholder={DEFAULT_HIGHLIGHT_TAG_COLOR}
          onTextChange={setColor}
          modifiers={[...INPUT_MODIFIERS, accessibilityLabel('颜色值')]}
        />
      </HighlightTagRuleSection>
      {rule ? (
        <Section>
          <Button
            label="删除规则"
            role="destructive"
            systemImage="trash"
            onPress={confirmDelete}
            modifiers={[...formRow(colors), foregroundStyle(colors.danger)]}
          />
        </Section>
      ) : null}
    </RuleForm>
  );
}

interface ImportSheetProps {
  isPresented: boolean;
  onIsPresentedChange: (presented: boolean) => void;
}

export function HighlightTagRuleImportSheet({
  isPresented,
  onIsPresentedChange,
}: ImportSheetProps) {
  const importRules = useHighlightTagRulesStore((state) => state.importRules);
  const input = useNativeState('');
  const [busy, setBusy] = useState(false);
  const [hasInput, setHasInput] = useState(false);
  const result = useRef<{ added: number; skipped: number } | null>(null);

  const handleImport = async () => {
    const raw = input.get().trim();
    if (busy || !raw) {
      return;
    }

    setBusy(true);
    try {
      const { rules } = /^https?:\/\//i.test(raw)
        ? await fetchHighlightTagRulesFromUrl(raw)
        : parseImportedHighlightTagRules(raw);
      const added = importRules(rules);
      result.current = { added, skipped: rules.length - added };
      onIsPresentedChange(false);
    } catch (error) {
      setBusy(false);
      Alert.alert('导入失败', getErrorMessage(error));
    }
  };

  // 等原生面板收起后再展示结果。取消或导入失败时保留原始输入。
  const handleDismiss = () => {
    if (!result.current) {
      return;
    }

    const { added, skipped } = result.current;
    result.current = null;
    input.set('');
    setHasInput(false);
    setBusy(false);
    if (added === 0) {
      Alert.alert('没有新增规则', '这批规则都已存在，或规则总数已达上限。');
    } else {
      Alert.alert(
        '导入完成',
        skipped > 0
          ? `新增 ${added} 条，跳过 ${skipped} 条（重复或超出上限）。`
          : `新增 ${added} 条规则。`,
      );
    }
  };

  return (
    <BottomSheet
      isPresented={isPresented}
      onIsPresentedChange={onIsPresentedChange}
      onDismiss={handleDismiss}
    >
      <RuleForm
        title="导入规则"
        action="导入"
        busy={busy}
        canSubmit={hasInput}
        onClose={() => onIsPresentedChange(false)}
        onSubmit={handleImport}
      >
        <HighlightTagRuleSection
          title="规则地址或 JSON"
          footer={`支持 HTTP 或 HTTPS 地址，也可以粘贴 JSON 数组。可用字段为 tag（或 tags 数组）、name、color、enable。最多保存 ${HIGHLIGHT_TAG_RULE_LIMIT} 条规则。`}
        >
          <RuleTextField
            text={input}
            axis="vertical"
            placeholder="粘贴规则地址或 JSON 数组"
            onTextChange={(text) => setHasInput(text.trim().length > 0)}
            modifiers={[
              ...INPUT_MODIFIERS,
              accessibilityLabel('规则地址或 JSON'),
              lineLimit({ min: 5, max: 12 }),
            ]}
          />
        </HighlightTagRuleSection>
      </RuleForm>
    </BottomSheet>
  );
}
