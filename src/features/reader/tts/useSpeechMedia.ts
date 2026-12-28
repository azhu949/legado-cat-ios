import type { AudioPlayer } from 'expo-audio';
import { requireOptionalNativeModule, type NativeModule } from 'expo-modules-core';
import { useEffect } from 'react';
import { Platform } from 'react-native';

type MediaAction = 'play' | 'pause' | 'toggle';

declare class SpeechMediaModule extends NativeModule<{
  onCommand: (event: { action: MediaAction }) => void;
}> {
  update(chapter: string, book: string, playing: boolean): Promise<void>;
  clear(): Promise<void>;
}

const media =
  Platform.OS === 'ios'
    ? requireOptionalNativeModule<SpeechMediaModule>('ReadFlowSpeechMedia')
    : null;

interface MediaSessionOptions {
  active: boolean;
  paused: boolean;
  chapter: string;
  book: string;
  player: AudioPlayer;
  online: boolean;
  hasPlayerSource: boolean;
  pause: () => void;
  resume: () => void;
}

/** 控制整次朗读，包含没有底层音频播放器的系统语音。暂停保留媒体卡片。 */
export function useSpeechMedia({
  active,
  paused,
  chapter,
  book,
  player,
  online,
  hasPlayerSource,
  pause,
  resume,
}: MediaSessionOptions) {
  // iOS 原生会话由队列处理播放命令。Expo Go 只能直接播放已装载的音源。
  const playerControls = usesPlayerCommands && online && (Platform.OS !== 'ios' || hasPlayerSource);

  useEffect(() => {
    if (!active || !media) return;
    const subscription = media.addListener('onCommand', ({ action }) => {
      if (action === 'pause' || (action === 'toggle' && !paused)) pause();
      if (action === 'play' || (action === 'toggle' && paused)) resume();
    });
    return () => subscription.remove();
  }, [active, pause, paused, resume]);

  useEffect(() => {
    if (!active) return;
    if (media) {
      void media.update(chapter || '正在朗读', book, !paused).catch(() => undefined);
    } else if (playerControls) {
      // Expo Go 等不包含本地模块的环境，仍可用音频播放器的媒体控件。
      try {
        player.setActiveForLockScreen(
          true,
          { title: chapter, artist: book },
          { isLiveStream: true },
        );
      } catch {
        // 不影响前台朗读。
      }
    }
  }, [active, book, chapter, paused, player, playerControls]);

  useEffect(() => {
    if (!active) return;
    return () => {
      if (media) {
        void media.clear().catch(() => undefined);
      } else if (playerControls) {
        try {
          player.clearLockScreenControls();
        } catch {
          // 原生播放器可能已经释放。
        }
      }
    };
  }, [active, player, playerControls]);
}

export const usesPlayerCommands = !media && Platform.OS !== 'web';
