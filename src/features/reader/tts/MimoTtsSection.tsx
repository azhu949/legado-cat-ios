import {
  Button,
  HStack,
  Image,
  Menu,
  Picker,
  ProgressView,
  Section,
  SecureField,
  Spacer,
  Text,
  VStack,
  useNativeState,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  autocorrectionDisabled,
  buttonStyle,
  disabled,
  fixedSize,
  font,
  foregroundStyle,
  frame,
  menuIndicator,
  pickerStyle,
  tag,
  textInputAutocapitalization,
} from '@expo/ui/swift-ui/modifiers';
import { useState } from 'react';
import { Alert, Keyboard, Linking, useWindowDimensions } from 'react-native';

import { useReaderSettingsStore } from '@/stores/readerSettingsStore';
import { normalizeMimoKey, retryMimoKeyRead, saveMimoKey, useMimoKeyStatus } from './mimoKey';
import { MIMO_VOICES } from './mimoVoices';
import { useTtsFormStyles } from './useTtsFormStyles';
import { useVoicePreview } from './useVoicePreview';

const PREVIEW_OWNER = 'mimo-tts-preview';
const MIMO_KEYS_URL = 'https://mimo.mi.com/platform/console/api-keys';
const PREVIEW_ACTIONS = {
  idle: { label: '试听', systemImage: 'speaker.wave.2' },
  loading: { label: '取消合成', systemImage: 'xmark.circle' },
  playing: { label: '停止试听', systemImage: 'stop.fill' },
} as const;

function openMimoKeys() {
  Keyboard.dismiss();
  void Linking.openURL(MIMO_KEYS_URL).catch(() => {
    Alert.alert(
      '无法打开小米 MiMo 官网',
      '请用浏览器访问 mimo.mi.com，登录后在控制台创建 API Key。',
    );
  });
}

export function MimoTtsSection() {
  const { theme, colors, row, heading, caption } = useTtsFormStyles();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 320 * fontScale;
  const ActionStack = stacked ? VStack : HStack;
  const action = [
    buttonStyle('borderless'),
    frame({ minWidth: theme.layout.minTouchTarget, minHeight: theme.layout.minTouchTarget }),
  ];
  const primaryAction = [...action, font({ textStyle: 'headline' })];
  const voice = useReaderSettingsStore((state) => state.mimoVoiceId);
  const setVoice = useReaderSettingsStore((state) => state.setMimoVoiceId);
  const selected = useReaderSettingsStore((state) => state.speechEngine === 'mimo');
  const setEngine = useReaderSettingsStore((state) => state.setSpeechEngine);
  const { status } = useMimoKeyStatus();
  const saved = status === 'saved';
  const draft = useNativeState('');
  const [hasDraft, setHasDraft] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [saving, setSaving] = useState(false);
  const editing = !saved || replacing || hasDraft;
  const { preview, listen: playSample, stop: stopPreview } = useVoicePreview(PREVIEW_OWNER);
  const previewing = preview !== null;

  const listen = () => {
    if (previewing) return;
    Keyboard.dismiss();
    try {
      const input = draft.get().trim();
      void playSample({
        engine: 'mimo',
        id: voice,
        draftKey: input ? normalizeMimoKey(input) : undefined,
      });
    } catch (error) {
      Alert.alert('试听失败', error instanceof Error ? error.message : '请检查 API Key。');
    }
  };

  const clearDraft = () => {
    draft.set('');
    setHasDraft(false);
    setReplacing(false);
  };

  const updateKey = async (value: string | null) => {
    Keyboard.dismiss();
    setSaving(true);
    try {
      await saveMimoKey(value);
      clearDraft();
      if (value !== null) setEngine('mimo');
    } catch (error) {
      Alert.alert('无法更新密钥', error instanceof Error ? error.message : '请重试。');
    } finally {
      setSaving(false);
    }
  };

  const removeKey = () =>
    Alert.alert('删除小米 MiMo 密钥', '删除后需要重新填写 API Key 才能使用小米 MiMo。', [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: () => void updateKey(null) },
    ]);

  return (
    <Section
      header={heading('小米 MiMo')}
      footer={caption(
        (saved ? '' : '登录小米官网，创建并复制以 sk- 开头的按量付费密钥。\n') +
          '密钥仅存于本机钥匙串。试听示例和朗读正文会发送给小米，可能产生费用。',
      )}
      modifiers={[disabled(saving || status === 'loading')]}
    >
      {editing ? (
        <HStack spacing={theme.spacing.sm} modifiers={[...row, disabled(previewing)]}>
          {stacked ? null : <Image systemName="key" color={colors.accent} />}
          <SecureField
            text={draft}
            onTextChange={(text) => setHasDraft(Boolean(text.trim()))}
            modifiers={[
              foregroundStyle(colors.label),
              accessibilityLabel('小米 MiMo API Key'),
              textInputAutocapitalization('never'),
              autocorrectionDisabled(),
            ]}
          >
            <SecureField.Placeholder>
              <Text modifiers={[foregroundStyle(colors.tertiaryLabel)]}>
                {saved ? '粘贴新密钥' : '粘贴 API Key'}
              </Text>
            </SecureField.Placeholder>
          </SecureField>
          {saved ? (
            <Button
              label="取消"
              onPress={() => {
                Keyboard.dismiss();
                clearDraft();
              }}
              modifiers={[...action, fixedSize(), accessibilityLabel('取消更换密钥')]}
            />
          ) : (
            <Button
              label="获取"
              systemImage={stacked ? undefined : 'arrow.up.right'}
              onPress={openMimoKeys}
              modifiers={[...action, fixedSize(), accessibilityLabel('去小米官网获取 API Key')]}
            />
          )}
        </HStack>
      ) : (
        <Menu
          label={
            <HStack spacing={theme.spacing.sm}>
              {stacked ? null : <Image systemName="key" color={colors.accent} />}
              <Text modifiers={[foregroundStyle(colors.label)]}>API Key 已保存</Text>
              <Spacer />
              <Text modifiers={[fixedSize()]}>管理</Text>
              <Image systemName="chevron.down" size={12} color={colors.accent} />
            </HStack>
          }
          modifiers={[...row, menuIndicator('hidden'), disabled(previewing)]}
        >
          <Button label="更换 API Key" systemImage="pencil" onPress={() => setReplacing(true)} />
          <Button label="去官网获取 API Key" systemImage="arrow.up.right" onPress={openMimoKeys} />
          <Button label="删除 API Key" systemImage="trash" role="destructive" onPress={removeKey} />
        </Menu>
      )}
      {status === 'error' ? (
        <Button
          label="无法读取密钥，解锁后点此重试"
          onPress={retryMimoKeyRead}
          modifiers={[...row, disabled(previewing)]}
        />
      ) : null}
      <Picker
        label="音色"
        systemImage={stacked ? undefined : 'waveform'}
        selection={voice}
        onSelectionChange={setVoice}
        modifiers={[
          ...row,
          foregroundStyle(colors.label),
          pickerStyle('menu'),
          disabled(previewing),
        ]}
      >
        {MIMO_VOICES.map(({ id, name }) => (
          <Text key={id} modifiers={[tag(id)]}>
            {name}
          </Text>
        ))}
      </Picker>
      {saving || status === 'loading' ? (
        <ProgressView modifiers={row}>
          {caption(saving ? '正在更新密钥' : '正在读取密钥')}
        </ProgressView>
      ) : (
        <ActionStack spacing={theme.spacing.sm} modifiers={row}>
          <Button
            {...PREVIEW_ACTIONS[preview?.status ?? 'idle']}
            onPress={previewing ? stopPreview : listen}
            modifiers={[...action, disabled(!previewing && editing && !hasDraft)]}
          />
          {stacked ? null : <Spacer />}
          {editing ? (
            <Button
              label="保存并使用"
              onPress={() => updateKey(draft.get())}
              modifiers={[...primaryAction, disabled(previewing || !hasDraft)]}
            />
          ) : selected ? (
            <HStack spacing={theme.spacing.xs}>
              <Image systemName="checkmark" color={colors.accent} />
              <Text modifiers={[foregroundStyle(colors.accent)]}>使用中</Text>
            </HStack>
          ) : (
            <Button
              label="使用 MiMo"
              onPress={() => setEngine('mimo')}
              modifiers={[...primaryAction, disabled(previewing)]}
            />
          )}
        </ActionStack>
      )}
    </Section>
  );
}
