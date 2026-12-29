/**
 * 朗读设置首页保留播放和常用选项，音色、HTTP 引擎与背景音乐在面板内选择。
 * 朗读与定时状态由阅读页管理，关掉面板后继续生效。
 */

import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import {
  ReaderSegmentedControl,
  SettingsGroup,
  SettingsRow,
  SettingsSliderRow,
  SettingsSwitchRow,
  useReaderPanelColors,
  type ReaderPanelColors,
} from '@/features/reader/components/ReaderSettingsControls';
import {
  ReaderSettingsSheet,
  useReaderSettingsPages,
} from '@/features/reader/components/ReaderSettingsSheet';
import { TtsBgmRow, TtsBgmSection } from '@/features/reader/components/TtsBgmSection';
import { EDGE_VOICES } from '@/features/reader/tts/edgeVoices';
import { HTTP_TTS_PLACEHOLDER_HINT } from '@/features/reader/tts/httpTts';
import { MIMO_VOICES } from '@/features/reader/tts/mimoVoices';
import { listReaderTtsVoices, type ReaderTtsVoice } from '@/features/reader/tts/useReaderTts';
import {
  SLEEP_TIMER_OPTIONS,
  SPEECH_ENGINE_LABELS,
  SPEECH_ENGINE_ORDER,
  SPEECH_RATE_RANGE,
  type HttpTtsEngineRecord,
  type SpeechEngine,
} from '@/stores/readerSettingsStore';
import type { ReaderPalette } from '@/theme/readerTheme';

export interface TtsPanelProps {
  initialPage?: TtsPage;
  visible: boolean;
  palette: ReaderPalette;
  bottomInset: number;
  active: boolean;
  engine: SpeechEngine;
  voiceId: string;
  edgeVoiceId: string;
  mimoVoiceId: string;
  mimoConfigured: boolean;
  httpTtsEngines: HttpTtsEngineRecord[];
  httpTtsEngineId: string;
  rate: number;
  readAloudByPage: boolean;
  sleepMinutes: number;
  sleepUntil: number | null;
  onToggle: () => void;
  onEngineChange: (engine: SpeechEngine) => void;
  onVoiceChange: (voiceId: string) => void;
  onEdgeVoiceChange: (voiceId: string) => void;
  onMimoVoiceChange: (voiceId: string) => void;
  onHttpTtsEngineChange: (engineId: string) => void;
  onManageEngines: () => void;
  onRateChange: (rate: number) => void;
  onReadAloudByPageChange: (enabled: boolean) => void;
  onSleepChange: (minutes: number) => void;
  onClose: () => void;
}

export type TtsPage = 'main' | 'voice' | 'bgm' | 'timer' | 'rate';

const ENGINE_SEGMENTS = SPEECH_ENGINE_ORDER.map((value) => ({
  value,
  label: SPEECH_ENGINE_LABELS[value],
}));

const TIMER_SEGMENTS = [
  { value: 0, label: '关闭' },
  ...SLEEP_TIMER_OPTIONS.map((value) => ({ value, label: `${value} 分钟` })),
];

/** 中文朗读只保留系统默认与 Li-mu，其它系统音色读中文效果不理想 */
const KEPT_VOICE_PATTERN = /li[-_\s]?mu/i;

function isKeptVoice(voice: ReaderTtsVoice): boolean {
  return KEPT_VOICE_PATTERN.test(voice.name) || KEPT_VOICE_PATTERN.test(voice.id);
}

function formatRate(rate: number): string {
  return `${rate.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')}x`;
}

/** 只在定时区域可见且计时中刷新，重新设置定时或返回首页时立即计算剩余时间。 */
function TtsSleepTimer({
  colors,
  sleepMinutes,
  sleepUntil,
  onSleepChange,
}: Pick<TtsPanelProps, 'sleepMinutes' | 'sleepUntil' | 'onSleepChange'> & {
  colors: ReaderPanelColors;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (sleepUntil === null) {
      return;
    }

    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [sleepUntil]);

  const remainingMinutes =
    sleepUntil === null ? 0 : Math.max(0, Math.ceil((sleepUntil - now) / 60_000));

  return (
    <SettingsGroup
      colors={colors}
      inset={false}
      header="朗读定时"
      footer={
        sleepUntil === null
          ? '到时会停止朗读和自动阅读。'
          : `剩余约 ${remainingMinutes} 分钟，到时停止朗读和自动阅读。`
      }
    >
      <ReaderSegmentedControl
        colors={colors}
        options={TIMER_SEGMENTS}
        value={sleepMinutes}
        onChange={onSleepChange}
        accessibilityLabel="朗读定时"
      />
    </SettingsGroup>
  );
}

export function TtsPanel({
  initialPage = 'main',
  visible,
  palette,
  bottomInset,
  active,
  engine,
  voiceId,
  edgeVoiceId,
  mimoVoiceId,
  mimoConfigured,
  httpTtsEngines,
  httpTtsEngineId,
  rate,
  readAloudByPage,
  sleepMinutes,
  sleepUntil,
  onToggle,
  onEngineChange,
  onVoiceChange,
  onEdgeVoiceChange,
  onMimoVoiceChange,
  onHttpTtsEngineChange,
  onManageEngines,
  onRateChange,
  onReadAloudByPageChange,
  onSleepChange,
  onClose,
}: TtsPanelProps) {
  const colors = useReaderPanelColors(palette);
  const { page, pushPage, navigation } = useReaderSettingsPages<TtsPage>(visible, initialPage);
  const [voices, setVoices] = useState<ReaderTtsVoice[] | null>(null);
  const [previewRate, setPreviewRate] = useState<number | null>(null);

  // 只缓存加载完成的音色，读取期间关闭面板时，下次打开仍可重新读取。
  useEffect(() => {
    if (!visible || voices !== null) {
      return;
    }

    let cancelled = false;
    void listReaderTtsVoices().then((items) => {
      if (!cancelled) {
        setVoices(items);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [visible, voices]);

  // 之前保存的其它系统音色不再展示，加载完成后回到系统默认
  useEffect(() => {
    if (!visible || engine !== 'system' || !voices?.length || !voiceId) {
      return;
    }

    const current = voices.find((voice) => voice.id === voiceId);

    if (!current || !isKeptVoice(current)) {
      onVoiceChange('');
    }
  }, [engine, onVoiceChange, visible, voiceId, voices]);

  const preferredVoices = useMemo(() => {
    const matched = (voices ?? []).filter(isKeptVoice);
    const groups = new Map<string, ReaderTtsVoice>();

    for (const voice of matched) {
      // 系统会同时返回同一音色的标准版与增强版，名称只差 (Enhanced) 之类后缀，
      // 按「语言 + 去掉质量后缀的名称」合并，只展示一项
      const normalizedName = voice.name
        .replace(/\s*\((?:Enhanced|Premium|增强|高质量)\)\s*$/i, '')
        .trim()
        .toLowerCase();
      const key = `${voice.language.toLowerCase()}|${normalizedName || voice.id}`;
      const existing = groups.get(key);

      if (!existing) {
        groups.set(key, voice);
        continue;
      }

      // 同名时优先保留用户当前选中的音色，其次保留增强音质
      if (existing.id === voiceId) {
        continue;
      }

      if (voice.id === voiceId) {
        groups.set(key, voice);
        continue;
      }

      if (existing.quality !== 'Enhanced' && voice.quality === 'Enhanced') {
        groups.set(key, voice);
      }
    }

    return [...groups.values()].slice(0, 4);
  }, [voiceId, voices]);
  const displayRate = previewRate ?? rate;

  const loading = engine === 'system' && voices === null;
  const voiceTitle = engine === 'http' ? 'HTTP 引擎' : '音色';
  const needsMimoKey = engine === 'mimo' && !mimoConfigured;
  const playbackLabel = active ? '停止朗读' : needsMimoKey ? '配置小米 MiMo' : '开始朗读本章';
  const { choices, selectedId, selectVoice, footer } = {
    system: {
      choices: [{ id: '', name: '系统默认' }, ...preferredVoices],
      selectedId: voiceId,
      selectVoice: onVoiceChange,
      footer:
        preferredVoices.length > 0
          ? '可选系统默认或 Li-mu 音色。朗读中切换音色会重读当前段。'
          : '当前系统未安装 Li-mu 音色，将使用系统默认中文语音。',
    },
    edge: {
      choices: EDGE_VOICES,
      selectedId: edgeVoiceId,
      selectVoice: onEdgeVoiceChange,
      footer: '语速由在线服务调整。朗读中切换音色或语速会重读当前段。',
    },
    mimo: {
      choices: MIMO_VOICES,
      selectedId: mimoVoiceId,
      selectVoice: onMimoVoiceChange,
      footer: '朗读时正文会逐段发送给小米，可能产生费用。语速在本机调整。',
    },
    http: {
      choices: httpTtsEngines,
      selectedId: httpTtsEngineId,
      selectVoice: onHttpTtsEngineChange,
      footer: active
        ? '切换接口后会暂停朗读。点播放后，正文会发送到所选接口。'
        : '开始朗读后，正文会发送到所选接口。',
    },
  }[engine];
  const optionName = (item: { id: string; name: string }) =>
    item.name || (engine === 'http' ? '未命名接口' : item.id);
  const selected = choices.find((item) => item.id === selectedId) ?? choices[0];
  const selectedName = selected ? optionName(selected) : '未配置';
  const voiceSummary =
    engine === 'edge' ? selectedName.replace('（', ' · ').replace('）', '') : selectedName;

  const mimoSettings = (
    <SettingsRow
      colors={colors}
      label={mimoConfigured ? '试听与管理 API Key' : '获取或填写小米 MiMo API Key'}
      tone="accent"
      chevron
      onPress={onManageEngines}
    />
  );

  const renderVoicePage = () => (
    <>
      {initialPage === 'voice' ? (
        <ReaderSegmentedControl
          colors={colors}
          options={ENGINE_SEGMENTS}
          value={engine}
          onChange={onEngineChange}
          accessibilityLabel="朗读引擎"
        />
      ) : null}
      {engine === 'mimo' ? <SettingsGroup colors={colors}>{mimoSettings}</SettingsGroup> : null}
      {loading ? (
        <SettingsGroup colors={colors}>
          <SettingsRow
            colors={colors}
            label="正在读取系统音色…"
            accessory={<ActivityIndicator size="small" color={colors.secondary} />}
          />
        </SettingsGroup>
      ) : choices.length > 0 ? (
        <SettingsGroup
          colors={colors}
          separatorInset={44}
          footer={
            engine === 'edge' && initialPage === 'voice'
              ? '需要联网，正文会发送给微软进行语音合成。'
              : footer
          }
        >
          {choices.map((item) => (
            <SettingsRow
              key={item.id}
              colors={colors}
              label={optionName(item)}
              checked={selected?.id === item.id}
              onPress={() => selectVoice(item.id)}
            />
          ))}
        </SettingsGroup>
      ) : null}

      {engine === 'http' ? (
        <SettingsGroup
          colors={colors}
          header={httpTtsEngines.length === 0 ? '尚未配置接口，请先添加 HTTP 引擎。' : undefined}
          footer={`${HTTP_TTS_PLACEHOLDER_HINT}\n接口需直接返回音频字节（mp3 / wav / m4a / ogg），单段不超过 8 MB。`}
        >
          <SettingsRow
            colors={colors}
            label="管理 HTTP 引擎"
            accessibilityLabel="管理 HTTP TTS 引擎"
            tone="accent"
            chevron
            onPress={onManageEngines}
          />
        </SettingsGroup>
      ) : null}
    </>
  );

  const renderRate = () => (
    <SettingsSliderRow
      colors={colors}
      label="朗读语速"
      value={displayRate}
      valueText={formatRate(displayRate)}
      {...SPEECH_RATE_RANGE}
      onPreview={setPreviewRate}
      onCommit={(next) => {
        setPreviewRate(null);
        onRateChange(next);
      }}
    />
  );

  const renderTimer = () => (
    <TtsSleepTimer
      key={sleepUntil}
      colors={colors}
      sleepMinutes={sleepMinutes}
      sleepUntil={sleepUntil}
      onSleepChange={onSleepChange}
    />
  );

  const renderMainPage = () => (
    <>
      <Pressable
        onPress={!active && needsMimoKey ? onManageEngines : onToggle}
        accessibilityRole="button"
        accessibilityLabel={playbackLabel}
        style={({ pressed }) => [
          styles.playback,
          { backgroundColor: active ? colors.control : colors.text },
          pressed && styles.pressed,
        ]}
      >
        <SymbolView
          name={active ? 'stop.fill' : needsMimoKey ? 'key.fill' : 'play.fill'}
          size={16}
          tintColor={active ? colors.danger : palette.background}
        />
        <AppText variant="headline" style={{ color: active ? colors.text : palette.background }}>
          {playbackLabel}
        </AppText>
      </Pressable>

      <ReaderSegmentedControl
        colors={colors}
        options={ENGINE_SEGMENTS}
        value={engine}
        onChange={onEngineChange}
        accessibilityLabel="朗读引擎"
      />

      <SettingsGroup
        colors={colors}
        footer={
          engine === 'edge'
            ? '需要联网，正文会发送给微软进行语音合成。'
            : engine === 'mimo'
              ? footer
              : undefined
        }
      >
        <SettingsRow
          colors={colors}
          label={voiceTitle}
          value={loading ? '正在读取…' : voiceSummary}
          chevron
          onPress={() => pushPage('voice')}
        />
        {engine === 'mimo' && (active || mimoConfigured) ? mimoSettings : null}
        {renderRate()}
      </SettingsGroup>

      <SettingsGroup
        colors={colors}
        footer="按页朗读时，每页读完会自动翻页并稍作停顿。滚动模式和选中文字朗读时无效。"
      >
        <TtsBgmRow colors={colors} onPress={() => pushPage('bgm')} />
        <SettingsSwitchRow
          colors={colors}
          label="按页朗读"
          value={readAloudByPage}
          onValueChange={onReadAloudByPageChange}
        />
      </SettingsGroup>

      {renderTimer()}
    </>
  );

  return (
    <ReaderSettingsSheet
      visible={visible}
      palette={palette}
      colors={colors}
      bottomInset={bottomInset}
      title={
        { main: '朗读设置', bgm: '背景音乐', timer: '定时', rate: '语速', voice: voiceTitle }[page]
      }
      closeLabel="关闭朗读设置"
      pageKey={page}
      layout={page === 'main' ? 'main' : 'menu'}
      navigation={navigation}
      onClose={() => {
        setPreviewRate(null);
        onClose();
      }}
    >
      {page === 'main' ? (
        renderMainPage()
      ) : page === 'timer' ? (
        renderTimer()
      ) : page === 'rate' ? (
        <SettingsGroup colors={colors}>{renderRate()}</SettingsGroup>
      ) : page === 'voice' ? (
        renderVoicePage()
      ) : (
        <TtsBgmSection colors={colors} />
      )}
    </ReaderSettingsSheet>
  );
}

const styles = StyleSheet.create({
  playback: {
    flexDirection: 'row',
    gap: 8,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  pressed: {
    opacity: 0.6,
  },
});
