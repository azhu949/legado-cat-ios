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
  disabled,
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
import { useRef, useState, type ReactNode } from 'react';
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
  const theme = useAppTheme();
  return (
    <NavigationStack
      modifiers={[
        preferredColorScheme(theme.scheme),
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

interface DictRuleEditorProps {
  rule: DictRule | null;
  onClose: () => void;
  onSave: (draft: DictRuleDraft) => void;
  onDelete: () => void;
}

export function DictRuleEditor({ rule, onClose, onSave, onDelete }: DictRuleEditorProps) {
  const theme = useAppTheme();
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
      <Section title="词典名称">
        <TextField
          text={name}
          placeholder="例如：百科"
          modifiers={[accessibilityLabel('词典名称')]}
        />
      </Section>
      <Section
        title="查询地址"
        footer={
          invalidUrl ? (
            <Text modifiers={[foregroundStyle(theme.colors.danger)]}>
              地址必须以 http:// 或 https:// 开头，并包含 %s
            </Text>
          ) : (
            <Text>用 %s 表示关键词位置。查询时，选中的文字会经过 URL 编码后替换 %s。</Text>
          )
        }
      >
        <TextField
          text={url}
          axis="vertical"
          placeholder="https://example.com/search?q=%s"
          onTextChange={(value) => setInvalidUrl(!!value.trim() && !isValidDictUrlRule(value))}
          modifiers={[
            ...rawTextModifiers,
            keyboardType('url'),
            lineLimit({ min: 2, max: 6 }),
            accessibilityLabel('查询地址'),
          ]}
        />
      </Section>
      {rule ? (
        <Section>
          <Button label="删除词典" systemImage="trash" role="destructive" onPress={onDelete} />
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
        <Section
          title="规则地址或 JSON"
          footer={
            <Text>{`输入 HTTP 或 HTTPS 地址，或粘贴 JSON 数组。支持 name、urlRule（或 url）和 enable 字段，最多保存 ${DICT_RULE_LIMIT} 个词典。`}</Text>
          }
        >
          <TextField
            text={input}
            axis="vertical"
            placeholder="https://example.com/dict-rules.json 或粘贴 JSON"
            modifiers={[
              ...rawTextModifiers,
              lineLimit({ min: 4, max: 10 }),
              disabled(busy),
              accessibilityLabel('规则地址或 JSON'),
            ]}
          />
        </Section>
      </DictForm>
    </BottomSheet>
  );
}
