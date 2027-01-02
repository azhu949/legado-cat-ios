import {
  BottomSheet,
  Button,
  Form,
  LabeledContent,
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
  dictUrlRuleError,
  fetchDictRulesFromUrl,
  parseImportedDictRules,
  planDictImport,
  type DictImportPlan,
  type DictRule,
  type DictRuleDraft,
} from '@/services/dictRules';
import { useDictRulesStore } from '@/stores/dictRulesStore';
import { useAppTheme } from '@/theme';
import { getErrorMessage } from '@/utils/errors';
import type { DictTrialDraft } from './useDictRulesScreen';

interface DictFormProps {
  title: string;
  action: string;
  onSubmit: () => void;
  onClose: () => void;
  busyLabel?: string;
  children: ReactNode;
}

function DictForm({ title, action, onSubmit, onClose, busyLabel, children }: DictFormProps) {
  const { colors, scheme } = useAppTheme();
  const busy = !!busyLabel;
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
            {busyLabel ? (
              <ProgressView modifiers={[accessibilityLabel(busyLabel)]} />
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
  trialDraft: DictTrialDraft | null;
  onTrial: (draft: DictTrialDraft) => void;
  saving: boolean;
  onClose: () => void;
  onSave: (draft: DictRuleDraft) => void;
  onDelete: () => void;
}

export function DictRuleEditor({
  rule,
  trialDraft,
  onTrial,
  saving,
  onClose,
  onSave,
  onDelete,
}: DictRuleEditorProps) {
  const { colors } = useAppTheme();
  const initial = trialDraft ?? rule;
  const name = useNativeState(initial?.name ?? '');
  const url = useNativeState(initial?.urlRule ?? '');
  const keyword = useNativeState(trialDraft?.keyword ?? '');
  const [urlError, setUrlError] = useState(() =>
    initial ? dictUrlRuleError(initial.urlRule) : undefined,
  );
  const readDraft = () => ({ name: name.get(), urlRule: url.get() });

  return (
    <DictForm
      title={rule ? '编辑词典' : '新建词典'}
      action={rule ? '保存' : '添加'}
      onClose={onClose}
      busyLabel={saving ? '正在保存' : undefined}
      onSubmit={() => onSave(readDraft())}
    >
      <DictField label="词典名称" text={name} placeholder="例如：百科" />
      <DictField
        label="查询地址"
        text={url}
        axis="vertical"
        placeholder="https://example.com/search?q=%s"
        hint="用 %s 表示关键词位置。查询时，选中的文字会经过 URL 编码后替换 %s。"
        error={urlError}
        onTextChange={(value) => setUrlError(dictUrlRuleError(value))}
        modifiers={[...rawTextModifiers, keyboardType('url'), lineLimit({ min: 2, max: 6 })]}
      />
      <Section
        header={<Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>试运行</Text>}
        footer={
          <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>
            用当前地址查询，关闭查询页后可继续编辑。试运行不会保存词典。
          </Text>
        }
      >
        <TextField
          text={keyword}
          placeholder="输入测试关键词"
          modifiers={[
            ...rawTextModifiers,
            listRowBackground(colors.fill),
            foregroundStyle(colors.label),
            accessibilityLabel('测试关键词'),
          ]}
        />
        <Button
          label="试查词典"
          systemImage="magnifyingglass"
          onPress={() => onTrial({ ...readDraft(), keyword: keyword.get() })}
          modifiers={[listRowBackground(colors.fill)]}
        />
      </Section>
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
}

function DictImportPreview({ plan, onEdit }: { plan: DictImportPlan; onEdit: () => void }) {
  const { colors } = useAppTheme();
  const row = [listRowBackground(colors.fill)];
  const count = (label: string, value: number) => (
    <LabeledContent label={label} modifiers={row}>
      <Text modifiers={[foregroundStyle(colors.label)]}>{`${value} 个`}</Text>
    </LabeledContent>
  );

  return (
    <Section
      footer={
        <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>
          {plan.additions.length
            ? `只导入可新增的词典。相同地址会跳过，最多保存 ${DICT_RULE_LIMIT} 个词典。`
            : '没有可新增的词典。请检查查询地址、%s 占位符和剩余名额。'}
        </Text>
      }
    >
      {count('可新增', plan.additions.length)}
      {count('地址重复', plan.duplicates)}
      {count('规则无效', plan.invalid)}
      {count('超出上限', plan.overLimit)}
      {plan.additions.length ? (
        <Button label="返回修改" systemImage="pencil" onPress={onEdit} modifiers={row} />
      ) : null}
    </Section>
  );
}

export function DictRuleImportSheet({
  isPresented,
  onIsPresentedChange,
}: DictRuleImportSheetProps) {
  const input = useNativeState('');
  const [plan, setPlan] = useState<DictImportPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const notice = useRef('');
  const close = () => onIsPresentedChange(false);
  const edit = () => setPlan(null);

  const submit = async () => {
    if (submitting.current || notice.current) return;
    if (plan && !plan.additions.length) {
      edit();
      return;
    }
    submitting.current = true;
    setBusy(true);
    try {
      if (!plan) {
        const raw = input.get().trim();
        if (!raw) throw new Error('请填写规则地址或粘贴规则 JSON。');
        const parsed = /^https?:\/\//i.test(raw)
          ? await fetchDictRulesFromUrl(raw)
          : parseImportedDictRules(raw);
        setPlan(planDictImport(parsed, useDictRulesStore.getState().rules));
        return;
      }

      await useDictRulesStore.getState().importRules(plan.additions);
      const skipped = plan.invalid + plan.duplicates + plan.overLimit;
      notice.current = `新增 ${plan.additions.length} 个词典，跳过 ${skipped} 个。`;
      close();
    } catch (error) {
      Alert.alert(plan ? '导入失败' : '无法预览', getErrorMessage(error));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  // 等系统弹层完全关闭再显示结果，取消或导入失败时保留输入。
  const onDismiss = () => {
    setPlan(null);
    if (notice.current) {
      const message = notice.current;
      notice.current = '';
      input.set('');
      Alert.alert('导入完成', message);
    }
  };

  return (
    <BottomSheet
      isPresented={isPresented}
      onIsPresentedChange={onIsPresentedChange}
      onDismiss={onDismiss}
    >
      <DictForm
        title={plan ? '导入预览' : '导入词典'}
        action={!plan ? '预览' : plan.additions.length ? '确认导入' : '返回修改'}
        onClose={close}
        onSubmit={submit}
        busyLabel={busy ? (plan ? '正在导入' : '正在读取规则') : undefined}
      >
        {plan ? (
          <DictImportPreview plan={plan} onEdit={edit} />
        ) : (
          <DictField
            label="规则地址或 JSON"
            text={input}
            axis="vertical"
            placeholder="https://example.com/dict-rules.json 或粘贴 JSON"
            hint={`输入 HTTP 或 HTTPS 地址，或粘贴 JSON 数组。支持 name、urlRule（或 url）和 enable 字段，最多保存 ${DICT_RULE_LIMIT} 个词典。`}
            modifiers={[...rawTextModifiers, lineLimit({ min: 4, max: 10 })]}
          />
        )}
      </DictForm>
    </BottomSheet>
  );
}
