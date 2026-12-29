import {
  Button,
  Picker,
  ProgressView,
  Section,
  SecureField,
  Text,
  useNativeState,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  autocorrectionDisabled,
  disabled,
  pickerStyle,
  tag,
  textInputAutocapitalization,
} from '@expo/ui/swift-ui/modifiers';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, Linking } from 'react-native';

import { useReaderSettingsStore } from '@/stores/readerSettingsStore';
import { holdBackgroundAudioMode, releaseBackgroundAudioMode } from '../audioSession';
import { normalizeMimoKey, retryMimoKeyRead, saveMimoKey, useMimoKeyStatus } from './mimoKey';
import { requestMimoTtsAudio } from './mimoTts';
import { MIMO_VOICES } from './mimoVoices';
import { useAudioInterruption } from './useSpeechMedia';

const PREVIEW_OWNER = 'mimo-tts-preview';
const MIMO_KEYS_URL = 'https://mimo.mi.com/platform/console/api-keys';

interface Preview {
  controller: AbortController;
  player?: AudioPlayer;
  subscription?: { remove: () => void };
}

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
  const voice = useReaderSettingsStore((state) => state.mimoVoiceId);
  const setVoice = useReaderSettingsStore((state) => state.setMimoVoiceId);
  const selected = useReaderSettingsStore((state) => state.speechEngine === 'mimo');
  const setEngine = useReaderSettingsStore((state) => state.setSpeechEngine);
  const { status } = useMimoKeyStatus();
  const saved = status === 'saved';
  const draft = useNativeState('');
  const [hasDraft, setHasDraft] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewState, setPreviewState] = useState<'loading' | 'playing' | null>(null);
  const previewing = previewState !== null;
  const preview = useRef<Preview | null>(null);

  const disposePreview = useCallback(() => {
    const current = preview.current;
    if (!current) return;
    preview.current = null;
    current.controller.abort();
    current.subscription?.remove();
    try {
      current.player?.pause();
      current.player?.remove();
    } finally {
      releaseBackgroundAudioMode(PREVIEW_OWNER);
    }
  }, []);
  const stopPreview = useCallback(() => {
    setPreviewState(null);
    disposePreview();
  }, [disposePreview]);

  useEffect(() => disposePreview, [disposePreview]);
  useAudioInterruption(previewing, stopPreview);

  const listen = async () => {
    if (preview.current) return;
    Keyboard.dismiss();
    const session: Preview = { controller: new AbortController() };
    preview.current = session;
    setPreviewState('loading');
    try {
      const input = draft.get().trim();
      const sample = /^[A-Z]/.test(voice)
        ? 'The morning sun shone through the window. A new chapter was about to begin.'
        : '清晨，阳光透过窗户洒在书页上。新的一章，就这样开始了。';
      const uri = await requestMimoTtsAudio(
        voice,
        sample,
        input ? normalizeMimoKey(input) : undefined,
        session.controller.signal,
      );
      if (preview.current !== session) return;
      await holdBackgroundAudioMode(PREVIEW_OWNER);
      if (preview.current !== session) return;
      const player = createAudioPlayer({ uri });
      session.player = player;
      let started = false;
      session.subscription = player.addListener('playbackStatusUpdate', (event) => {
        if (preview.current !== session) return;
        if (event.error || event.didJustFinish) {
          stopPreview();
          if (event.error) Alert.alert('试听失败', '无法播放小米 MiMo 返回的音频。');
        } else if (event.playing && !started) {
          started = true;
          setPreviewState('playing');
        } else if (
          started &&
          event.timeControlStatus === 'paused' &&
          !event.isBuffering &&
          !player.playing
        ) {
          // Expo Go 没有原生中断通知，等真正起播后再处理暂停。
          stopPreview();
        }
      });
      player.play();
    } catch (error) {
      if (preview.current !== session) return;
      stopPreview();
      Alert.alert('试听失败', error instanceof Error ? error.message : '请检查网络与 API Key。');
    }
  };

  const updateKey = async (value: string | null) => {
    Keyboard.dismiss();
    setSaving(true);
    try {
      await saveMimoKey(value);
      draft.set('');
      setHasDraft(false);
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
      title="小米 MiMo"
      footer={
        <Text>
          {!saved && '用小米账号登录官网，创建按量付费的 API Key，复制后回到这里粘贴。\n'}
          密钥仅存入本机钥匙串。试听会发送示例文字，朗读会把正文逐段发送给小米，可能产生费用。
        </Text>
      }
      modifiers={[disabled(saving || status === 'loading')]}
    >
      <Button
        label="去小米官网获取 API Key"
        systemImage="arrow.up.right.square"
        onPress={openMimoKeys}
        modifiers={[disabled(previewing)]}
      />
      <SecureField
        text={draft}
        placeholder={saved ? 'API Key 已保存，输入新密钥可替换' : '粘贴以 sk- 开头的 API Key'}
        onTextChange={(text) => setHasDraft(Boolean(text.trim()))}
        modifiers={[
          disabled(previewing),
          accessibilityLabel('小米 MiMo API Key'),
          textInputAutocapitalization('never'),
          autocorrectionDisabled(),
        ]}
      />
      {status === 'error' ? (
        <Button
          label="无法读取密钥，解锁后点此重试"
          onPress={retryMimoKeyRead}
          modifiers={[disabled(previewing)]}
        />
      ) : null}
      <Picker
        label="音色"
        selection={voice}
        onSelectionChange={setVoice}
        modifiers={[pickerStyle('menu'), disabled(previewing)]}
      >
        {MIMO_VOICES.map(({ id, name }) => (
          <Text key={id} modifiers={[tag(id)]}>
            {name}
          </Text>
        ))}
      </Picker>
      {previewState === 'loading' ? (
        <Button label="正在合成，取消试听" systemImage="xmark.circle" onPress={stopPreview} />
      ) : previewState === 'playing' ? (
        <Button label="停止试听" systemImage="stop.fill" onPress={stopPreview} />
      ) : (
        <Button
          label="试听"
          systemImage="speaker.wave.2"
          onPress={listen}
          modifiers={[disabled(!saved && !hasDraft)]}
        />
      )}
      {saving || status === 'loading' ? (
        <ProgressView>
          <Text>{saving ? '正在更新密钥' : '正在读取密钥'}</Text>
        </ProgressView>
      ) : hasDraft || !saved ? (
        <Button
          label="保存并使用小米 MiMo"
          systemImage="checkmark"
          modifiers={[disabled(previewing || !hasDraft)]}
          onPress={() => updateKey(draft.get())}
        />
      ) : selected ? (
        <Text>当前使用小米 MiMo</Text>
      ) : (
        <Button
          label="使用小米 MiMo"
          systemImage="checkmark"
          onPress={() => setEngine('mimo')}
          modifiers={[disabled(previewing)]}
        />
      )}
      {saved ? (
        <Button
          label="删除 API Key"
          role="destructive"
          onPress={removeKey}
          modifiers={[disabled(previewing)]}
        />
      ) : null}
    </Section>
  );
}
