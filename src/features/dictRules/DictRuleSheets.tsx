import {
  BottomSheet,
  Button,
  Form,
  NavigationStack,
  ProgressView,
  Section,
  Text,
  TextField,
  Toolbar,
  ToolbarItem,
  useNativeState,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  autocorrectionDisabled,
  background,
  disabled,
  foregroundStyle,
  interactiveDismissDisabled,
  keyboardType,
  lineLimit,
  listRowBackground,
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
import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Alert } from 'react-native';

import {
  DICT_RULE_LIMIT,
  isValidDictUrlRule,
  type DictRule,
  type DictRuleDraft,
} from '@/services/dictRules';
import { useAppTheme } from '@/theme';
import type { ImportNotice } from './useDictRulesScreen';

interface DictFormProps {
  title: string;
  action: string;
  onSubmit: () => void;
  onClose: () => void;
  busy?: boolean;
  children: ReactNode;
}

function DictForm({ title, action, onSubmit, onClose, busy = false, children }: DictFormProps) {
  const { colors, scheme } = useAppTheme();
  return (
    <NavigationStack
      modifiers={[
        preferredColorScheme(scheme),
        presentationBackground(colors.background),
        tint(colors.accent),
        presentationDetents(['medium', 'large']),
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
              <ProgressView modifiers={[accessibilityLabel('正在导入')]} />
            ) : (
              <Button label={action} onPress={onSubmit} />
            )}
          </ToolbarItem>
        </Toolbar.Content>
      </Toolbar>
    </NavigationStack>
  );
}

const rawTextModifiers = [textInputAutocapitalization('never'), autocorrectionDisabled()];

type DictFieldProps = ComponentProps<typeof TextField> & {
  label: string;
  placeholder: string;
  hint?: string;
  error?: string;
};

function DictField({ label, placeholder, hint, error, modifiers = [], ...props }: DictFieldProps) {
  const { colors } = useAppTheme();
  return (
    <Section
      header={<Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>{label}</Text>}
      footer={
        error || hint ? (
          <Text modifiers={[foregroundStyle(error ? colors.danger : colors.secondaryLabel)]}>
            {error ?? hint}
          </Text>
        ) : null
      }
    >
      <TextField
        {...props}
        placeholder={placeholder}
        modifiers={[
          listRowBackground(colors.fill),
          foregroundStyle(colors.label),
          accessibilityLabel(label),
          ...modifiers,
        ]}
      >
        <TextField.Placeholder>
          <Text modifiers={[foregroundStyle(colors.tertiaryLabel)]}>{placeholder}</Text>
        </TextField.Placeholder>
      </TextField>
    </Section>
  );
}

interface DictRuleEditorProps {
  rule: DictRule | null;
  onClose: () => void;
  onSave: (draft: DictRuleDraft) => void;
  onDelete: () => void;
}

export function DictRuleEditor({ rule, onClose, onSave, onDelete }: DictRuleEditorProps) {
  const { colors } = useAppTheme();
  const name = useNativeState(rule?.name ?? '');
  const url = useNativeState(rule?.urlRule ?? '');
  const [invalidUrl, setInvalidUrl] = useState(false);

  return (
    <DictForm
      title={rule ? '编辑词典' : '新建词典'}
      action={rule ? '保存' : '添加'}
      onClose={onClose}
      onSubmit={() => onSave({ name: name.get(), urlRule: url.get() })}
    >
      <DictField label="词典名称" text={name} placeholder="例如：百科" />
      <DictField
        label="查询地址"
        text={url}
        axis="vertical"
        placeholder="https://example.com/search?q=%s"
        hint="用 %s 表示关键词位置。查询时，选中的文字会经过 URL 编码后替换 %s。"
        error={invalidUrl ? '地址必须以 http:// 或 https:// 开头，并包含 %s' : undefined}
        onTextChange={(value) => setInvalidUrl(!!value.trim() && !isValidDictUrlRule(value))}
        modifiers={[...rawTextModifiers, keyboardType('url'), lineLimit({ min: 2, max: 6 })]}
      />
      {rule ? (
        <Section>
          <Button
            label="删除词典"
            systemImage="trash"
            role="destructive"
            onPress={onDelete}
            modifiers={[listRowBackground(colors.fill), foregroundStyle(colors.danger)]}
          />
        </Section>
      ) : null}
    </DictForm>
  );
}

interface DictRuleImportSheetProps {
  isPresented: boolean;
  onIsPresentedChange: (open: boolean) => void;
  busy: boolean;
  onImport: (input: string) => Promise<ImportNotice | undefined>;
}

export function DictRuleImportSheet({
  isPresented,
  onIsPresentedChange,
  busy,
  onImport,
}: DictRuleImportSheetProps) {
  const input = useNativeState('');
  const notice = useRef<ImportNotice | null>(null);
  const close = () => onIsPresentedChange(false);

  const submit = async () => {
    const result = await onImport(input.get());
    if (result) {
      notice.current = result;
      close();
    }
  };

  // 等系统弹层完全关闭再显示结果，取消或导入失败时保留输入。
  const onDismiss = () => {
    if (notice.current) {
      const { title, message } = notice.current;
      notice.current = null;
      input.set('');
      Alert.alert(title, message);
    }
  };

  return (
    <BottomSheet
      isPresented={isPresented}
      onIsPresentedChange={onIsPresentedChange}
      onDismiss={onDismiss}
    >
      <DictForm title="导入词典" action="导入" onClose={close} onSubmit={submit} busy={busy}>
        <DictField
          label="规则地址或 JSON"
          text={input}
          axis="vertical"
          placeholder="https://example.com/dict-rules.json 或粘贴 JSON"
          hint={`输入 HTTP 或 HTTPS 地址，或粘贴 JSON 数组。支持 name、urlRule（或 url）和 enable 字段，最多保存 ${DICT_RULE_LIMIT} 个词典。`}
          modifiers={[...rawTextModifiers, lineLimit({ min: 4, max: 10 }), disabled(busy)]}
        />
      </DictForm>
    </BottomSheet>
  );
}
