import { setIsAudioActiveAsync, useAudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import type { SpeechOptions } from 'expo-speech';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { SpeechEngine } from '@/stores/readerSettingsStore';

import { holdBackgroundAudioMode, releaseBackgroundAudioMode } from '../audioSession';
import { cleanupHttpTtsCache, requestHttpTtsAudio, type HttpTtsRequestConfig } from './httpTts';
import { requestEdgeTtsAudio } from './edgeTts';
import { DEFAULT_EDGE_VOICE_ID } from './edgeVoices';
import { requestMimoTtsAudio, splitMimoParagraphs } from './mimoTts';
import { DEFAULT_MIMO_VOICE_ID } from './mimoVoices';
import { createSpeechTimeline, safeSpeechOffset, SpeechClock } from './speechTimeline';
import { usesPlayerCommands } from './useSpeechMedia';

/**
 * 阅读器朗读。
 *
 * 支持四种引擎：
 * - 系统语音：逐段调用 expo-speech；
 * - Edge 在线语音：按段请求微软 Edge 合成 mp3，写入缓存后播放；
 * - 小米 MiMo：请求预置音色合成 mp3，在播放器本地调整倍速；
 * - HTTP 接口：把段落文本套进用户模板，取回音频后逐段播放。
 *
 * 段落由阅读页从格式化后的章节里提供，按段依次朗读：
 * 一段结束后自动播下一段，本章读完交给调用方续读下一章。
 * 暂停采用「停止 + 记住当前段」的方式，兼容系统语音不支持暂停的情况；
 * 在线音频暂停后可以从原位置继续。
 */

export interface ReaderTtsParagraph {
  text: string;
  /** 段落在章节中的起始字符，用于定位所在页 */
  startChar: number;
  /** 段落在章节 blocks 中的下标，用于正文高亮 */
  blockIndex?: number;
  /** 段内起始偏移：跨页段落从本页剩余内容开始读时使用 */
  startOffset?: number;
}

export interface ReaderTtsVoice {
  id: string;
  name: string;
  language: string;
  /** 'Enhanced' 表示已下载增强音质；同名音色优先保留增强版 */
  quality?: string;
}

interface TtsState {
  active: boolean;
  paused: boolean;
  advancingChapter?: boolean;
  index: number;
  total: number;
}

interface UseReaderTtsOptions {
  /** 整章正文，独立于当前页或选区生成的播放队列。 */
  paragraphs: readonly ReaderTtsParagraph[];
  switching?: boolean;
  /** 朗读引擎，默认系统语音 */
  engine?: SpeechEngine;
  /** 选中的系统音色标识，空串表示自动选择中文音色 */
  voiceId?: string;
  /** Edge 在线语音音色标识 */
  edgeVoiceId?: string;
  mimoVoiceId?: string;
  mimoKeyRevision?: number;
  /** HTTP TTS 接口配置 */
  httpTts?: HttpTtsRequestConfig;
  /** 每段开始朗读时通知调用方（用于分页模式自动定位所在页） */
  onParagraph?: (paragraph: ReaderTtsParagraph, index: number) => void;
  /** 朗读无法开始或中途失败时通知调用方（用于给用户可见提示） */
  onError?: (message: string) => void;
  /** 本章队列读完后取下一章的段落，返回空表示没有更多内容 */
  onQueueEnd?: (
    valid: () => boolean,
    beginChapterSwitch: () => void,
  ) => Promise<ReaderTtsParagraph[] | null> | ReaderTtsParagraph[] | null;
}

const initialState: TtsState = {
  active: false,
  paused: false,
  index: 0,
  total: 0,
};

/** speak 之后多久没收到 onStart 就认为系统没有发声 */
const START_TIMEOUT_MS = 4000;

/** 缓存当前段与预取段的音频，避免重复请求 */
const AUDIO_CACHE_LIMIT = 4;

const EMPTY_HTTP_TTS: HttpTtsRequestConfig = {
  url: '',
  method: 'GET',
  headers: '',
  body: '',
};

const DEFAULT_LANGUAGE = 'zh-CN';

/** 读取系统音色，中文排在最前，供朗读面板展示 */
export async function listReaderTtsVoices(): Promise<ReaderTtsVoice[]> {
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    const unique = new Map<string, ReaderTtsVoice>();

    for (const voice of voices) {
      if (!unique.has(voice.identifier)) {
        unique.set(voice.identifier, {
          id: voice.identifier,
          name: voice.name,
          language: voice.language ?? '',
          quality: voice.quality,
        });
      }
    }

    return [...unique.values()].sort((left, right) => {
      const leftChinese = /^zh(?:[-_]|$)/i.test(left.language) ? 0 : 1;
      const rightChinese = /^zh(?:[-_]|$)/i.test(right.language) ? 0 : 1;

      if (leftChinese !== rightChinese) {
        return leftChinese - rightChinese;
      }

      const leftEnhanced = left.quality === 'Enhanced' ? 0 : 1;
      const rightEnhanced = right.quality === 'Enhanced' ? 0 : 1;

      if (leftEnhanced !== rightEnhanced) {
        return leftEnhanced - rightEnhanced;
      }

      return left.name.localeCompare(right.name);
    });
  } catch {
    return [];
  }
}

/**
 * 优先使用用户选中的音色；未选择时挑系统里的中文音色，
 * 拿不到语音列表时回退到 language。
 */
async function resolveSpeechVoice(voiceId: string): Promise<{ language: string; voice?: string }> {
  const fallback = { language: DEFAULT_LANGUAGE };

  try {
    const voices = await Speech.getAvailableVoicesAsync();

    if (voiceId) {
      const chosen = voices.find((voice) => voice.identifier === voiceId);

      if (chosen) {
        return {
          language: DEFAULT_LANGUAGE,
          voice: chosen.identifier,
        };
      }
    }

    const chinese = voices.filter((voice) => /^zh(?:[-_]|$)/i.test(voice.language));
    const mainlandChinese = chinese.filter((voice) => /^zh[-_](CN|Hans)/i.test(voice.language));
    const preferred =
      mainlandChinese.find((voice) => voice.quality === 'Enhanced') ??
      mainlandChinese[0] ??
      chinese.find((voice) => voice.quality === 'Enhanced') ??
      chinese[0];

    return preferred ? { language: fallback.language, voice: preferred.identifier } : fallback;
  } catch {
    return fallback;
  }
}

/** 朗读在全局音频会话里的持有者标识 */
const TTS_AUDIO_SESSION_OWNER = 'reader-tts';

/**
 * 朗读期间把音频会话切成后台播放模式并激活：
 * - iOS 需要播放类别与后台音频权限，锁屏/熄屏后才不会中止朗读；
 * - expo-audio 在 shouldPlayInBackground 为 true 时不会在退后台时暂停播放器；
 * - 系统语音（expo-speech）也共用同一音频会话，因此同样受益。
 */
async function enableBackgroundSpeechAudio(): Promise<void> {
  try {
    await holdBackgroundAudioMode(TTS_AUDIO_SESSION_OWNER);
  } catch {
    // 设置后台播放失败时，朗读仍按前台模式运行
    return;
  }

  try {
    await setIsAudioActiveAsync(true);
  } catch {
    // 同上，激活失败不影响前台朗读
  }
}

export function useReaderTts(rate: number, options?: UseReaderTtsOptions) {
  const [state, setState] = useState<TtsState>(initialState);
  const [current, setCurrent] = useState<ReaderTtsParagraph | null>(null);
  const paragraphsRef = useRef<ReaderTtsParagraph[]>([]);
  const indexRef = useRef(0);
  const rateRef = useRef(rate);
  const stoppedRef = useRef(true);
  const speakRef = useRef<(index: number) => void>(() => undefined);
  const onParagraphRef = useRef(options?.onParagraph);
  const onErrorRef = useRef(options?.onError);
  const onQueueEndRef = useRef(options?.onQueueEnd);
  const continueQueueRef = useRef<() => Promise<void>>(async () => undefined);
  const voiceRef = useRef<{ language: string; voice?: string }>({ language: DEFAULT_LANGUAGE });
  /** 已经解析到 voiceRef 的 voiceId，避免语速变化时重复读取系统音色列表 */
  const resolvedVoiceIdRef = useRef<string | null>(null);
  const engineRef = useRef<SpeechEngine>(options?.engine ?? 'system');
  const voiceIdRef = useRef(options?.voiceId ?? '');
  const edgeVoiceIdRef = useRef(options?.edgeVoiceId ?? DEFAULT_EDGE_VOICE_ID);
  const mimoVoiceIdRef = useRef(options?.mimoVoiceId ?? DEFAULT_MIMO_VOICE_ID);
  const mimoKeyRevisionRef = useRef(options?.mimoKeyRevision ?? 0);
  const httpTtsRef = useRef<HttpTtsRequestConfig>(options?.httpTts ?? EMPTY_HTTP_TTS);
  const startedRef = useRef(false);
  const startTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const errorReportedRef = useRef(false);
  const generationRef = useRef(0);
  const pauseAfterSwitchRef = useRef(false);

  // 朗读逐段衔接时保持音频会话激活，在线引擎在锁屏/后台也能继续取下一段
  const player = useAudioPlayer(null, { updateInterval: 250, keepAudioSessionActive: true });
  const [clock] = useState(() => new SpeechClock());
  const switching = Boolean(options?.switching || state.advancingChapter);
  const chapter = state.active || switching ? options?.paragraphs : undefined;
  const synthesisRate = options?.engine === 'mimo' ? 1 : rate;
  const playbackRate = options?.engine === 'mimo' ? rate : 1;
  const chapterTimeline = useMemo(
    () => createSpeechTimeline(chapter ?? [], synthesisRate),
    [chapter, synthesisRate],
  );
  const timeline = useMemo(
    () => clock.playback(chapterTimeline, playbackRate),
    [chapterTimeline, clock, playbackRate],
  );
  const [hasPlayerSource, setHasPlayerSource] = useState(false);
  const audioStartedRef = useRef(false);
  /** 在线音频播放完成后的推进回调 */
  const audioDoneRef = useRef<(() => void) | null>(null);
  /** 暂停时音频是否停在原位，恢复时可以直接继续播放 */
  const audioPausedRef = useRef(false);
  const audioCacheRef = useRef<Map<string, Promise<string>>>(new Map());

  useEffect(() => {
    rateRef.current = rate;
    if (engineRef.current === 'mimo' && audioDoneRef.current) {
      player.setPlaybackRate(rate, 'high');
    }
  }, [player, rate]);

  useEffect(() => {
    engineRef.current = options?.engine ?? 'system';
    voiceIdRef.current = options?.voiceId ?? '';
    edgeVoiceIdRef.current = options?.edgeVoiceId ?? DEFAULT_EDGE_VOICE_ID;
    mimoVoiceIdRef.current = options?.mimoVoiceId ?? DEFAULT_MIMO_VOICE_ID;
    mimoKeyRevisionRef.current = options?.mimoKeyRevision ?? 0;
    httpTtsRef.current = options?.httpTts ?? EMPTY_HTTP_TTS;
  }, [
    options?.edgeVoiceId,
    options?.engine,
    options?.voiceId,
    options?.httpTts,
    options?.mimoVoiceId,
    options?.mimoKeyRevision,
  ]);

  useEffect(() => {
    onParagraphRef.current = options?.onParagraph;
    onErrorRef.current = options?.onError;
    onQueueEndRef.current = options?.onQueueEnd;
  }, [options?.onParagraph, options?.onError, options?.onQueueEnd]);

  const clearStartTimer = useCallback(() => {
    if (startTimerRef.current !== null) {
      clearTimeout(startTimerRef.current);
      startTimerRef.current = null;
    }
  }, []);

  const reportError = useCallback((message: string) => {
    if (errorReportedRef.current) {
      return;
    }

    errorReportedRef.current = true;
    onErrorRef.current?.(message);
  }, []);

  // iOS 中断恢复和 Expo Go 锁屏命令都能直接启动 AVPlayer，换队列时必须卸下旧音源。
  const discardAudio = useCallback(() => {
    audioDoneRef.current = null;
    audioPausedRef.current = false;
    audioStartedRef.current = false;
    player.pause();
    player.replace(null);
    setHasPlayerSource(false);
  }, [player]);

  const finish = useCallback(() => {
    pauseAfterSwitchRef.current = false;
    stoppedRef.current = true;
    clearStartTimer();
    discardAudio();
    clock.reset(null);
    paragraphsRef.current = [];
    generationRef.current += 1;
    setCurrent(null);
    // 同一批更新内启动后立即停止也需要触发音频会话释放。
    setState({ ...initialState });
  }, [clearStartTimer, clock, discardAudio]);

  // 手动切章会先清空旧队列。锁屏加载新正文期间仍需保留后台音频会话。
  useEffect(() => {
    if (!state.active && !options?.switching) {
      pauseAfterSwitchRef.current = false;
      releaseBackgroundAudioMode(TTS_AUDIO_SESSION_OWNER);
    }
  }, [state, options?.switching]);

  /** 个别设备会静默忽略 speak，不触发任何回调，用超时兜底给出提示 */
  const guardStart = useCallback(() => {
    if (engineRef.current !== 'system') {
      return;
    }

    clearStartTimer();
    startedRef.current = false;
    startTimerRef.current = setTimeout(() => {
      startTimerRef.current = null;

      if (!startedRef.current && !stoppedRef.current) {
        reportError('系统没有返回朗读声音。请检查媒体音量，并在系统设置中安装中文文字转语音引擎。');
        finish();
      }
    }, START_TIMEOUT_MS);
  }, [clearStartTimer, finish, reportError]);

  /** 请求音频并缓存当前段与预取段，失败时移出缓存便于重试 */
  const getOnlineAudio = useCallback((text: string) => {
    const engine = engineRef.current;
    const speed = rateRef.current;
    let key: string;
    let request: () => Promise<string>;

    if (engine === 'mimo') {
      const voice = mimoVoiceIdRef.current;
      // 语速在本地调整，不影响合成的音频。
      key = [engine, mimoKeyRevisionRef.current, voice, text].join('\u0000');
      request = () => requestMimoTtsAudio(voice, text);
    } else if (engine === 'edge') {
      const voice = edgeVoiceIdRef.current || DEFAULT_EDGE_VOICE_ID;
      key = [engine, voice, speed, text].join('\u0000');
      request = () => requestEdgeTtsAudio(voice, text, speed);
    } else {
      const config = httpTtsRef.current;
      if (!config.url.trim()) {
        return Promise.reject(new Error('请先在朗读面板选择或配置 HTTP TTS 引擎。'));
      }
      key = [engine, config.method, config.url, config.headers, config.body, speed, text].join(
        '\u0000',
      );
      request = () => requestHttpTtsAudio(config, text, speed);
    }

    const cache = audioCacheRef.current;
    const cached = cache.get(key);
    if (cached) return cached;

    const promise = request().catch((error: unknown) => {
      if (cache.get(key) === promise) cache.delete(key);
      throw error;
    });
    cache.set(key, promise);
    if (cache.size > AUDIO_CACHE_LIMIT) {
      const oldest = cache.keys().next().value;
      if (oldest) cache.delete(oldest);
    }
    return promise;
  }, []);

  const pause = useCallback(() => {
    if (stoppedRef.current) return;
    stoppedRef.current = true;
    generationRef.current += 1;
    clearStartTimer();
    clock.pause();
    audioPausedRef.current = Boolean(audioDoneRef.current);
    if (audioPausedRef.current) player.pause();
    void Speech.stop().catch(() => undefined);
    setState((previous) => ({ ...previous, paused: true, advancingChapter: false }));
  }, [clearStartTimer, clock, player]);

  const interrupt = useCallback(() => {
    if (!switching) {
      pause();
      return;
    }
    // 新正文可能已显示，不能恢复到旧章末段。完成切章后停在新队列起点。
    pauseAfterSwitchRef.current = true;
    setState((previous) => ({ ...previous, paused: true }));
  }, [pause, switching]);

  // 接口出错时保留当前段和播放页，允许修改配置后重试。
  const handleOnlineError = useCallback(
    (message?: string) => {
      if (engineRef.current === 'edge') {
        reportError(message ?? 'Edge 朗读播放失败，请检查音频输出。');
        finish();
        return;
      }
      pause();
      discardAudio();
      audioCacheRef.current.clear();
      reportError(
        message ??
          (engineRef.current === 'mimo'
            ? '小米 MiMo 音频播放失败，请重试或切换音色。'
            : 'HTTP 朗读播放失败，请检查接口返回的音频格式。'),
      );
    },
    [discardAudio, finish, pause, reportError],
  );

  const speakOnlineAt = useCallback(
    async (paragraph: ReaderTtsParagraph, index: number, generation: number) => {
      const valid = () =>
        !stoppedRef.current && generation === generationRef.current && index === indexRef.current;
      let uri: string;
      try {
        uri = await getOnlineAudio(paragraph.text);
      } catch (error) {
        if (valid())
          handleOnlineError(error instanceof Error ? error.message : '在线朗读请求失败。');
        return;
      }

      if (!valid()) return;
      try {
        audioPausedRef.current = false;
        audioDoneRef.current = () => {
          if (!stoppedRef.current) speakRef.current(index + 1);
        };
        player.replace({ uri });
        // Edge 和 HTTP 已在合成时处理语速，离开 MiMo 后恢复原速。
        player.setPlaybackRate(engineRef.current === 'mimo' ? rateRef.current : 1, 'high');
        player.play();
        setHasPlayerSource(true);
      } catch {
        handleOnlineError();
        return;
      }
      const next = paragraphsRef.current[index + 1];
      if (next) void getOnlineAudio(next.text).catch(() => undefined);
    },
    [getOnlineAudio, handleOnlineError, player],
  );

  const speakAt = useCallback(
    (index: number) => {
      const paragraphs = paragraphsRef.current;
      const paragraph = paragraphs[index];

      if (!paragraph) {
        // 读完本章队列：交给调用方决定是否续读下一章
        if (!stoppedRef.current && onQueueEndRef.current) {
          void continueQueueRef.current();
          return;
        }

        finish();
        return;
      }

      indexRef.current = index;
      clock.reset(paragraph);
      audioStartedRef.current = false;
      setState({ active: true, paused: false, index, total: paragraphs.length });
      setCurrent(paragraph);
      onParagraphRef.current?.(paragraph, index);

      if (engineRef.current !== 'system') {
        clearStartTimer();
        startedRef.current = true;
        void speakOnlineAt(paragraph, index, generationRef.current);
        return;
      }

      const generation = generationRef.current;
      const valid = () =>
        !stoppedRef.current && generation === generationRef.current && index === indexRef.current;
      const speechOptions: SpeechOptions = {
        useApplicationAudioSession: true,
        onBoundary: ({ charIndex }: { charIndex: number }) => {
          if (valid()) clock.word(charIndex);
        },
        language: voiceRef.current.language,
        rate: rateRef.current,
        onStart: () => {
          if (!valid()) return;
          clock.start();
          startedRef.current = true;
          clearStartTimer();
        },
        onDone: () => {
          if (valid()) {
            clock.pause();
            speakRef.current(index + 1);
          }
        },
        onError: () => {
          if (valid()) {
            reportError('系统朗读失败，请检查系统文字转语音引擎是否可用。');
            finish();
          }
        },
      };

      if (voiceRef.current.voice) {
        speechOptions.voice = voiceRef.current.voice;
      }

      Speech.speak(paragraph.text, speechOptions);
    },
    [clearStartTimer, finish, reportError, clock, speakOnlineAt],
  );

  useEffect(() => {
    speakRef.current = speakAt;
  }, [speakAt]);

  const start = useCallback(
    async (queue: ReaderTtsParagraph[], fromIndex = 0, startPaused = false) => {
      if (queue.length === 0) {
        return;
      }

      const index = Math.min(Math.max(fromIndex, 0), queue.length - 1);
      const { paragraphs, target } =
        engineRef.current === 'mimo'
          ? splitMimoParagraphs(queue, index)
          : { paragraphs: queue, target: index };
      const paused =
        startPaused ||
        pauseAfterSwitchRef.current ||
        (engineRef.current === 'http' && !httpTtsRef.current.url.trim());
      pauseAfterSwitchRef.current = false;
      const generation = generationRef.current + 1;
      generationRef.current = generation;
      errorReportedRef.current = false;
      const freshSession = paragraphsRef.current.length === 0;
      stoppedRef.current = paused;
      clearStartTimer();
      paragraphsRef.current = paragraphs;
      indexRef.current = target;
      discardAudio();
      clock.reset(paragraphs[target]);

      if (freshSession && engineRef.current !== 'system') {
        audioCacheRef.current.clear();
        cleanupHttpTtsCache();
      }

      // 先点亮控制条，等 stop 完成后再发声
      setState({ active: true, paused, index: target, total: paragraphs.length });
      setCurrent(paragraphs[target]);
      onParagraphRef.current?.(paragraphs[target], target);

      if (paused) {
        void Speech.stop().catch(() => undefined);
        return;
      }

      await enableBackgroundSpeechAudio();
      if (stoppedRef.current || generation !== generationRef.current) return;

      await Speech.stop().catch(() => undefined);

      if (stoppedRef.current || generation !== generationRef.current) {
        return;
      }

      if (engineRef.current === 'system') {
        const id = voiceIdRef.current;
        if (resolvedVoiceIdRef.current !== id) {
          const voice = await resolveSpeechVoice(id);
          if (stoppedRef.current || generation !== generationRef.current) return;
          voiceRef.current = voice;
          resolvedVoiceIdRef.current = id;
        }
      }

      guardStart();
      speakAt(target);
    },
    [clearStartTimer, clock, discardAudio, guardStart, speakAt],
  );

  /** 队列读完后请求下一章，拿到新段落就接着读，否则收尾 */
  const continueQueue = useCallback(async () => {
    const provider = onQueueEndRef.current;

    if (!provider) {
      finish();
      return;
    }

    const generation = generationRef.current;
    let next: ReaderTtsParagraph[] | null = null;

    const valid = () => !stoppedRef.current && generation === generationRef.current;
    try {
      next = await provider(valid, () => {
        // 同章翻页不影响锁屏命令。跨章时等新正文和排版就绪再开放操作。
        if (valid()) setState((previous) => ({ ...previous, advancingChapter: true }));
      });
    } catch {
      next = null;
    }

    // 等待期间被停止、暂停或换了队列：丢弃这次续读
    if (!valid()) {
      return;
    }

    if (!next || next.length === 0) {
      finish();
      return;
    }

    if (pauseAfterSwitchRef.current) {
      await start(next, 0, true);
      return;
    }

    if (engineRef.current === 'mimo') next = splitMimoParagraphs(next).paragraphs;
    paragraphsRef.current = next;
    indexRef.current = 0;
    setState({ active: true, paused: false, index: 0, total: next.length });
    guardStart();
    speakAt(0);
  }, [finish, guardStart, speakAt, start]);

  useEffect(() => {
    continueQueueRef.current = continueQueue;
  }, [continueQueue]);

  const stop = useCallback(() => {
    finish();
    audioCacheRef.current.clear();
    void Speech.stop().catch(() => undefined);
  }, [finish]);

  // 暂停后换引擎或修改接口时保留已读位置，重新合成前不再复用旧音频。
  const restartAtPosition = useCallback(
    (paused: boolean) => {
      const index = indexRef.current;
      const queue = paragraphsRef.current;
      const paragraph = queue[index];
      if (!paragraph) return;
      const offset = stoppedRef.current ? safeSpeechOffset(paragraph.text, clock.resumeOffset) : 0;
      if (!offset) {
        void start(queue, index, paused);
        return;
      }
      const next = queue.slice();
      next[index] = {
        ...paragraph,
        startOffset: (paragraph.startOffset ?? 0) + offset,
        text: paragraph.text.slice(offset),
      };
      void start(next, index, paused);
    },
    [clock, start],
  );

  const resume = useCallback(() => {
    if (!stoppedRef.current || !paragraphsRef.current[indexRef.current]) return;
    if (engineRef.current === 'http' && !httpTtsRef.current.url.trim()) return;
    if (audioPausedRef.current) {
      void enableBackgroundSpeechAudio();
      audioPausedRef.current = false;
      stoppedRef.current = false;
      if (!player.playing) player.play();
      setState((previous) => ({ ...previous, paused: false }));
      return;
    }
    restartAtPosition(false);
  }, [player, restartAtPosition]);

  useEffect(() => {
    const subscription = player.addListener('playbackStatusUpdate', (status) => {
      if (!audioDoneRef.current || engineRef.current === 'system') return;
      if (stoppedRef.current) {
        // iOS 中断结束后 expo-audio 可以自行恢复。核对实时状态，忽略暂停前排队的旧事件。
        if (!audioPausedRef.current || !status.playing || !player.playing) return;
        resume();
      }
      if (status.error) {
        handleOnlineError();
        return;
      }
      if (status.playing || status.didJustFinish) {
        const duration =
          status.didJustFinish && !(status.duration > 0) ? status.currentTime : status.duration;
        clock.audio(status.currentTime, duration, chapterTimeline);
      }
      if (status.didJustFinish) {
        const done = audioDoneRef.current;
        audioDoneRef.current = null;
        done();
        return;
      }
      if (status.playing) {
        audioStartedRef.current = true;
      } else if (
        usesPlayerCommands &&
        audioStartedRef.current &&
        status.isLoaded &&
        !status.isBuffering &&
        status.timeControlStatus === 'paused' &&
        status.currentTime < status.duration - 0.1 &&
        !player.playing
      ) {
        pause();
      }
    });

    return () => subscription.remove();
  }, [chapterTimeline, clock, handleOnlineError, pause, player, resume]);

  const move = useCallback(
    (delta: number) => {
      const queue = paragraphsRef.current;
      const target = indexRef.current + delta;
      if (queue[target]) void start(queue, target, stoppedRef.current);
    },
    [start],
  );
  const next = useCallback(() => move(1), [move]);
  const previous = useCallback(() => move(-1), [move]);
  const restart = useCallback(() => restartAtPosition(stoppedRef.current), [restartAtPosition]);

  useEffect(() => {
    return () => {
      stoppedRef.current = true;
      generationRef.current += 1;
      clearStartTimer();
      audioDoneRef.current = null;

      try {
        player.pause();
      } catch {
        // 播放器可能已被释放，忽略
      }

      void Speech.stop();
      releaseBackgroundAudioMode(TTS_AUDIO_SESSION_OWNER);
    };
  }, [clearStartTimer, player]);

  return {
    ...state,
    switching,
    lockScreenPlayer:
      usesPlayerCommands && hasPlayerSource && (options?.engine ?? 'system') !== 'system'
        ? player
        : null,
    timeline,
    current,
    start,
    stop,
    pause,
    interrupt,
    resume,
    next,
    previous,
    restart,
  };
}
