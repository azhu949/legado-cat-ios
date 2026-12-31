import {
  BottomSheet,
  Button,
  ConfirmationDialog,
  Form,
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
  accessibilityLabel,
  autocorrectionDisabled,
  background,
  disabled,
  foregroundStyle,
  interactiveDismissDisabled,
  lineLimit,
  listRowBackground,
  listRowSeparatorTint,
  navigationBarTitleDisplayMode,
  navigationTitle,
  preferredColorScheme,
  presentationBackground,
  presentationDetents,
  presentationDragIndicator,
  scrollContentBackground,
  scrollDismissesKeyboard,
  textInputAutocapitalization,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert } from 'react-native';

import {
  isValidTxtTocRulePattern,
  parseTxtChapterTitles,
  type TxtTocRule,
} from '@/features/local-books/txt/tocRules';
import {
  MAX_TXT_TOC_RULE_LENGTH,
  TXT_TOC_RULE_LIMIT,
  fetchTxtTocRulesFromUrl,
  parseImportedTxtTocRules,
  type TxtTocRuleDraft,
} from '@/services/txtTocRules';
import { useTxtTocRulesStore } from '@/stores/txtTocRulesStore';
import { useAppTheme } from '@/theme';
import { getErrorMessage } from '@/utils/errors';

const PREVIEW_TITLE_LIMIT = 8;

export function showRuleLimit() {
  Alert.alert('规则已达上限', `最多支持 ${TXT_TOC_RULE_LIMIT} 条目录规则，请先删除不用的规则。`);
}

interface RuleFormProps {
  title: string;
  action: string;
  onSubmit: () => void;
  onCancel: () => void;
  compact?: boolean;
  busy?: boolean;
  children: ReactNode;
}

function RuleForm({
  title,
  action,
  onSubmit,
  onCancel,
  compact = false,
  busy = false,
  children,
}: RuleFormProps) {
  const { colors, scheme } = useAppTheme();

  return (
    <NavigationStack
      modifiers={[
        preferredColorScheme(scheme),
        presentationBackground(colors.background),
        tint(colors.accent),
        presentationDetents(compact ? ['medium', 'large'] : ['large']),
        presentationDragIndicator('visible'),
        interactiveDismissDisabled(busy),
      ]}
    >
      <Toolbar modifiers={[navigationTitle(title), navigationBarTitleDisplayMode('inline')]}>
        <Form
          modifiers={[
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
            <Button label="取消" role="cancel" onPress={onCancel} modifiers={[disabled(busy)]} />
          </ToolbarItem>
          <ToolbarItem placement="confirmationAction">
            {busy ? (
              <ProgressView modifiers={[accessibilityLabel('正在导入规则')]} />
            ) : (
              <Button label={action} onPress={onSubmit} />
            )}
          </ToolbarItem>
        </Toolbar.Content>
      </Toolbar>
    </NavigationStack>
  );
}

function useTxtTocRuleFormStyles() {
  const { colors } = useAppTheme();
  const row = [listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)];
  const caption = (text: string) => (
    <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>{text}</Text>
  );
  return { colors, row, caption };
}

interface RuleFieldProps {
  title: string;
  placeholder: string;
  text?: TextFieldProps['text'];
  onTextChange?: (value: string) => void;
  multiline?: boolean;
  hint?: string;
}

function RuleField({ title, placeholder, text, onTextChange, multiline, hint }: RuleFieldProps) {
  const { colors, row, caption } = useTxtTocRuleFormStyles();

  return (
    <Section header={caption(title)} footer={hint ? caption(hint) : undefined}>
      <TextField
        text={text}
        placeholder={placeholder}
        axis={multiline ? 'vertical' : 'horizontal'}
        onTextChange={onTextChange}
        modifiers={[
          ...row,
          foregroundStyle(colors.label),
          accessibilityLabel(title),
          autocorrectionDisabled(),
          textInputAutocapitalization('never'),
          ...(multiline ? [lineLimit({ min: 3, max: 8 })] : []),
        ]}
      >
        <TextField.Placeholder>
          <Text modifiers={[foregroundStyle(colors.tertiaryLabel)]}>{placeholder}</Text>
        </TextField.Placeholder>
      </TextField>
    </Section>
  );
}

export function TxtTocRuleEditor({
  rule,
  onClose,
}: {
  rule: TxtTocRule | null;
  onClose: () => void;
}) {
  const { colors, row } = useTxtTocRuleFormStyles();
  const addRule = useTxtTocRulesStore((state) => state.addRule);
  const updateRule = useTxtTocRulesStore((state) => state.updateRule);
  const removeRule = useTxtTocRulesStore((state) => state.removeRule);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const name = useNativeState(rule?.name ?? '');
  const pattern = useNativeState(rule?.rule ?? '');
  const volumeRule = useNativeState(rule?.volumeRule ?? '');
  const example = useNativeState(rule?.example ?? '');

  // 只有试运行需要逐字更新 React，提交时直接读取原生输入框的最新值。
  const [previewPattern, setPreviewPattern] = useState(rule?.rule ?? '');
  const [sampleText, setSampleText] = useState('');
  const patternUsable = isValidTxtTocRulePattern(previewPattern);
  const previewTitles = useMemo(() => {
    if (!patternUsable || !sampleText.trim()) {
      return null;
    }

    return parseTxtChapterTitles(sampleText, [
      { id: 'preview', name: '', rule: previewPattern, example: '', enabled: true, order: 0 },
    ]);
  }, [patternUsable, previewPattern, sampleText]);

  const handleSave = () => {
    const value = pattern.get().trim();
    if (!value) {
      Alert.alert('无法保存', '请填写匹配章节标题的正则。');
      return;
    }
    if (value.length > MAX_TXT_TOC_RULE_LENGTH) {
      Alert.alert(
        '规则过长',
        `单条正则最多 ${MAX_TXT_TOC_RULE_LENGTH} 个字符，请拆成多条更具体的规则。`,
      );
      return;
    }
    if (!isValidTxtTocRulePattern(value)) {
      Alert.alert('正则写法有误', '请检查括号、方括号与转义字符。');
      return;
    }

    const volume = volumeRule.get().trim();
    if (volume && (volume.length > MAX_TXT_TOC_RULE_LENGTH || !isValidTxtTocRulePattern(volume))) {
      Alert.alert('分卷正则有误', '请检查分卷正则的长度和写法。');
      return;
    }

    const draft: TxtTocRuleDraft = {
      name: name.get(),
      rule: value,
      volumeRule: volume || undefined,
      example: example.get(),
    };
    if (rule) {
      updateRule(rule.id, draft);
    } else if (addRule(draft) === null) {
      showRuleLimit();
      return;
    }
    onClose();
  };

  return (
    <RuleForm
      title={rule ? '编辑规则' : '新建规则'}
      action={rule ? '保存' : '添加'}
      onSubmit={handleSave}
      onCancel={onClose}
    >
      <RuleField title="规则名称" text={name} placeholder="可留空，例如数字章节" />
      <RuleField
        title="章节标题正则"
        text={pattern}
        onTextChange={setPreviewPattern}
        placeholder="例如 ^第[0-9]+章"
        hint={
          previewPattern.trim() && !patternUsable
            ? '正则写法有误，请检查括号与转义字符。'
            : '按行匹配，取第一个捕获组或整行作为章节标题。'
        }
        multiline
      />
      <RuleField
        title="分卷正则（可选）"
        text={volumeRule}
        placeholder="例如 ^第.+卷"
        hint="在已识别的标题里匹配卷名，留空时自动识别。"
      />
      <RuleField title="示例标题" text={example} placeholder="仅用于说明，例如第 12 章 归来" />
      <RuleField
        title="试运行"
        onTextChange={setSampleText}
        placeholder="粘贴一段 TXT 内容，查看能识别出哪些章节"
        multiline
      />
      {previewTitles === null ? null : previewTitles.length === 0 ? (
        <Section>
          <Text modifiers={[...row, foregroundStyle(colors.secondaryLabel)]}>
            这段内容里没有识别到章节标题。
          </Text>
        </Section>
      ) : (
        <Section
          title={`识别出 ${previewTitles.length} 章，显示前 ${Math.min(PREVIEW_TITLE_LIMIT, previewTitles.length)} 个标题`}
        >
          {previewTitles.slice(0, PREVIEW_TITLE_LIMIT).map((title, index) => (
            <Text key={index} modifiers={[...row, foregroundStyle(colors.label), lineLimit(1)]}>
              {`${index + 1}. ${title}`}
            </Text>
          ))}
        </Section>
      )}
      {rule ? (
        <Section>
          <ConfirmationDialog
            title={`确定删除「${rule.name || rule.rule}」？`}
            titleVisibility="visible"
            isPresented={confirmDelete}
            onIsPresentedChange={setConfirmDelete}
          >
            <ConfirmationDialog.Trigger>
              <Button
                label="删除规则"
                role="destructive"
                systemImage="trash"
                onPress={() => setConfirmDelete(true)}
                modifiers={[tint(colors.danger)]}
              />
            </ConfirmationDialog.Trigger>
            <ConfirmationDialog.Actions>
              <Button
                label="删除"
                role="destructive"
                onPress={() => {
                  removeRule(rule.id);
                  onClose();
                }}
              />
              <Button label="取消" role="cancel" onPress={() => setConfirmDelete(false)} />
            </ConfirmationDialog.Actions>
          </ConfirmationDialog>
        </Section>
      ) : null}
    </RuleForm>
  );
}

interface RuleImportSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TxtTocRuleImportSheet({ open, onOpenChange }: RuleImportSheetProps) {
  const importRules = useTxtTocRulesStore((state) => state.importRules);
  const input = useNativeState('');
  const [busy, setBusy] = useState(false);
  const result = useRef<{ title: string; message: string } | null>(null);

  const handleImport = async () => {
    if (busy) {
      return;
    }
    const raw = input.get().trim();
    if (!raw) {
      Alert.alert('无法导入', '请填写规则地址或粘贴规则 JSON。');
      return;
    }

    setBusy(true);
    try {
      const { rules } = /^https?:\/\//i.test(raw)
        ? await fetchTxtTocRulesFromUrl(raw)
        : parseImportedTxtTocRules(raw);
      const added = importRules(rules);
      const skipped = rules.length - added;
      result.current =
        added > 0
          ? {
              title: '导入完成',
              message:
                skipped > 0
                  ? `新增 ${added} 条，跳过 ${skipped} 条（重复或超出上限）。`
                  : `新增 ${added} 条规则。`,
            }
          : { title: '没有新增规则', message: '这批规则都已存在，或规则总数已达上限。' };
      onOpenChange(false);
    } catch (error) {
      Alert.alert('导入失败', getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  // 等系统面板完成退场后再弹出结果，取消或失败时保留输入。
  const handleDismiss = () => {
    if (result.current) {
      input.set('');
      Alert.alert(result.current.title, result.current.message);
      result.current = null;
    }
  };

  return (
    <BottomSheet isPresented={open} onIsPresentedChange={onOpenChange} onDismiss={handleDismiss}>
      <RuleForm
        title="导入规则"
        action="导入"
        onSubmit={handleImport}
        onCancel={() => onOpenChange(false)}
        compact
        busy={busy}
      >
        <RuleField
          title="规则地址或 JSON"
          text={input}
          placeholder="https://example.com/txt-toc-rules.json 或粘贴 JSON"
          hint={`支持 HTTP、HTTPS 地址或 JSON 数组。字段可用 rule（或 pattern）、name、example、enable。最多保存 ${TXT_TOC_RULE_LIMIT} 条规则。`}
          multiline
        />
      </RuleForm>
    </BottomSheet>
  );
}
