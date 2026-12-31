import {
  Form,
  Host,
  HStack,
  Picker,
  ProgressView,
  Section,
  Spacer,
  Stepper,
  Text,
  TextField,
  useNativeState,
  VStack,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  autocorrectionDisabled,
  background,
  disabled,
  fixedSize,
  font,
  foregroundStyle,
  frame,
  glassEffect,
  keyboardType,
  labelsHidden,
  lineLimit,
  listRowBackground,
  listRowInsets,
  listRowSeparatorTint,
  multilineTextAlignment,
  pickerStyle,
  scrollContentBackground,
  scrollDismissesKeyboard,
  shapes,
  tag,
  textInputAutocapitalization,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, usePreventRemove } from 'expo-router';
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Alert, Keyboard, useWindowDimensions } from 'react-native';

import {
  NETWORK_CONCURRENCY_DEFAULT,
  NETWORK_CONCURRENCY_MAX,
  NETWORK_CONCURRENCY_MIN,
  NETWORK_DEFAULT_USER_AGENT,
  NETWORK_TIMEOUT_DEFAULT_SECONDS,
  NETWORK_TIMEOUT_MAX_SECONDS,
  NETWORK_TIMEOUT_MIN_SECONDS,
  type NetworkSettings,
} from '@/services/networkSettings';
import { useAppStore } from '@/stores/appStore';
import { useNetworkSettingsStore } from '@/stores/networkSettingsStore';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';
import { getErrorMessage } from '@/utils/errors';

/**
 * 网络设置。
 *
 * 只提供能在 JS 网络层真正生效的项：全局 User-Agent、请求超时与多书源搜索并发。
 * 全局代理、自定义 Hosts 与忽略证书错误改的是系统网络栈，当前客户端无法在应用内
 * 生效，因此只列出说明，不给开关，避免看起来已开启却不起作用。
 */

const USER_AGENT_PRESETS = [
  { tab: '默认', hint: '跟随应用内置的安卓 Chrome 版本。', value: '' },
  { tab: '安卓', hint: '使用当前版本的安卓 Chrome 标识。', value: NETWORK_DEFAULT_USER_AGENT },
  {
    tab: 'iOS',
    hint: '使用 iPhone Safari 标识。',
    value:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  },
  {
    tab: '桌面',
    hint: '使用桌面 Chrome 标识。',
    value:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  },
] as const;

type UserAgentTab = (typeof USER_AGENT_PRESETS)[number]['tab'] | '自定义';

function userAgentTab(value: string): UserAgentTab {
  const ua = value.trim();
  return USER_AGENT_PRESETS.find((item) => item.value === ua)?.tab ?? '自定义';
}

export default function NetworkSettingsScreen() {
  return (
    <MainPageTheme accentOnFill>
      <NetworkSettingsContent />
    </MainPageTheme>
  );
}

function NetworkSettingsContent() {
  const theme = useAppTheme();
  const { colors } = theme;
  const ready = useAppStore((state) => state.bootstrapStatus === 'ready');
  const loaded = useNetworkSettingsStore((state) => state.loaded);
  const settings = useNetworkSettingsStore((state) => state.settings);
  const load = useNetworkSettingsStore((state) => state.load);

  // 正常启动已预热。备份恢复中途失败时，进入页面仍可重新读取配置。
  useEffect(() => {
    if (ready && !loaded) void load();
  }, [ready, loaded, load]);

  if (loaded) return <NetworkForm settings={settings} />;

  return (
    <>
      <Stack.Screen options={mainPageStackOptions(theme)} />
      <Host
        style={{ flex: 1, backgroundColor: colors.background }}
        colorScheme={theme.scheme}
        seedColor={colors.accent}
      >
        <ProgressView modifiers={[tint(colors.accent)]}>
          <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>正在读取网络设置</Text>
        </ProgressView>
      </Host>
    </>
  );
}

// 输入时保留原始文本，允许清空后重填。加减按钮和保存状态只使用范围内的整数。
function useNumberDraft(initial: number, min: number, max: number) {
  const text = useNativeState(String(initial));
  const [value, setValue] = useState<number | null>(initial);

  function parse(input: string) {
    const trimmed = input.trim();
    const number = /^\d+$/.test(trimmed) ? Number(trimmed) : NaN;
    return number >= min && number <= max ? number : null;
  }

  function replace(next: number) {
    text.set(String(next));
    setValue(next);
  }

  return {
    text,
    value,
    min,
    max,
    replace,
    onTextChange: (input: string) => setValue(parse(input)),
    read: () => parse(text.get()),
  };
}

interface NumberRowProps {
  title: string;
  unit: string;
  hint: string;
  draft: ReturnType<typeof useNumberDraft>;
}

function NumberRow({ title, unit, hint, draft }: NumberRowProps) {
  const { colors, spacing, layout, radius } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 350 * fontScale;
  const fieldWidth = Math.max(layout.minTouchTarget, Math.ceil(36 * fontScale) + spacing.md);
  const label = <Text modifiers={[foregroundStyle(colors.label)]}>{title}</Text>;
  const invalid = draft.value === null;

  return (
    <VStack
      alignment="leading"
      spacing={spacing.xs}
      modifiers={[listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)]}
    >
      {stacked ? label : null}
      <HStack spacing={spacing.sm}>
        {stacked ? null : label}
        {stacked ? null : <Spacer minLength={0} />}
        <TextField
          text={draft.text}
          onTextChange={draft.onTextChange}
          modifiers={[
            accessibilityLabel(`${title}（${unit}）`),
            keyboardType('ascii-capable-number-pad'),
            multilineTextAlignment('center'),
            font({ textStyle: 'headline' }),
            foregroundStyle(colors.accent),
            frame({ width: fieldWidth }),
            frame({ minHeight: layout.minTouchTarget }),
            background(colors.background, shapes.roundedRectangle({ cornerRadius: radius.sm })),
          ]}
        />
        <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>{unit}</Text>
        {stacked ? <Spacer minLength={0} /> : null}
        <Stepper
          label={title}
          value={draft.value ?? draft.min}
          min={draft.min}
          max={draft.max}
          onValueChange={draft.replace}
          modifiers={[labelsHidden(), fixedSize(), disabled(invalid), accessibilityLabel(title)]}
        />
      </HStack>
      <Text
        modifiers={[
          font({ textStyle: 'footnote' }),
          foregroundStyle(invalid ? colors.danger : colors.secondaryLabel),
          fixedSize({ horizontal: false, vertical: true }),
        ]}
      >
        {invalid
          ? `请输入 ${draft.min}–${draft.max} 之间的整数`
          : `${draft.min}–${draft.max} ${unit}，${hint}`}
      </Text>
    </VStack>
  );
}

interface UserAgentDraft {
  read: () => string;
  didSave: (value: string) => void;
}

interface UserAgentSectionProps {
  ref: Ref<UserAgentDraft>;
  value: string;
  onChanged: (changed: boolean) => void;
}

type CustomText = ReturnType<typeof useNativeState<string>>;

// 切到自定义时用草稿直接初始化原生值，避免异步 set 与立即保存或清空发生竞争。
function CustomUserAgentField({
  ref,
  initialValue,
  onTextChange,
}: {
  ref: Ref<CustomText>;
  initialValue: string;
  onTextChange: (text: string) => void;
}) {
  const { colors } = useAppTheme();
  const text = useNativeState(initialValue);
  useImperativeHandle(ref, () => text, [text]);

  return (
    <TextField
      text={text}
      axis="vertical"
      onTextChange={onTextChange}
      modifiers={[
        listRowBackground(colors.fill),
        listRowSeparatorTint(colors.separator),
        accessibilityLabel('自定义 User-Agent'),
        foregroundStyle(colors.label),
        font({ textStyle: 'subheadline' }),
        textInputAutocapitalization('never'),
        autocorrectionDisabled(),
        lineLimit({ min: 2, max: 5 }),
      ]}
    >
      <TextField.Placeholder>
        <Text modifiers={[foregroundStyle(colors.tertiaryLabel)]}>输入或粘贴自定义 User-Agent</Text>
      </TextField.Placeholder>
    </TextField>
  );
}

// 分段选择和输入留在本区，只有未保存状态变化才需要更新导航栏。
function UserAgentSection({ ref, value, onChanged }: UserAgentSectionProps) {
  const { colors, spacing } = useAppTheme();
  const [uaTab, setUaTab] = useState(() => userAgentTab(value));
  const preset = USER_AGENT_PRESETS.find((item) => item.tab === uaTab);
  const customText = useRef<CustomText>(null);
  // null 表示尚未使用过自定义，空字符串则是用户主动清空的草稿。
  const [customDraft, setCustomDraft] = useState<string | null>(preset ? null : value);

  useImperativeHandle(
    ref,
    () => ({
      read: () => preset?.value ?? customText.current?.get() ?? customDraft ?? '',
      didSave(saved) {
        if (!preset) {
          setCustomDraft(saved);
          customText.current?.set(saved);
          setUaTab(userAgentTab(saved));
        }
      },
    }),
    [customDraft, preset],
  );

  function selectUserAgent(tab: UserAgentTab) {
    if (tab === uaTab) return;
    if (Keyboard.isVisible()) Keyboard.dismiss();
    const nextValue = USER_AGENT_PRESETS.find((item) => item.tab === tab)?.value;
    if (nextValue === undefined) {
      const draft = customDraft ?? preset?.value ?? '';
      setCustomDraft(draft);
      onChanged(draft !== value);
    } else {
      // 切走前抓取原生输入，最后一次 onTextChange 可能还在路上。
      if (customText.current) setCustomDraft(customText.current.get());
      onChanged(nextValue !== value);
    }
    setUaTab(tab);
  }

  return (
    <Section
      header={<Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>User-Agent</Text>}
      footer={
        <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>
          {preset?.hint ?? '留空使用内置安卓 Chrome。'}
          {'书源指定的 User-Agent 优先。\n\n暂不支持全局代理、自定义 Hosts 和忽略证书错误。'}
        </Text>
      }
    >
      <Picker
        label="User-Agent 预设"
        selection={uaTab}
        onSelectionChange={selectUserAgent}
        modifiers={[
          pickerStyle('segmented'),
          labelsHidden(),
          glassEffect({ shape: 'capsule', glass: { variant: 'regular' } }),
          listRowInsets({ leading: spacing.sm, trailing: spacing.sm }),
          listRowBackground(colors.fill),
          listRowSeparatorTint(colors.separator),
        ]}
      >
        {USER_AGENT_PRESETS.map((item) => (
          <Text key={item.tab} modifiers={[tag(item.tab)]}>
            {item.tab}
          </Text>
        ))}
        <Text modifiers={[tag('自定义')]}>自定义</Text>
      </Picker>
      {uaTab === '自定义' ? (
        <CustomUserAgentField
          ref={customText}
          initialValue={customDraft ?? ''}
          onTextChange={(text) => onChanged(text !== value)}
        />
      ) : null}
    </Section>
  );
}

function NetworkForm({ settings }: { settings: NetworkSettings }) {
  const theme = useAppTheme();
  const { colors, scheme } = theme;
  const save = useNetworkSettingsStore((state) => state.save);
  const timeout = useNumberDraft(
    settings.requestTimeoutSeconds,
    NETWORK_TIMEOUT_MIN_SECONDS,
    NETWORK_TIMEOUT_MAX_SECONDS,
  );
  const concurrency = useNumberDraft(
    settings.searchConcurrency,
    NETWORK_CONCURRENCY_MIN,
    NETWORK_CONCURRENCY_MAX,
  );
  const userAgent = useRef<UserAgentDraft>(null);
  const [userAgentChanged, setUserAgentChanged] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'leaving'>('idle');
  const pendingLeave = useRef<(() => void) | null>(null);
  const saving = status === 'saving';
  const changed =
    timeout.value !== settings.requestTimeoutSeconds ||
    concurrency.value !== settings.searchConcurrency ||
    userAgentChanged;
  const valid = timeout.value !== null && concurrency.value !== null;
  const canSave = changed && valid && !saving && status !== 'leaving';
  const preventLeave = status !== 'leaving' && (changed || saving);

  function leave() {
    setStatus('leaving');
    pendingLeave.current?.();
  }

  async function handleSave() {
    const agent = userAgent.current;
    if (!canSave || !agent) return;
    // 原生输入回调可能尚未送达，提交前直接读取并校验最新值。
    const requestTimeoutSeconds = timeout.read();
    const searchConcurrency = concurrency.read();
    if (requestTimeoutSeconds === null || searchConcurrency === null) {
      pendingLeave.current = null;
      return;
    }

    Keyboard.dismiss();
    setStatus('saving');
    try {
      const saved = await save({
        userAgent: agent.read(),
        requestTimeoutSeconds,
        searchConcurrency,
      });
      agent.didSave(saved.userAgent);
      setUserAgentChanged(false);
      timeout.replace(saved.requestTimeoutSeconds);
      concurrency.replace(saved.searchConcurrency);
    } catch (error) {
      pendingLeave.current = null;
      setStatus('idle');
      Alert.alert('保存失败', getErrorMessage(error));
      return;
    }
    if (pendingLeave.current) leave();
    else setStatus('saved');
  }

  // 侧滑和导航栏按钮都走原生返回，只在确认离开后重放这次导航。
  usePreventRemove(preventLeave, ({ repeat }) => {
    if (pendingLeave.current) return;
    pendingLeave.current = repeat;
    // 已点过保存时只排队一次，写入成功后再返回。
    if (saving) return;

    const invalidFields = [
      timeout.value === null && '请求超时',
      concurrency.value === null && '搜索并发',
    ].filter(Boolean);
    Alert.alert(
      valid ? '保存网络设置？' : '暂时无法保存',
      valid ? '返回前要保存本次修改吗？' : `请先修正${invalidFields.join('和')}，或放弃本次修改。`,
      [
        {
          text: '继续编辑',
          style: 'cancel',
          onPress: () => {
            pendingLeave.current = null;
          },
        },
        { text: '不保存', style: 'destructive', onPress: leave },
        ...(valid ? [{ text: '保存并返回', onPress: () => void handleSave() }] : []),
      ],
    );
  });

  return (
    <>
      <Stack.Screen options={mainPageStackOptions(theme)} />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          tintColor={colors.accent}
          disabled={!canSave}
          onPress={() => void handleSave()}
        >
          {saving ? '保存中' : status === 'saved' && !changed ? '已保存' : '保存'}
        </Stack.Toolbar.Button>
      </Stack.Toolbar>

      <Host
        style={{ flex: 1, backgroundColor: colors.background }}
        colorScheme={scheme}
        seedColor={colors.accent}
      >
        <Form
          modifiers={[
            scrollContentBackground('hidden'),
            tint(colors.accent),
            scrollDismissesKeyboard('interactively'),
            disabled(saving),
          ]}
        >
          <Section
            footer={
              <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>
                保存后从下一次请求开始生效。
              </Text>
            }
          >
            <NumberRow
              title="请求超时"
              unit="秒"
              draft={timeout}
              hint={`默认 ${NETWORK_TIMEOUT_DEFAULT_SECONDS} 秒。书源指定的超时优先。`}
            />
            <NumberRow
              title="搜索并发"
              unit="个"
              draft={concurrency}
              hint={`默认 ${NETWORK_CONCURRENCY_DEFAULT} 个书源。并发过高可能触发限流。`}
            />
          </Section>

          <UserAgentSection
            ref={userAgent}
            value={settings.userAgent}
            onChanged={setUserAgentChanged}
          />
        </Form>
      </Host>
    </>
  );
}
