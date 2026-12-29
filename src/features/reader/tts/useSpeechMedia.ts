import { requireOptionalNativeModule, type NativeModule } from 'expo-modules-core';
import { useEffect, useLayoutEffect, useRef } from 'react';

import type { SpeechPosition } from './speechTimeline';
import type { useReaderTts } from './useReaderTts';

type MediaCommand =
  | { action: 'play' | 'pause' | 'toggle' | 'next' | 'previous' }
  | { action: 'seek'; seconds: number };

interface NowPlaying {
  chapter: string;
  book: string;
  artworkUrl: string;
  chapterIndex: number;
  chapterCount: number;
  switching: boolean;
  playing: boolean;
  currentTime: number;
  duration: number;
}

declare class SpeechMediaModule extends NativeModule<{
  onCommand: (event: MediaCommand) => void;
  onAudioInterruption: () => void;
}> {
  update(info: NowPlaying): Promise<void>;
  clear(): Promise<void>;
}

const media = requireOptionalNativeModule<SpeechMediaModule>('ReadFlowSpeechMedia');
export const usesPlayerCommands = !media;

/** 系统中断独立于锁屏命令，切章时只更新处理函数，不拆掉监听。 */
export function useAudioInterruption(enabled: boolean, onInterrupt: () => void) {
  const handler = useRef(onInterrupt);
  useLayoutEffect(() => {
    handler.current = onInterrupt;
  }, [onInterrupt]);

  useEffect(() => {
    if (!media || !enabled) return;
    const subscription = media.addListener('onAudioInterruption', () => handler.current());
    return () => subscription.remove();
  }, [enabled]);
}

interface MediaSessionOptions {
  speech: ReturnType<typeof useReaderTts>;
  chapter: string;
  book: string;
  artworkUrl?: string | null;
  chapterIndex: number;
  chapterCount: number;
  onChapter: (index: number) => void;
  onSeek: (target: SpeechPosition) => void;
}

/** 锁屏与全屏听书共用整章时间轴和切章逻辑。段落队列可能只包含当前页。 */
export function useSpeechMedia({
  speech: {
    active,
    paused,
    switching,
    current,
    timeline,
    pause,
    resume,
    interrupt,
    lockScreenPlayer,
  },
  chapter,
  book,
  artworkUrl,
  chapterIndex,
  chapterCount,
  onChapter,
  onSeek,
}: MediaSessionOptions) {
  const nativeActive = Boolean(media && (active || switching));
  const cover = artworkUrl?.trim() || '';
  useAudioInterruption(nativeActive, interrupt);

  useEffect(() => {
    if (!media || !active || switching) return;
    const subscription = media.addListener('onCommand', (command) => {
      const { action } = command;
      if (action === 'pause' || (action === 'toggle' && !paused)) pause();
      if (action === 'play' || (action === 'toggle' && paused)) resume();
      if (action === 'next' && chapterIndex + 1 < chapterCount) onChapter(chapterIndex + 1);
      if (action === 'previous' && chapterIndex > 0) onChapter(chapterIndex - 1);
      if (action === 'seek') {
        const target = timeline.locate(command.seconds);
        if (target) onSeek(target);
      }
    });
    return () => subscription.remove();
  }, [
    active,
    chapterCount,
    chapterIndex,
    onChapter,
    onSeek,
    pause,
    paused,
    resume,
    switching,
    timeline,
  ]);

  useEffect(() => {
    if (!media || !nativeActive) return;
    // 系统会按播放速率自行推进。换段立即对齐，长段定时校正合成等待和实际音频时长。
    const sync = () => {
      // 自动续章可能先显示新正文，旧段落的实测时长不能写入新章时间轴。
      const { currentTime, duration } = switching
        ? { currentTime: 0, duration: timeline.duration }
        : timeline.read();
      void media
        .update({
          chapter,
          book,
          artworkUrl: cover,
          chapterIndex,
          chapterCount,
          switching,
          playing: !paused && !switching,
          currentTime,
          duration,
        })
        .catch(() => undefined);
    };
    sync();
    if (paused || switching) return;
    const timer = setInterval(sync, 5000);
    return () => clearInterval(timer);
  }, [
    book,
    chapter,
    chapterCount,
    chapterIndex,
    cover,
    current,
    nativeActive,
    paused,
    switching,
    timeline,
  ]);

  useEffect(() => {
    if (!nativeActive || !media) return;
    return () => {
      void media.clear().catch(() => undefined);
    };
  }, [nativeActive]);

  // Expo Go 的单段播放器只控制已装载的音源，不能接收原生切章命令。
  const player = active ? lockScreenPlayer : null;
  useEffect(() => {
    if (!player) return;
    try {
      player.setActiveForLockScreen(
        true,
        { title: chapter, artist: book, artworkUrl: cover || undefined },
        { isLiveStream: false },
      );
    } catch {
      // 不影响前台朗读。
    }
    return () => {
      try {
        player.clearLockScreenControls();
      } catch {
        // 原生播放器可能已经释放。
      }
    };
  }, [book, chapter, cover, player]);
}
