import {
  Button,
  Form,
  Host,
  Menu,
  ProgressView,
  Section,
  Text,
  TextField,
  useNativeState,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  autocorrectionDisabled,
  disabled,
  keyboardType,
  lineLimit,
  scrollDismissesKeyboard,
  textInputAutocapitalization,
} from '@expo/ui/swift-ui/modifiers';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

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
import { getErrorMessage } from '@/utils/errors';

/**
 * 网络设置。
 *
 * 只提供能在 JS 网络层真正生效的项：全局 User-Agent、请求超时与多书源搜索并发。
 * 全局代理、自定义 Hosts 与忽略证书错误改的是系统网络栈，当前客户端无法在应用内
 * 生效，因此只列出说明，不给开关，避免看起来已开启却不起作用。
 */

const USER_AGENT_PRESETS: readonly { label: string; value: string }[] = [
  { label: '安卓 Chrome', value: NETWORK_DEFAULT_USER_AGENT },
  {
    label: 'iPhone Safari',
    value:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  },
  {
    label: '桌面 Chrome',
    value:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  },
];

export default function NetworkSettingsScreen() {
  const theme = useAppTheme();
  const ready = useAppStore((state) => state.bootstrapStatus === 'ready');
  const loaded = useNetworkSettingsStore((state) => state.loaded);
  const settings = useNetworkSettingsStore((state) => state.settings);
  const load = useNetworkSettingsStore((state) => state.load);

  // 正常启动已预热。备份恢复中途失败时，进入页面仍可重新读取配置。
  useEffect(() => {
    if (ready && !loaded) void load();
  }, [ready, loaded, load]);

  return (
    <Host style={{ flex: 1 }} colorScheme={theme.scheme} seedColor={theme.colors.accent}>
      {loaded ? (
        <NetworkForm settings={settings} />
      ) : (
        <ProgressView>
          <Text>正在读取网络设置</Text>
        </ProgressView>
      )}
    </Host>
  );
}

function NetworkForm({ settings }: { settings: NetworkSettings }) {
  const save = useNetworkSettingsStore((state) => state.save);
  const userAgent = useNativeState(settings.userAgent);
  const timeoutText = useNativeState(String(settings.requestTimeoutSeconds));
  const concurrencyText = useNativeState(String(settings.searchConcurrency));
  const [preset, setPreset] = useState(() => presetName(settings.userAgent));
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');

  const clearStatus = () => setStatus('');
  const changeUserAgent = (value: string) => {
    setPreset(presetName(value));
    clearStatus();
  };
  const applyPreset = (value: string) => {
    userAgent.set(value);
    changeUserAgent(value);
  };

  const handleSave = async () => {
    if (saving) return;

    const timeoutSeconds = positiveInteger(timeoutText.get());
    if (
      timeoutSeconds < NETWORK_TIMEOUT_MIN_SECONDS ||
      timeoutSeconds > NETWORK_TIMEOUT_MAX_SECONDS
    ) {
      Alert.alert(
        '请求超时',
        `请填写 ${NETWORK_TIMEOUT_MIN_SECONDS} 到 ${NETWORK_TIMEOUT_MAX_SECONDS} 之间的整数秒数`,
      );
      return;
    }

    const searchConcurrency = positiveInteger(concurrencyText.get());
    if (
      searchConcurrency < NETWORK_CONCURRENCY_MIN ||
      searchConcurrency > NETWORK_CONCURRENCY_MAX
    ) {
      Alert.alert(
        '搜索并发数',
        `请填写 ${NETWORK_CONCURRENCY_MIN} 到 ${NETWORK_CONCURRENCY_MAX} 之间的整数`,
      );
      return;
    }

    clearStatus();
    setSaving(true);
    try {
      const saved = await save({
        userAgent: userAgent.get(),
        requestTimeoutSeconds: timeoutSeconds,
        searchConcurrency,
      });
      userAgent.set(saved.userAgent);
      setPreset(presetName(saved.userAgent));
      timeoutText.set(String(saved.requestTimeoutSeconds));
      concurrencyText.set(String(saved.searchConcurrency));
      setStatus('已保存，下一次请求开始生效');
    } catch (error) {
      Alert.alert('保存失败', getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Form modifiers={[scrollDismissesKeyboard('interactively'), disabled(saving)]}>
      <Section
        title="User-Agent"
        footer={
          <Text>留空使用内置的安卓 Chrome UA。书源、目录和正文请求优先使用书源指定的 UA。</Text>
        }
      >
        <TextField
          text={userAgent}
          axis="vertical"
          placeholder={NETWORK_DEFAULT_USER_AGENT}
          onTextChange={changeUserAgent}
          modifiers={[
            accessibilityLabel('User-Agent'),
            textInputAutocapitalization('never'),
            autocorrectionDisabled(),
            lineLimit({ min: 2, max: 6 }),
          ]}
        />
        <Menu label={`预设 · ${preset}`} systemImage="list.bullet">
          {USER_AGENT_PRESETS.map(({ label, value }) => (
            <Button
              key={label}
              label={label}
              systemImage={preset === label ? 'checkmark' : undefined}
              onPress={() => applyPreset(value)}
            />
          ))}
          <Button
            label="恢复默认"
            systemImage="arrow.counterclockwise"
            onPress={() => applyPreset('')}
          />
        </Menu>
      </Section>
      <Section
        title="请求超时（秒）"
        footer={
          <Text>{`${NETWORK_TIMEOUT_MIN_SECONDS}–${NETWORK_TIMEOUT_MAX_SECONDS} 秒，默认 ${NETWORK_TIMEOUT_DEFAULT_SECONDS} 秒。书源规则自带的超时优先。`}</Text>
        }
      >
        <TextField
          text={timeoutText}
          placeholder={String(NETWORK_TIMEOUT_DEFAULT_SECONDS)}
          onTextChange={clearStatus}
          modifiers={[
            keyboardType('ascii-capable-number-pad'),
            accessibilityLabel('请求超时（秒）'),
          ]}
        />
      </Section>
      <Section
        title="搜索并发数"
        footer={
          <Text>{`同时请求 ${NETWORK_CONCURRENCY_MIN}–${NETWORK_CONCURRENCY_MAX} 个书源，默认 ${NETWORK_CONCURRENCY_DEFAULT} 个。并发越高，越容易被站点限流。`}</Text>
        }
      >
        <TextField
          text={concurrencyText}
          placeholder={String(NETWORK_CONCURRENCY_DEFAULT)}
          onTextChange={clearStatus}
          modifiers={[keyboardType('ascii-capable-number-pad'), accessibilityLabel('搜索并发数')]}
        />
      </Section>
      <Section
        footer={
          <Text>
            {status ||
              `当前超时 ${settings.requestTimeoutSeconds} 秒 · 并发 ${settings.searchConcurrency}`}
            {'\n当前网络层不支持全局代理、自定义 Hosts 和忽略证书错误。'}
          </Text>
        }
      >
        {saving ? (
          <ProgressView>
            <Text>正在保存</Text>
          </ProgressView>
        ) : (
          <Button label="保存" systemImage="checkmark" onPress={() => void handleSave()} />
        )}
      </Section>
    </Form>
  );
}

function presetName(value: string) {
  const ua = value.trim();
  if (!ua) return '默认';
  return USER_AGENT_PRESETS.find((item) => item.value === ua)?.label ?? '自定义';
}

function positiveInteger(text: string) {
  const value = text.trim();
  return /^\d+$/.test(value) ? Number(value) : 0;
}
