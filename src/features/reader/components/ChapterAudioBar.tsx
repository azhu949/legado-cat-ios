/**
 * 音频书源章节播放器（缺口 83 升级）。
 *
 * - 播放状态由 useChapterAudio 在阅读页层持有（底栏隐藏 / 打开面板不会中断播放，切章才重建播放器）；
 * - 进度：订阅 expo-audio 的 playbackStatusUpdate（500ms）取 currentTime / duration，自绘可点击、可拖动进度条 seek；
 * - 全屏听书沿用朗读倍速，详情试听单独循环切换档位；
 * - 全屏页和详情试听共用播放器，章节选择与定时等功能仅在全屏页显示；
 * - 后台播放：起播时申请后台播放会话模式（audioSession），暂停 / 结束 / 离开时释放并恢复默认模式，并在播放中注册锁屏媒体信息
 *   （需在 app.json 的 UIBackgroundModes 中启用 audio）。
 */

import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Pause, Play } from 'lucide-react-native';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';

import { AppText } from '@/components/ui/AppText';
import {
  holdBackgroundAudioMode,
  releaseBackgroundAudioMode,
} from '@/features/reader/audioSession';
import { useAudioProgress } from '@/features/reader/useAudioProgress';
import {
  formatVideoTime as formatAudioTime,
  mergePlaybackHeaders,
  parsePlayUrlSource,
} from '@/features/reader/utils/videoSource';
import { useAppTheme, type ReaderPalette } from '@/theme';

/** 音频倍速档位：1x / 1.25x / 1.5x / 2x 循环 */
export const AUDIO_PLAYBACK_RATES = [1, 1.25, 1.5, 2] as const;

/** 下一个倍速档位（到末尾回到 1x） */
export function nextAudioPlaybackRate(rate: number): number {
  const index = (AUDIO_PLAYBACK_RATES as readonly number[]).indexOf(rate);

  return AUDIO_PLAYBACK_RATES[index < 0 ? 0 : (index + 1) % AUDIO_PLAYBACK_RATES.length] ?? 1;
}

/** 倍速文案：1x / 1.25x */
export function formatAudioPlaybackRate(rate: number): string {
  return `${rate}x`;
}

/** 序列化的请求头文本 → 请求头对象（非法内容与非字符串值按空处理） */
function parseHeaderJson(json: string): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(json);

    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const result: Record<string, string> = {};

      Object.entries(parsed as Record<string, unknown>).forEach(([name, value]) => {
        if (typeof value === 'string') {
          result[name] = value;
        }
      });

      return result;
    }
  } catch {
    // 非法表头按空对象处理
  }

  return {};
}

/** 播放中登记锁屏媒体信息 */
function activateAudioLockScreen(player: AudioPlayer, title?: string): void {
  try {
    player.setActiveForLockScreen(true, title ? { title } : undefined);
  } catch {
    // 锁屏控制注册失败不影响播放
  }
}

function clearAudioLockScreen(player: AudioPlayer): void {
  try {
    player.clearLockScreenControls();
  } catch {
    // 播放器可能已释放
  }
}

export interface ChapterAudioOptions {
  /** 正式听书与朗读共用阅读设置，详情试听用独立的临时倍速。 */
  rate?: number;
  /** 即使两章返回同一个播放地址，也要重新建立播放会话。 */
  chapterId?: string;
  /** 正式播放才传入。复用进度表的章内比例，预览不读写进度。 */
  position?: { read: () => number; write: (ratio: number) => void };
  /** 章节标题：写入锁屏媒体信息 */
  title?: string;
  /** 书源请求头（含登录 Cookie）：与地址选项里的 header 合并，选项优先 */
  headers?: Record<string, string>;
  /** 请求头是否已就绪：未就绪时先不创建播放器，避免用空请求头发起请求 */
  ready?: boolean;
  /** 章节地址变化后是否自动开始播放一次（上下章、曲目列表切章、播完自动续章） */
  autoPlay?: boolean;
  /** autoPlay 已生效：调用方据此复位 autoPlay 状态，避免之后手动换章被动自动播放 */
  onAutoPlayConsumed?: () => void;
  /** 一章播放结束（didJustFinish 每次结束只回调一次） */
  onEnded?: () => void;
}

export interface ChapterAudioState {
  /** 当前播放器实例：进度条与歌词 / 弹幕面板据此订阅 currentTime 与 seek */
  player: AudioPlayer | null;
  playing: boolean;
  error: string | null;
  /** 当前倍速（切章后保留） */
  rate: number;
  toggle: () => void;
  /** 主动暂停也会取消仍在等待后台音频会话的起播请求。 */
  pause: () => void;
  seek: (seconds: number) => void;
  cycleRate: () => void;
}

interface AudioSnapshot {
  session: object | null;
  playing: boolean;
  error: string | null;
}

/**
 * 章节音频播放状态。
 *
 * 提升到阅读页层持有，避免底栏隐藏或打开设置时组件卸载导致播放中断；
 * 章节地址变化或阅读页卸载时才销毁播放器。
 */
export function useChapterAudio(
  src: string | null,
  options?: ChapterAudioOptions,
): ChapterAudioState {
  // 预览和阅读器可能同时挂载，各自只释放自己持有的后台播放模式。
  const owner = useId();
  const chapterId = options?.chapterId;
  const position = options?.position;
  const title = options?.title;
  const autoPlay = options?.autoPlay === true;
  const onAutoPlayConsumed = options?.onAutoPlayConsumed;
  const onEnded = options?.onEnded;
  const ready = options?.ready !== false;
  // 请求头按内容序列化：调用方每次渲染新建对象时不会因此重建播放器
  const headersJson = JSON.stringify(options?.headers ?? {});
  const audioSrc = (src ?? '').trim();
  // 每次章节地址或请求头变化生成新的会话标识，旧会话的快照自动失效，避免复用过期状态
  const session = useMemo(
    () => ({ chapterId, src: audioSrc, headers: headersJson, ready }),
    [audioSrc, chapterId, headersJson, ready],
  );
  const [snapshot, setSnapshot] = useState<AudioSnapshot>({
    session: null,
    playing: false,
    error: null,
  });
  const [player, setPlayer] = useState<AudioPlayer | null>(null);
  const [previewRate, setPreviewRate] = useState(1);
  const rate = options?.rate ?? previewRate;
  const playerRef = useRef<AudioPlayer | null>(null);
  const rateRef = useRef(rate);
  const optionsRef = useRef<ChapterAudioOptions>({});
  /** 本次播放结束是否已通知过 onEnded，避免 500ms 状态推送重复触发 */
  const endedNotifiedRef = useRef(false);
  /** 播放请求令牌：播完重播等待 seekTo 完成期间若暂停或切章，旧回调据此失效 */
  const playRequestRef = useRef(0);

  useEffect(() => {
    optionsRef.current = { title, autoPlay, onAutoPlayConsumed, onEnded };
  }, [autoPlay, onAutoPlayConsumed, onEnded, title]);

  // 调速不重建播放器。切章或重试时，新播放器也从这里读取最新倍速。
  useEffect(() => {
    rateRef.current = rate;
    try {
      playerRef.current?.setPlaybackRate(rate, 'high');
    } catch {
      // 播放器已释放
    }
  }, [rate]);

  // 页面卸载时释放后台会话，临时失焦或等待新章节也不应占用音频模式。
  useEffect(
    () => () => {
      releaseBackgroundAudioMode(owner);
    },
    [owner],
  );

  useEffect(() => {
    let active = true;
    let created: AudioPlayer | null = null;

    // 请求头就绪前不建播放器：autoPlay 的消费与建播放器一起推迟到就绪之后，
    // 否则会先用空请求头发起一次注定失败的请求
    if (!ready) {
      releaseBackgroundAudioMode(owner);
      return;
    }

    // autoPlay 的消费与能否创建播放器解耦：本章无地址或创建失败时也复位调用方标记
    if (optionsRef.current.autoPlay === true) {
      const onConsumed = optionsRef.current.onAutoPlayConsumed;

      void Promise.resolve().then(() => {
        if (active) {
          onConsumed?.();
        }
      });
    }

    const parsedSource = parsePlayUrlSource(audioSrc);
    if (!parsedSource || parsedSource.uri === null) {
      const error = parsedSource?.error ?? null;
      releaseBackgroundAudioMode(owner);
      playerRef.current = null;
      void Promise.resolve().then(() => {
        if (!active) {
          return;
        }

        setPlayer(null);
        setSnapshot({ session, playing: false, error });
      });

      return () => {
        active = false;
      };
    }

    // 地址里的 `,{...}` 选项不能带进播放地址：纯地址交给播放器，选项 header 合并进请求头
    const sourceHeaders = mergePlaybackHeaders(parseHeaderJson(headersJson), parsedSource.headers);
    const sourceUri = parsedSource.uri;

    try {
      created = createAudioPlayer(
        Object.keys(sourceHeaders).length > 0
          ? { uri: sourceUri, headers: sourceHeaders }
          : { uri: sourceUri },
        {
          updateInterval: 500,
          keepAudioSessionActive: true,
        },
      );
    } catch {
      created = null;
      // 地址畸形或原生创建失败：写入错误快照，播放条据此显示提示，避免点击播放无反馈
      void Promise.resolve().then(() => {
        if (active) {
          setSnapshot({
            session,
            playing: false,
            error: '音频播放失败，请检查章节地址是否可用。',
          });
        }
      });
    }

    playerRef.current = created;
    // 播完后重新打开会收到原生播放器的初始零点。用户重播或拖动前保留完成进度。
    let resume = position?.read() ?? 0;
    endedNotifiedRef.current = resume === 1;

    if (created) {
      // 切章后沿用之前选择的倍速
      try {
        created.setPlaybackRate(rateRef.current, 'high');
      } catch {
        // 设置倍速失败不影响播放
      }
    }

    // 时长就绪后只恢复一次。等待 seek 完成时忽略原生层上报的旧位置。
    let restoring = false;
    const updatePosition = (status: AudioPlayer['currentStatus']) => {
      if (!position || !created || restoring || status.error || status.isLive) return;
      const { duration, currentTime } = status;
      if (status.didJustFinish || endedNotifiedRef.current) {
        position.write(1);
        return;
      }
      if (!status.isLoaded || !Number.isFinite(duration) || duration <= 0) return;
      if (resume > 0 && resume < 1) {
        const seconds = resume * duration;
        resume = 0;
        restoring = true;
        void created
          .seekTo(seconds)
          .catch(() => undefined)
          .finally(() => {
            restoring = false;
          });
      } else if (Number.isFinite(currentTime)) {
        position.write(Math.max(0, Math.min(1, currentTime / duration)));
      }
    };
    const subscription = created?.addListener('playbackStatusUpdate', (status) => {
      if (!active) return;
      updatePosition(status);
      const nextError = status.error ? '音频播放失败，请检查章节地址是否可用。' : null;
      const finished = !nextError && Boolean(status.didJustFinish);
      const nextPlaying = nextError || finished ? false : Boolean(status.playing);

      if (finished) {
        if (!endedNotifiedRef.current) {
          endedNotifiedRef.current = true;
          void Promise.resolve().then(() => {
            if (active) optionsRef.current.onEnded?.();
          });
        }
      } else if (status.playing) {
        endedNotifiedRef.current = false;
      }

      // 播放结束或出错时释放后台会话模式；自动续章会在下一章起播时重新申请
      if (nextError || finished) {
        if (created) {
          clearAudioLockScreen(created);
        }

        releaseBackgroundAudioMode(owner);
      }

      setSnapshot((previous) => {
        const base =
          previous.session === session ? previous : { session, playing: false, error: null };
        // 错误恢复且正在播放时清空旧提示；暂停 / 未起播时保留本地 catch 写入的错误提示
        const nextErrorValue = nextError ?? (nextPlaying ? null : base.error);

        // 高频状态推送只在会话 / 播放态 / 错误态真正变化时才写新快照，避免阅读页 2Hz 重渲染
        if (
          previous.session === session &&
          previous.playing === nextPlaying &&
          previous.error === nextErrorValue
        ) {
          return previous;
        }

        return {
          session,
          playing: nextPlaying,
          error: nextErrorValue,
        };
      });
    });

    if (created && position) updatePosition(created.currentStatus);

    // 新会话未自动续播或创建失败时释放旧章节的后台会话持有；
    // 自动续播保持持有直到新章节起播，避免切章时先降级回默认模式
    if (!created || optionsRef.current.autoPlay !== true) {
      releaseBackgroundAudioMode(owner);
    }

    if (created && optionsRef.current.autoPlay === true) {
      const currentPlayer = created;
      const request = (playRequestRef.current += 1);

      void (async () => {
        await holdBackgroundAudioMode(owner).catch(() => undefined);

        if (!active || playerRef.current !== currentPlayer || playRequestRef.current !== request) {
          return;
        }

        try {
          currentPlayer.play();
          activateAudioLockScreen(currentPlayer, optionsRef.current.title);
          void Promise.resolve().then(() => {
            if (active) {
              setSnapshot({ session, playing: true, error: null });
            }
          });
        } catch {
          releaseBackgroundAudioMode(owner);
          void Promise.resolve().then(() => {
            if (active) {
              setSnapshot({ session, playing: false, error: '音频播放失败，请稍后重试。' });
            }
          });
        }
      })();
    }

    void Promise.resolve().then(() => {
      if (active) {
        setPlayer(created);
      }
    });

    return () => {
      active = false;
      playRequestRef.current += 1;
      subscription?.remove();
      playerRef.current = null;
      void Promise.resolve().then(() => {
        setPlayer((current) => (current === created ? null : current));
      });

      if (created) {
        clearAudioLockScreen(created);

        try {
          created.pause();
        } catch {
          // 暂停失败仍要释放播放器
        }
        try {
          created.remove();
        } catch {
          // 播放器可能已被释放
        }
      }
    };
  }, [audioSrc, headersJson, owner, position, ready, session]);

  const playing = snapshot.session === session ? snapshot.playing : false;
  const error = snapshot.session === session ? snapshot.error : null;

  const pause = useCallback(() => {
    playRequestRef.current += 1;
    const current = playerRef.current;
    if (!current) return;
    try {
      current.pause();
      clearAudioLockScreen(current);
      setSnapshot((last) => (last.playing ? { ...last, playing: false } : last));
    } catch {
      setSnapshot((last) => ({ ...last, playing: false, error: '暂停失败，请重试。' }));
    } finally {
      releaseBackgroundAudioMode(owner);
    }
  }, [owner]);

  const toggle = useCallback(() => {
    const current = playerRef.current;

    if (!current || !audioSrc) {
      return;
    }

    try {
      if (playing) {
        pause();
        return;
      }

      const request = (playRequestRef.current += 1);
      const shouldRestart = endedNotifiedRef.current;

      void (async () => {
        await holdBackgroundAudioMode(owner).catch(() => undefined);

        if (playerRef.current !== current || playRequestRef.current !== request) {
          return;
        }

        try {
          if (shouldRestart) {
            // 播放结束后再次点播放：等 seekTo(0) 完成再起播，避免从末尾起播又被结束
            try {
              await current.seekTo(0);
            } catch {
              // seek 失败仍尝试播放，由原生状态回推结果
            }

            if (playerRef.current !== current || playRequestRef.current !== request) {
              return;
            }
          }

          endedNotifiedRef.current = false;
          current.setPlaybackRate(rateRef.current, 'high');
          current.play();
          activateAudioLockScreen(current, optionsRef.current.title);
          setSnapshot({ session, playing: true, error: null });
        } catch {
          releaseBackgroundAudioMode(owner);
          setSnapshot({
            session,
            playing: false,
            error: '音频播放失败，请稍后重试。',
          });
        }
      })();
    } catch {
      releaseBackgroundAudioMode(owner);
      setSnapshot({
        session,
        playing: false,
        error: '音频播放失败，请稍后重试。',
      });
    }
  }, [audioSrc, owner, pause, playing, session]);

  const seek = useCallback(
    (seconds: number) => {
      const current = playerRef.current;

      if (!current || !Number.isFinite(seconds)) {
        return;
      }

      endedNotifiedRef.current = false;

      try {
        const duration = current.duration;
        const target = Math.max(0, duration > 0 ? Math.min(duration, seconds) : seconds);
        void current.seekTo(target).catch(() => undefined);
        if (position && duration > 0) position.write(target / duration);
      } catch {
        // 播放器已释放
      }
    },
    [position],
  );

  const cycleRate = useCallback(() => {
    setPreviewRate(nextAudioPlaybackRate);
  }, []);

  return { player, playing, error, rate, toggle, pause, seek, cycleRate };
}

export interface ChapterAudioBarProps {
  pending?: boolean;
  chapterTitle: string;
  /** 音频章节播放地址（章节 resourceUrl，缺省回落章节内容地址） */
  src: string | null;
  palette: Pick<ReaderPalette, 'toolbar' | 'separator' | 'text' | 'mutedText'>;
  /** 阅读配色里没有语义强调色，由调用方传入主题强调色 */
  accent: string;
  playing: boolean;
  error: string | null;
  onToggle: () => void;
  /** 播放器实例：订阅进度；为空时只显示静态状态 */
  player?: AudioPlayer | null;
  /** 当前倍速，默认 1 */
  rate?: number;
  onSeek?: (seconds: number) => void;
  onCycleRate?: () => void;
}

/** 详情页单章试听。完整书籍的播放与选章由 AudioBookPlayer 提供。 */
export function ChapterAudioBar({
  pending = false,
  chapterTitle,
  src,
  palette,
  accent,
  playing,
  error,
  onToggle,
  player = null,
  rate = 1,
  onSeek,
  onCycleRate,
}: ChapterAudioBarProps) {
  const audioSrc = (src ?? '').trim();
  const progress = useAudioProgress(player);
  const duration = progress.duration;
  const currentTime = progress.currentTime;
  const theme = useAppTheme();
  const [trackWidth, setTrackWidth] = useState(0);
  const [dragRatio, setDragRatio] = useState<number | null>(null);
  const trackWidthRef = useRef(0);
  const dragRatioRef = useRef<number | null>(null);

  const handleTrackLayout = useCallback((event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;

    trackWidthRef.current = width;
    setTrackWidth(width);
  }, []);

  const ratioFromX = useCallback((x: number): number | null => {
    const width = trackWidthRef.current;

    return width > 0 ? Math.min(1, Math.max(0, x / width)) : null;
  }, []);

  const handleSeekGrant = useCallback(
    (event: GestureResponderEvent) => {
      if (duration <= 0) {
        return;
      }

      const next = ratioFromX(event.nativeEvent.locationX);

      if (next === null) {
        return;
      }

      dragRatioRef.current = next;
      setDragRatio(next);
    },
    [duration, ratioFromX],
  );

  const handleSeekMove = useCallback(
    (event: GestureResponderEvent) => {
      if (dragRatioRef.current === null) {
        return;
      }

      const next = ratioFromX(event.nativeEvent.locationX);

      if (next === null) {
        return;
      }

      dragRatioRef.current = next;
      setDragRatio(next);
    },
    [ratioFromX],
  );

  const handleSeekRelease = useCallback(() => {
    const value = dragRatioRef.current;

    dragRatioRef.current = null;
    setDragRatio(null);

    if (value !== null && duration > 0) {
      onSeek?.(value * duration);
    }
  }, [duration, onSeek]);

  const progressRatio =
    dragRatio ?? (duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0);
  const fillWidth = trackWidth * progressRatio;
  const canPlay = !!audioSrc && !!player && !error;
  const seekable = canPlay && duration > 0 && !!onSeek;
  const loading = pending || (canPlay && progress.loading);
  const jump = (seconds: number) => {
    if (seekable) onSeek(Math.max(0, Math.min(duration, currentTime + seconds)));
  };

  return (
    <View style={{ gap: 8 }}>
      <AppText
        variant="headline"
        numberOfLines={2}
        style={{ color: palette.text, textAlign: 'center' }}
      >
        {chapterTitle || '章节音频'}
      </AppText>
      <View
        style={styles.trackHost}
        onLayout={handleTrackLayout}
        onStartShouldSetResponder={() => seekable}
        onMoveShouldSetResponder={() => seekable}
        onResponderTerminationRequest={() => false}
        onResponderGrant={handleSeekGrant}
        onResponderMove={handleSeekMove}
        onResponderRelease={handleSeekRelease}
        onResponderTerminate={handleSeekRelease}
        accessible
        accessibilityRole="adjustable"
        accessibilityState={{ disabled: !seekable }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) =>
          jump(nativeEvent.actionName === 'increment' ? 15 : -15)
        }
        accessibilityLabel="音频播放进度"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(progressRatio * 100) }}
      >
        <View
          pointerEvents="none"
          style={[styles.trackBar, { backgroundColor: palette.separator }]}
        >
          <View style={[styles.trackFill, { backgroundColor: accent, width: fillWidth }]} />
        </View>
      </View>
      <View style={styles.timeRow}>
        <AppText variant="footnote" style={{ color: palette.mutedText }}>
          {formatAudioTime(dragRatio === null ? currentTime : dragRatio * duration)}
        </AppText>
        <AppText variant="footnote" style={{ color: palette.mutedText }}>
          {formatAudioTime(duration)}
        </AppText>
      </View>
      {loading || error || !audioSrc ? (
        <AppText
          variant="footnote"
          accessibilityLiveRegion="polite"
          style={{ color: palette.mutedText, textAlign: 'center' }}
        >
          {error ?? (loading ? '正在加载音频' : '本章没有可播放的音频地址')}
        </AppText>
      ) : null}
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="后退 15 秒"
          disabled={!seekable}
          onPress={() => jump(-15)}
          style={[styles.skipButton, { opacity: seekable ? 1 : 0.35 }]}
        >
          <AppText variant="callout" style={{ color: palette.text }}>
            −15s
          </AppText>
        </Pressable>
        <Pressable
          onPress={onToggle}
          disabled={!canPlay}
          accessibilityRole="button"
          accessibilityLabel={playing ? '暂停章节音频' : '播放章节音频'}
          style={[styles.playButton, { backgroundColor: accent, opacity: canPlay ? 1 : 0.4 }]}
        >
          {playing ? (
            <Pause size={28} color={theme.colors.onAccent} />
          ) : (
            <Play size={28} color={theme.colors.onAccent} />
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="前进 15 秒"
          disabled={!seekable}
          onPress={() => jump(15)}
          style={[styles.skipButton, { opacity: seekable ? 1 : 0.35 }]}
        >
          <AppText variant="callout" style={{ color: palette.text }}>
            +15s
          </AppText>
        </Pressable>
      </View>
      <View style={styles.row}>
        {onCycleRate ? (
          <Pressable
            onPress={onCycleRate}
            accessibilityRole="button"
            accessibilityLabel="切换播放倍速"
            accessibilityValue={{ text: formatAudioPlaybackRate(rate) }}
            style={styles.action}
          >
            <AppText variant="callout" style={{ color: palette.text }}>
              倍速 {formatAudioPlaybackRate(rate)}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  skipButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  trackHost: {
    height: 20,
    justifyContent: 'center',
  },
  trackBar: {
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
  },
  trackFill: {
    height: 3,
    borderRadius: 2,
  },
});
