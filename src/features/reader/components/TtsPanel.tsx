/**
 * 朗读设置首页保留播放和常用选项，音色、HTTP 引擎与背景音乐在面板内选择。
 * 朗读与定时状态由阅读页管理，关掉面板后继续生效。
 */

import { SymbolView } from 'expo-symbols';
import { Info } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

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
import { TtsVoiceRow, voiceInfo } from '@/features/reader/components/TtsVoice';
import { TtsVoiceSheet } from '@/features/reader/components/TtsVoiceSheet';
import { EDGE_VOICES } from '@/features/reader/tts/edgeVoices';
import { HTTP_TTS_PLACEHOLDER_HINT } from '@/features/reader/tts/httpTts';
import { MIMO_VOICES } from '@/features/reader/tts/mimoVoices';
import { listReaderTtsVoices, type ReaderTtsVoice } from '@/features/reader/tts/systemVoices';
import type { useReaderTts } from '@/features/reader/tts/useReaderTts';
import { SPEECH_PRELOAD_LIMIT } from '@/services/preferences';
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
  voicePreview: ReturnType<typeof useReaderTts>['voicePreview'];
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
  preloadCount: number;
  onPreloadChange: (count: number) => void;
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

function TtsPreload({
  colors,
  engine,
  preloadCount,
  onPreloadChange,
}: Pick<TtsPanelProps, 'engine' | 'preloadCount' | 'onPreloadChange'> & {
  colors: ReaderPanelColors;
}) {
  const [preview, setPreview] = useState<number | null>(null);
  const count = preview ?? preloadCount;
  return (
    <SettingsGroup
      colors={colors}
      footer={
        engine === 'edge'
          ? '提前合成后续段落，减少段间等待。'
          : '提前合成后续段落，减少段间等待。已合成的段落即使未播放也可能计费。'
      }
    >
      <SettingsSliderRow
        colors={colors}
        label="预加载段落"
        min={0}
        max={SPEECH_PRELOAD_LIMIT}
        step={1}
        value={count}
        valueText={count === 0 ? '关闭' : `${count} 段`}
        onPreview={setPreview}
        onCommit={(next) => {
          setPreview(null);
          onPreloadChange(next);
        }}
      />
    </SettingsGroup>
  );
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
  voicePreview,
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
  preloadCount,
  onPreloadChange,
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
  const colors = useReaderPanelColors(palette, 'tts');
  const { page, pushPage, navigation } = useReaderSettingsPages<TtsPage>(visible, initialPage);
  const [voices, setVoices] = useState<ReaderTtsVoice[] | null>(null);
  const [previewRate, setPreviewRate] = useState<number | null>(null);

  const { preview, toggle, stop: stopPreview, cancel, switching } = voicePreview;
  const manageAfterDismiss = useRef(false);
  useEffect(() => {
    if (!visible || page !== 'voice') stopPreview();
  }, [page, stopPreview, visible]);

  const changeEngine = (next: SpeechEngine) => {
    if (switching || next === engine) return;
    if (!active || next !== 'system') cancel();
    onEngineChange(next);
  };

  const manageEngines = () => {
    cancel();
    if (initialPage === 'voice') {
      // 等原生弹层完全退出再入栈，避免新页面被关闭动画遮挡。
      manageAfterDismiss.current = true;
      onClose();
      return;
    }
    onManageEngines();
  };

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
      footer: '需要联网，示例和正文会发送给微软进行语音合成。',
    },
    mimo: {
      choices: MIMO_VOICES,
      selectedId: mimoVoiceId,
      selectVoice: onMimoVoiceChange,
      footer: '试听示例和朗读正文会发送给小米，可能产生费用。语速在本机调整。',
    },
    http: {
      choices: httpTtsEngines,
      selectedId: httpTtsEngineId,
      selectVoice: onHttpTtsEngineChange,
      footer: active
        ? '试听只发送示例到对应接口。切换接口会暂停朗读，继续播放后才发送正文。'
        : '试听会发送示例到对应接口，开始朗读后会发送正文。',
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
      disabled={switching}
      onPress={manageEngines}
    />
  );

  const preload =
    engine !== 'system' ? (
      <TtsPreload
        key={engine}
        colors={colors}
        engine={engine}
        preloadCount={preloadCount}
        onPreloadChange={onPreloadChange}
      />
    ) : null;

  const renderVoicePage = () => (
    <>
      {initialPage === 'voice' ? preload : null}
      {engine === 'mimo' ? <SettingsGroup colors={colors}>{mimoSettings}</SettingsGroup> : null}
      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator size="small" color={colors.secondary} />
          <AppText variant="subheadline" style={{ color: colors.secondary }}>
            正在读取系统音色…
          </AppText>
        </View>
      ) : choices.length > 0 ? (
        <View>
          {choices.map((item, index) => {
            const isSelected = selected?.id === item.id;
            return (
              <TtsVoiceRow
                key={item.id}
                colors={colors}
                voice={voiceInfo(engine, item.id, optionName(item))}
                selected={isSelected}
                separator={index > 0 && !isSelected && choices[index - 1].id !== selected?.id}
                status={
                  preview?.engine === engine && preview.id === item.id ? preview.status : undefined
                }
                disabled={switching}
                previewDisabled={switching || needsMimoKey}
                onPress={() => {
                  if (isSelected) {
                    stopPreview();
                    return;
                  }
                  // 朗读中由 restart 接手续播。切换自定义接口必须等用户重新播放。
                  if (!active || engine === 'http') cancel();
                  selectVoice(item.id);
                }}
                onPreview={() => {
                  if (engine === 'http') {
                    const config = httpTtsEngines.find((entry) => entry.id === item.id);
                    if (config) toggle({ engine, id: item.id, config });
                  } else {
                    toggle({ engine, id: item.id });
                  }
                }}
              />
            );
          })}
          <View style={styles.hint}>
            <Info size={15} color={colors.secondary} />
            <AppText variant="footnote" style={{ flex: 1, color: colors.secondary }}>
              {footer}
            </AppText>
          </View>
        </View>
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
            disabled={switching}
            onPress={manageEngines}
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
        disabled={switching}
        onChange={changeEngine}
        accessibilityLabel="朗读引擎"
      />

      <SettingsGroup
        colors={colors}
        footer={engine === 'edge' || engine === 'mimo' ? footer : undefined}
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

      {preload}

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

  if (initialPage === 'voice') {
    return (
      <TtsVoiceSheet
        visible={visible}
        palette={palette}
        colors={colors}
        engine={engine}
        switching={switching}
        onEngineChange={changeEngine}
        onClose={() => {
          stopPreview();
          onClose();
        }}
        onDismiss={() => {
          if (!manageAfterDismiss.current) return;
          manageAfterDismiss.current = false;
          onManageEngines();
        }}
      >
        {renderVoicePage()}
      </TtsVoiceSheet>
    );
  }

  return (
    <ReaderSettingsSheet
      visible={visible}
      palette={palette}
      colors={colors}
      bottomInset={bottomInset}
      title={
        { main: '朗读设置', bgm: '背景音乐', timer: '定时', rate: '语速', voice: '朗读音色' }[page]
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
  loading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 28,
  },
  hint: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 14,
    paddingHorizontal: 6,
    alignItems: 'flex-start',
  },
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
