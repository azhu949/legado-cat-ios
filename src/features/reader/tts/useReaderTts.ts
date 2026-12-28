import { setIsAudioActiveAsync, useAudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import type { SpeechOptions } from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import type { SpeechEngine } from '@/stores/readerSettingsStore';

import { holdBackgroundAudioMode, releaseBackgroundAudioMode } from '../audioSession';
import { cleanupHttpTtsCache, requestHttpTtsAudio, type HttpTtsRequestConfig } from './httpTts';
import { requestEdgeTtsAudio } from './edgeTts';
import { DEFAULT_EDGE_VOICE_ID } from './edgeVoices';
import { safeSpeechOffset, SpeechClock } from './speechTimeline';
import { useSpeechMedia, usesPlayerCommands } from './useSpeechMedia';

/**
 * 阅读器朗读。
 *
 * 支持三种引擎：
 * - 系统语音：逐段调用 expo-speech；
 * - Edge 在线语音：按段请求微软 Edge 合成 mp3，写入缓存后播放；
 * - HTTP 接口：把段落文本套进用户模板，取回音频后逐段播放。
 *
 * 段落由阅读页从格式化后的章节里提供，按段依次朗读：
 * 一段结束后自动播下一段，本章读完交给调用方续读下一章。
 * 暂停采用「停止 + 记住当前段」的方式，兼容系统语音不支持暂停的情况；
 * HTTP 音频暂停后可以从原位置继续。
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
  index: number;
  total: number;
}

interface UseReaderTtsOptions {
  bookTitle?: string;
  chapterTitle?: string;
  /** 朗读引擎，默认系统语音 */
  engine?: SpeechEngine;
  /** 选中的系统音色标识，空串表示自动选择中文音色 */
  voiceId?: string;
  /** Edge 在线语音音色标识 */
  edgeVoiceId?: string;
  /** HTTP TTS 接口配置 */
  httpTts?: HttpTtsRequestConfig;
  /** 每段开始朗读时通知调用方（用于分页模式自动定位所在页） */
  onParagraph?: (paragraph: ReaderTtsParagraph, index: number) => void;
  /** 朗读无法开始或中途失败时通知调用方（用于给用户可见提示） */
  onError?: (message: string) => void;
  /** 本章队列读完后取下一章的段落，返回空表示没有更多内容 */
  onQueueEnd?: (
    valid: () => boolean,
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

/**
 * expo-speech 在 Android 上用 Locale.Builder#setLanguage 解析 language，
 * 只接受语言码本身；传 "zh-CN" 会被判为非法并回退到系统默认语言，
 * 系统默认不是中文时会用英文音色读中文，听起来接近无声。
 */
function defaultLanguage(): string {
  return Platform.OS === 'android' ? 'zh' : 'zh-CN';
}

/** 读取系统音色，中文排在最前，供朗读面板展示 */
export async function listReaderTtsVoices(): Promise<ReaderTtsVoice[]> {
  if (Platform.OS === 'web') {
    return [];
  }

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
 * Web 的 getVoices 可能一直不返回，而且 speak 必须在用户手势内调用，直接跳过。
 */
async function resolveSpeechVoice(voiceId: string): Promise<{ language: string; voice?: string }> {
  const fallback = { language: defaultLanguage() };

  if (Platform.OS === 'web') {
    return fallback;
  }

  try {
    const voices = await Speech.getAvailableVoicesAsync();

    if (voiceId) {
      const chosen = voices.find((voice) => voice.identifier === voiceId);

      if (chosen) {
        // Android 只接受语言码本身，音色由 identifier 决定，固定传 zh 避免回退到系统默认语言
        return {
          language: defaultLanguage(),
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
  if (Platform.OS === 'web') {
    return;
  }

  try {
    await holdBackgroundAudioMode(TTS_AUDIO_SESSION_OWNER);
  } catch {
    // 平台不支持或参数校验失败时忽略，朗读仍按前台模式运行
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
  const voiceRef = useRef<{ language: string; voice?: string }>({ language: defaultLanguage() });
  /** 已经解析到 voiceRef 的 voiceId，避免语速变化时重复读取系统音色列表 */
  const resolvedVoiceIdRef = useRef<string | null>(null);
  const engineRef = useRef<SpeechEngine>(options?.engine ?? 'system');
  const voiceIdRef = useRef(options?.voiceId ?? '');
  const edgeVoiceIdRef = useRef(options?.edgeVoiceId ?? DEFAULT_EDGE_VOICE_ID);
  const httpTtsRef = useRef<HttpTtsRequestConfig>(options?.httpTts ?? EMPTY_HTTP_TTS);
  const startedRef = useRef(false);
  const startTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const errorReportedRef = useRef(false);
  const generationRef = useRef(0);

  // 朗读逐段衔接时保持音频会话激活，在线引擎在锁屏/后台也能继续取下一段
  const player = useAudioPlayer(null, { updateInterval: 250, keepAudioSessionActive: true });
  const [clock] = useState(() => new SpeechClock());
  const [hasPlayerSource, setHasPlayerSource] = useState(false);
  const audioStartedRef = useRef(false);
  /** HTTP 音频播放完成后的推进回调 */
  const audioDoneRef = useRef<(() => void) | null>(null);
  /** 暂停时音频是否停在原位，恢复时可以直接继续播放 */
  const audioPausedRef = useRef(false);
  const audioCacheRef = useRef<Map<string, Promise<string>>>(new Map());

  useEffect(() => {
    rateRef.current = rate;
  }, [rate]);

  useEffect(() => {
    engineRef.current = options?.engine ?? 'system';
    voiceIdRef.current = options?.voiceId ?? '';
    edgeVoiceIdRef.current = options?.edgeVoiceId ?? DEFAULT_EDGE_VOICE_ID;
    httpTtsRef.current = options?.httpTts ?? EMPTY_HTTP_TTS;
  }, [options?.edgeVoiceId, options?.engine, options?.voiceId, options?.httpTts]);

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
    stoppedRef.current = true;
    clearStartTimer();
    discardAudio();
    clock.reset(null);
    paragraphsRef.current = [];
    generationRef.current += 1;
    releaseBackgroundAudioMode(TTS_AUDIO_SESSION_OWNER);
    setCurrent(null);
    setState(initialState);
  }, [clearStartTimer, clock, discardAudio]);

  /** 个别设备会静默忽略 speak，不触发任何回调，用超时兜底给出提示 */
  const guardStart = useCallback(() => {
    if (Platform.OS === 'web' || engineRef.current !== 'system') {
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
  const getHttpAudio = useCallback((config: HttpTtsRequestConfig, text: string, speed: number) => {
    const key = [config.method, config.url, config.headers, config.body, speed, text].join(
      '\u0000',
    );
    const cached = audioCacheRef.current.get(key);

    if (cached) {
      return cached;
    }

    const promise = requestHttpTtsAudio(config, text, speed).catch((error: unknown) => {
      audioCacheRef.current.delete(key);
      throw error;
    });

    audioCacheRef.current.set(key, promise);

    if (audioCacheRef.current.size > AUDIO_CACHE_LIMIT) {
      const oldest = audioCacheRef.current.keys().next().value;

      if (oldest && oldest !== key) {
        audioCacheRef.current.delete(oldest);
      }
    }

    return promise;
  }, []);

  /** Edge 在线语音的缓存取用，与 HTTP 音频共用缓存表，key 带引擎前缀区分 */
  const getEdgeAudio = useCallback((text: string, speed: number) => {
    const voiceId = edgeVoiceIdRef.current || DEFAULT_EDGE_VOICE_ID;
    const key = ['edge', voiceId, speed, text].join('\u0000');
    const cached = audioCacheRef.current.get(key);

    if (cached) {
      return cached;
    }

    const promise = requestEdgeTtsAudio(voiceId, text, speed).catch((error: unknown) => {
      audioCacheRef.current.delete(key);
      throw error;
    });

    audioCacheRef.current.set(key, promise);

    if (audioCacheRef.current.size > AUDIO_CACHE_LIMIT) {
      const oldest = audioCacheRef.current.keys().next().value;

      if (oldest && oldest !== key) {
        audioCacheRef.current.delete(oldest);
      }
    }

    return promise;
  }, []);

  const prefetchNextAudio = useCallback(
    (index: number) => {
      const engine = engineRef.current;

      if (engine === 'system') {
        return;
      }

      const next = paragraphsRef.current[index + 1];

      if (!next) {
        return;
      }

      if (engine === 'http') {
        const config = httpTtsRef.current;

        if (!config.url.trim()) {
          return;
        }

        void getHttpAudio(config, next.text, rateRef.current).catch(() => undefined);
        return;
      }

      void getEdgeAudio(next.text, rateRef.current).catch(() => undefined);
    },
    [getEdgeAudio, getHttpAudio],
  );

  const pause = useCallback(() => {
    if (stoppedRef.current) return;
    stoppedRef.current = true;
    generationRef.current += 1;
    clearStartTimer();
    clock.pause();
    audioPausedRef.current = Boolean(audioDoneRef.current);
    if (audioPausedRef.current) player.pause();
    void Speech.stop().catch(() => undefined);
    setState((previous) => ({ ...previous, paused: true }));
  }, [clearStartTimer, clock, player]);

  // 接口出错时保留当前段和播放页，允许修改配置后重试。
  const pauseForHttpError = useCallback(
    (message: string) => {
      pause();
      discardAudio();
      audioCacheRef.current.clear();
      reportError(message);
    },
    [discardAudio, pause, reportError],
  );

  const playAudio = useCallback(
    (uri: string, index: number) => {
      audioPausedRef.current = false;
      audioDoneRef.current = () => {
        if (!stoppedRef.current) speakRef.current(index + 1);
      };
      player.replace({ uri });
      player.play();
      setHasPlayerSource(true);
    },
    [player],
  );

  const speakHttpAt = useCallback(
    async (paragraph: ReaderTtsParagraph, index: number, generation: number) => {
      const config = httpTtsRef.current;

      if (!config.url.trim()) {
        pauseForHttpError('请先在朗读面板选择或配置 HTTP TTS 引擎。');
        return;
      }

      let uri: string;

      try {
        uri = await getHttpAudio(config, paragraph.text, rateRef.current);
      } catch (error) {
        if (stoppedRef.current || generation !== generationRef.current) {
          return;
        }

        pauseForHttpError(error instanceof Error ? error.message : 'HTTP 朗读请求失败。');
        return;
      }

      if (stoppedRef.current || generation !== generationRef.current) {
        return;
      }

      try {
        playAudio(uri, index);
      } catch {
        pauseForHttpError('HTTP 朗读播放失败，请检查接口返回的音频格式。');
        return;
      }

      prefetchNextAudio(index);
    },
    [getHttpAudio, pauseForHttpError, playAudio, prefetchNextAudio],
  );

  const speakEdgeAt = useCallback(
    async (paragraph: ReaderTtsParagraph, index: number, generation: number) => {
      let uri: string;

      try {
        uri = await getEdgeAudio(paragraph.text, rateRef.current);
      } catch (error) {
        if (stoppedRef.current || generation !== generationRef.current) {
          return;
        }

        reportError(error instanceof Error ? error.message : 'Edge 在线语音合成失败。');
        finish();
        return;
      }

      if (stoppedRef.current || generation !== generationRef.current) {
        return;
      }

      try {
        playAudio(uri, index);
      } catch {
        reportError('Edge 朗读播放失败，请检查音频输出。');
        finish();
        return;
      }

      prefetchNextAudio(index);
    },
    [finish, getEdgeAudio, playAudio, prefetchNextAudio, reportError],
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

      if (engineRef.current === 'http') {
        clearStartTimer();
        startedRef.current = true;
        void speakHttpAt(paragraph, index, generationRef.current);
        return;
      }

      if (engineRef.current === 'edge') {
        clearStartTimer();
        startedRef.current = true;
        void speakEdgeAt(paragraph, index, generationRef.current);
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
    [clearStartTimer, finish, reportError, clock, speakEdgeAt, speakHttpAt],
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

    try {
      next = await provider(() => !stoppedRef.current && generation === generationRef.current);
    } catch {
      next = null;
    }

    // 等待期间被停止、暂停或换了队列：丢弃这次续读
    if (stoppedRef.current || generation !== generationRef.current) {
      return;
    }

    if (!next || next.length === 0) {
      finish();
      return;
    }

    paragraphsRef.current = next;
    indexRef.current = 0;
    setState({ active: true, paused: false, index: 0, total: next.length });
    guardStart();
    speakAt(0);
  }, [finish, guardStart, speakAt]);

  useEffect(() => {
    continueQueueRef.current = continueQueue;
  }, [continueQueue]);

  useEffect(() => {
    speakRef.current = speakAt;
  }, [speakAt]);

  const start = useCallback(
    async (paragraphs: ReaderTtsParagraph[], fromIndex = 0, startPaused = false) => {
      if (paragraphs.length === 0) {
        return;
      }

      const target = Math.min(Math.max(fromIndex, 0), paragraphs.length - 1);
      const paused =
        startPaused || (engineRef.current === 'http' && !httpTtsRef.current.url.trim());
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

      if (Platform.OS === 'web' && engineRef.current === 'system') {
        void Speech.stop().catch(() => undefined);
        // Web 的 speak 必须在用户手势内触发，不能经过 await
        speakAt(target);
        return;
      }

      await enableBackgroundSpeechAudio();
      if (stoppedRef.current || generation !== generationRef.current) return;

      // Android 上 stop 是异步的，紧接着 speak 会互相竞争，第一段容易被取消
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

  useSpeechMedia({
    active: state.active,
    paused: state.paused,
    book: options?.bookTitle ?? '',
    chapter: options?.chapterTitle ?? '',
    online: options?.engine === 'http' || options?.engine === 'edge',
    hasPlayerSource,
    player,
    pause,
    resume,
  });

  useEffect(() => {
    const subscription = player.addListener('playbackStatusUpdate', (status) => {
      if (!audioDoneRef.current || engineRef.current === 'system') return;
      if (stoppedRef.current) {
        // iOS 中断结束后 expo-audio 可以自行恢复。核对实时状态，忽略暂停前排队的旧事件。
        if (Platform.OS === 'web' || !audioPausedRef.current || !status.playing || !player.playing)
          return;
        resume();
      }
      if (status.error) {
        if (engineRef.current === 'http') {
          pauseForHttpError('HTTP 朗读播放失败，请检查接口返回的音频格式。');
        } else {
          reportError('Edge 朗读播放失败，请检查音频输出。');
          finish();
        }
        return;
      }
      if (status.didJustFinish) {
        const done = audioDoneRef.current;
        audioDoneRef.current = null;
        done();
        return;
      }
      if (status.playing) {
        audioStartedRef.current = true;
        clock.audio(status.currentTime, status.duration);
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
  }, [clock, finish, pause, pauseForHttpError, player, reportError, resume]);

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
    clock,
    current,
    start,
    stop,
    pause,
    resume,
    next,
    previous,
    restart,
  };
}
