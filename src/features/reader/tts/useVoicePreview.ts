import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { holdBackgroundAudioMode, releaseBackgroundAudioMode } from '../audioSession';
import { requestEdgeTtsAudio } from './edgeTts';
import { deleteTtsAudioFile, requestHttpTtsAudio, type HttpTtsRequestConfig } from './httpTts';
import { requestMimoTtsAudio } from './mimoTts';
import { resolveSpeechVoice } from './systemVoices';
import { useAudioInterruption } from './useSpeechMedia';

export type VoiceSample =
  | { engine: 'system' | 'edge'; id: string }
  | { engine: 'mimo'; id: string; draftKey?: string }
  | { engine: 'http'; id: string; config: HttpTtsRequestConfig };

interface PreviewState {
  id: string;
  engine: VoiceSample['engine'];
  status: 'loading' | 'playing';
}

interface Session {
  controller: AbortController;
  uri?: string;
  player?: AudioPlayer;
  subscription?: { remove: () => void };
  speaking?: boolean;
  timeout?: ReturnType<typeof setTimeout>;
  resume?: () => void;
}

const SAMPLE = '清晨，阳光透过窗户洒在书页上。新的一章，就这样开始了。';
const ENGLISH_SAMPLE =
  'The morning sun shone through the window. A new chapter was about to begin.';

/** 只合成固定例句。试听独占一个短期会话，不改朗读队列、选中音色或正文缓存。 */
export function useVoicePreview(owner: string) {
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const current = useRef<Session | null>(null);

  const dispose = useCallback(() => {
    const session = current.current;
    if (!session) return;
    current.current = null;
    clearTimeout(session.timeout);
    session.controller.abort();
    session.subscription?.remove();
    if (session.speaking) void Speech.stop().catch(() => undefined);
    try {
      session.player?.pause();
      session.player?.remove();
    } finally {
      if (session.uri) deleteTtsAudioFile(session.uri);
      releaseBackgroundAudioMode(owner);
    }
  }, [owner]);

  const cancel = useCallback(() => {
    if (!current.current) return;
    const resume = current.current.resume;
    dispose();
    setPreview(null);
    return resume;
  }, [dispose]);

  const stop = useCallback(() => {
    const resume = cancel();
    resume?.();
  }, [cancel]);

  useEffect(() => dispose, [dispose]);
  useAudioInterruption(preview !== null, cancel);

  const listen = async (
    sample: VoiceSample,
    rate = 1,
    suspend?: () => (() => void) | undefined,
  ) => {
    // 连续换试听项时沿用第一次暂停前的状态，中间不恢复正文。
    const resume = current.current ? current.current.resume : suspend?.();
    dispose();
    const session: Session = { controller: new AbortController(), resume };
    const { signal } = session.controller;
    const { id, engine } = sample;
    current.current = session;
    setPreview({ id, engine, status: 'loading' });

    const fail = (message: string) => {
      if (signal.aborted) return;
      stop();
      Alert.alert('试听失败', message);
    };
    const started = () => {
      if (signal.aborted) return;
      clearTimeout(session.timeout);
      setPreview({ id, engine, status: 'playing' });
    };
    const guardStart = () => {
      session.timeout = setTimeout(() => fail('音频未能播放，请重试。'), 8000);
    };

    try {
      if (sample.engine === 'system') {
        await holdBackgroundAudioMode(owner);
        if (signal.aborted) return;
        guardStart();
        const voice = await resolveSpeechVoice(id);
        if (signal.aborted) return;
        session.speaking = true;
        Speech.speak(SAMPLE, {
          ...voice,
          rate,
          useApplicationAudioSession: true,
          onStart: started,
          onDone: () => {
            if (signal.aborted) return;
            session.speaking = false;
            stop();
          },
          onStopped: () => {
            if (!signal.aborted) cancel();
          },
          onError: () => fail('系统语音不可用，请检查语音设置。'),
        });
        return;
      }

      const uri =
        sample.engine === 'mimo'
          ? await requestMimoTtsAudio(
              id,
              /^[A-Z]/.test(id) ? ENGLISH_SAMPLE : SAMPLE,
              sample.draftKey,
              signal,
            )
          : sample.engine === 'http'
            ? await requestHttpTtsAudio(sample.config, SAMPLE, rate, signal)
            : await requestEdgeTtsAudio(id, SAMPLE, rate, signal);
      if (signal.aborted) {
        // 取消时文件可能还在写入，原会话已经释放。
        deleteTtsAudioFile(uri);
        return;
      }
      session.uri = uri;
      await holdBackgroundAudioMode(owner);
      if (signal.aborted) return;
      const player = createAudioPlayer({ uri });
      session.player = player;
      if (engine === 'mimo' && rate !== 1) player.setPlaybackRate(rate, 'high');
      let playing = false;
      guardStart();
      session.subscription = player.addListener('playbackStatusUpdate', (event) => {
        if (signal.aborted) return;
        if (event.error) {
          fail('无法播放返回的音频，请重试。');
        } else if (event.didJustFinish) {
          stop();
        } else if (event.playing && !playing) {
          playing = true;
          started();
        } else if (
          playing &&
          event.timeControlStatus === 'paused' &&
          !event.isBuffering &&
          !player.playing
        ) {
          if (event.currentTime < event.duration - 0.1) {
            // Expo Go 没有原生中断通知，中途暂停时不自动恢复正文。
            cancel();
            return;
          }
          // 末尾的暂停状态可能早于 didJustFinish。只由完成通知续播，超时按中断处理。
          playing = false;
          session.timeout = setTimeout(() => {
            if (!signal.aborted && !player.playing) cancel();
          }, 500);
        }
      });
      player.play();
    } catch (error) {
      if (signal.aborted) return;
      // 自定义接口的错误可能包含返回正文，避免在试听弹窗中回显。
      fail(
        engine === 'http'
          ? '请检查 HTTP 接口配置、网络与音频格式。'
          : error instanceof Error
            ? error.message
            : '请检查语音配置与网络。',
      );
    }
  };

  return { preview, listen, stop, cancel };
}
