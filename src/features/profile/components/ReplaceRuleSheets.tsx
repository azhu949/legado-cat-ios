import {
  BottomSheet,
  Button,
  ConfirmationDialog,
  Form,
  HStack,
  NavigationStack,
  ProgressView,
  Section,
  Text,
  TextField,
  Toggle,
  Toolbar,
  ToolbarItem,
  useNativeState,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  autocorrectionDisabled,
  disabled,
  font,
  foregroundStyle,
  interactiveDismissDisabled,
  keyboardType,
  lineLimit,
  navigationBarTitleDisplayMode,
  navigationTitle,
  preferredColorScheme,
  presentationDetents,
  presentationDragIndicator,
  scrollDismissesKeyboard,
  textInputAutocapitalization,
} from '@expo/ui/swift-ui/modifiers';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert } from 'react-native';

import {
  REPLACE_RULE_LIMIT,
  applyReplaceRules,
  fetchReplaceRulesFromUrl,
  isValidReplacePattern,
  type ReplaceRule,
} from '@/services/replaceRules';
import { useReplaceRulesStore } from '@/stores/replaceRulesStore';
import { useAppTheme } from '@/theme';
import { getErrorMessage } from '@/utils/errors';

interface RuleFormProps {
  title: string;
  action: string;
  onSubmit: () => void;
  onClose: () => void;
  compact?: boolean;
  busy?: boolean;
  children: ReactNode;
}

function RuleForm({
  title,
  action,
  onSubmit,
  onClose,
  compact = false,
  busy = false,
  children,
}: RuleFormProps) {
  const theme = useAppTheme();

  return (
    <NavigationStack
      modifiers={[
        preferredColorScheme(theme.scheme),
        presentationDetents(compact ? ['medium', 'large'] : ['large']),
        presentationDragIndicator('visible'),
        interactiveDismissDisabled(busy),
      ]}
    >
      <Toolbar modifiers={[navigationTitle(title), navigationBarTitleDisplayMode('inline')]}>
        <Form modifiers={[scrollDismissesKeyboard('interactively')]}>{children}</Form>
        <Toolbar.Content>
          <ToolbarItem placement="cancellationAction">
            <Button label="取消" role="cancel" onPress={onClose} modifiers={[disabled(busy)]} />
          </ToolbarItem>
          <ToolbarItem placement="confirmationAction">
            <Button label={action} onPress={onSubmit} modifiers={[disabled(busy)]} />
          </ToolbarItem>
        </Toolbar.Content>
      </Toolbar>
    </NavigationStack>
  );
}

const textModifiers = [textInputAutocapitalization('never'), autocorrectionDisabled()];
const multilineModifiers = [...textModifiers, lineLimit({ min: 2, max: 6 })];

interface ReplaceRuleEditorProps {
  rule: ReplaceRule | null;
  onClose: () => void;
}

/** BottomSheet 每次打开时挂载一份独立草稿，关闭动画结束后再释放原生输入状态。 */
export function ReplaceRuleEditor({ rule, onClose }: ReplaceRuleEditorProps) {
  const theme = useAppTheme();
  const addRule = useReplaceRulesStore((state) => state.addRule);
  const updateRule = useReplaceRulesStore((state) => state.updateRule);
  const removeRule = useReplaceRulesStore((state) => state.removeRule);
  const name = useNativeState(rule?.name ?? '');
  const patternText = useNativeState(rule?.pattern ?? '');
  const replacementText = useNativeState(rule?.replacement ?? '');
  const sample = useNativeState('');
  const [previewPattern, setPreviewPattern] = useState(rule?.pattern ?? '');
  const [previewReplacement, setPreviewReplacement] = useState(rule?.replacement ?? '');
  const [sampleText, setSampleText] = useState('');
  const [isRegex, setIsRegex] = useState(rule?.isRegex ?? false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const pattern = previewPattern.trim();
  const valid = isValidReplacePattern(pattern, isRegex);
  const preview = useMemo(() => {
    if (!valid || !sampleText) {
      return null;
    }

    return applyReplaceRules(sampleText, [
      {
        id: 'preview',
        name: '',
        pattern,
        replacement: previewReplacement,
        isRegex,
        enabled: true,
        order: 0,
      },
    ]);
  }, [pattern, isRegex, previewReplacement, sampleText, valid]);

  const save = () => {
    // 输入事件异步送达，点击保存时直接读取原生值，避免漏掉最后一次输入。
    const value = patternText.get().trim();
    if (!value) {
      Alert.alert('无法保存', '请填写要查找的内容。');
      return;
    }
    if (!isValidReplacePattern(value, isRegex)) {
      Alert.alert('正则写法有误', '请检查括号、方括号与转义字符。');
      return;
    }

    const draft = { name: name.get(), pattern: value, replacement: replacementText.get(), isRegex };
    if (rule) {
      updateRule(rule.id, draft);
    } else {
      addRule(draft);
    }
    onClose();
  };

  return (
    <RuleForm
      title={rule ? '编辑规则' : '新建规则'}
      action={rule ? '保存' : '添加'}
      onSubmit={save}
      onClose={onClose}
    >
      <Section title="规则名称">
        <TextField
          text={name}
          placeholder="可留空，例如去掉章节末尾求票"
          modifiers={[accessibilityLabel('规则名称'), autocorrectionDisabled()]}
        />
      </Section>
      <Section
        title="查找内容"
        footer={
          pattern && !valid ? (
            <Text modifiers={[foregroundStyle(theme.colors.danger)]}>
              正则写法有误，请检查括号与转义字符。
            </Text>
          ) : (
            <Text>
              {isRegex ? '替换时可用 $1 引用第一个分组。' : '按纯文本匹配，替换所有相同内容。'}
            </Text>
          )
        }
      >
        <TextField
          text={patternText}
          axis="vertical"
          onTextChange={setPreviewPattern}
          placeholder={isRegex ? '例如：\\n?（本章完）\\s*$' : '例如：求月票'}
          modifiers={[...multilineModifiers, accessibilityLabel('查找内容')]}
        />
        <Toggle label="按正则匹配" isOn={isRegex} onIsOnChange={setIsRegex} />
      </Section>
      <Section title="替换为">
        <TextField
          text={replacementText}
          axis="vertical"
          onTextChange={setPreviewReplacement}
          placeholder="留空表示删除"
          modifiers={[...multilineModifiers, accessibilityLabel('替换为')]}
        />
      </Section>
      <Section title="试运行">
        <TextField
          text={sample}
          axis="vertical"
          onTextChange={setSampleText}
          placeholder="粘贴一段正文，验证替换效果"
          modifiers={[...multilineModifiers, accessibilityLabel('试运行')]}
        />
        {preview ? (
          preview.hits.length ? (
            <Text modifiers={[font({ textStyle: 'footnote' })]}>
              {`命中 ${preview.hits[0].count} 处，替换后：\n${preview.text.slice(0, 400) || '（空文本）'}${preview.text.length > 400 ? '…' : ''}`}
            </Text>
          ) : (
            <Text modifiers={[foregroundStyle(theme.colors.secondaryLabel)]}>
              这段文字里没有命中。
            </Text>
          )
        ) : null}
      </Section>
      {rule ? (
        <Section>
          <ConfirmationDialog
            title={`确定删除「${rule.name || rule.pattern}」？`}
            titleVisibility="visible"
            isPresented={confirmDelete}
            onIsPresentedChange={setConfirmDelete}
          >
            <ConfirmationDialog.Trigger>
              <Button label="删除规则" role="destructive" onPress={() => setConfirmDelete(true)} />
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

interface ReplaceRuleImportSheetProps {
  isPresented: boolean;
  onIsPresentedChange: (presented: boolean) => void;
}

export function ReplaceRuleImportSheet({
  isPresented,
  onIsPresentedChange,
}: ReplaceRuleImportSheetProps) {
  const importRules = useReplaceRulesStore((state) => state.importRules);
  const url = useNativeState('');
  const [busy, setBusy] = useState(false);
  const notice = useRef<{ title: string; message: string } | null>(null);

  const handleImport = async () => {
    if (busy) {
      return;
    }

    setBusy(true);
    try {
      const { rules } = await fetchReplaceRulesFromUrl(url.get());
      const added = importRules(rules);
      const skipped = rules.length - added;
      notice.current =
        added > 0
          ? {
              title: '导入完成',
              message:
                skipped > 0
                  ? `新增 ${added} 条，跳过 ${skipped} 条（重复或超出上限）。`
                  : `新增 ${added} 条规则。`,
            }
          : { title: '没有新增规则', message: '这批规则都已存在，或规则总数已达上限。' };
      onIsPresentedChange(false);
    } catch (error) {
      Alert.alert('导入失败', getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      isPresented={isPresented}
      onIsPresentedChange={onIsPresentedChange}
      onDismiss={() => {
        // 等原生 sheet 退出后再弹出结果，取消或失败时保留地址供重试。
        if (notice.current) {
          url.set('');
          Alert.alert(notice.current.title, notice.current.message);
          notice.current = null;
        }
      }}
    >
      <RuleForm
        title="从地址导入"
        action={busy ? '导入中' : '导入'}
        compact
        busy={busy}
        onSubmit={handleImport}
        onClose={() => onIsPresentedChange(false)}
      >
        <Section
          title="规则地址"
          footer={
            <Text>{`支持 JSON 数组、{ rules: [...] } 或 { replaceRules: [...] }。字段可用 pattern（或 rule）、replacement、isRegex、name。最多保存 ${REPLACE_RULE_LIMIT} 条规则。`}</Text>
          }
        >
          <TextField
            text={url}
            placeholder="https://example.com/replace-rules.json"
            modifiers={[
              ...textModifiers,
              keyboardType('url'),
              disabled(busy),
              accessibilityLabel('规则地址'),
            ]}
          />
          {busy ? (
            <HStack>
              <ProgressView />
              <Text>正在下载规则</Text>
            </HStack>
          ) : null}
        </Section>
      </RuleForm>
    </BottomSheet>
  );
}
