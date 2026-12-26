/**
 * 页脚章节导航条：左右是上一章 / 下一章图标，中间是可拖动的细进度条。
 *
 * 拖动时只在条上方浮出页码提示，松手才回调 onSeek 真正定位，
 * 避免拖动过程中反复让 WebView 重排。
 */

import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { withReaderColorAlpha, type ReaderPalette } from '@/theme/readerTheme';

interface ChapterProgressBarProps {
  /** 本章内进度，0~1 */
  ratio: number;
  /** 拖动中的提示文案，入参是 0~1 的比例 */
  formatLabel: (ratio: number) => string;
  palette: ReaderPalette;
  accent: string;
  /** 当前章节标题，用于把拖动条和章节上下文放在同一块区域里 */
  chapterTitle?: string;
  /** 全书阅读进度，放在标题左侧，避免重复章节编号 */
  bookProgressLabel?: string;
  /** 单页章节没有可跳转的位置 */
  disabled?: boolean;
  canPrevious: boolean;
  canNext: boolean;
  onSeek: (ratio: number) => void;
  onPrevious: () => void;
  onNext: () => void;
}

const BAR_HEIGHT = 3;
/** 触摸区高度：条本身很细，靠上下留白扩大命中范围 */
const TRACK_LINE_HEIGHT = 20;
const KNOB_SIZE = 9;
const BUBBLE_WIDTH = 92;
/** 松手后保留拖动值的时间，等父级把新进度回传上来，避免条回跳 */
const SETTLE_MS = 450;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function ChapterProgressBar({
  ratio,
  formatLabel,
  palette,
  accent,
  chapterTitle = '',
  bookProgressLabel = '全书 —',
  disabled = false,
  canPrevious,
  canNext,
  onSeek,
  onPrevious,
  onNext,
}: ChapterProgressBarProps) {
  const [trackWidth, setTrackWidth] = useState(0);
  const [dragRatio, setDragRatio] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const widthRef = useRef(0);
  const dragRatioRef = useRef<number | null>(null);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    widthRef.current = width;
    setTrackWidth(width);
  }, []);

  const ratioFromX = useCallback((x: number): number | null => {
    const width = widthRef.current;
    return width > 0 ? clamp01(x / width) : null;
  }, []);

  const handleGrant = useCallback(
    (event: GestureResponderEvent) => {
      if (disabled) {
        return;
      }

      if (settleTimerRef.current) {
        clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }

      const next = ratioFromX(event.nativeEvent.locationX);

      if (next === null) {
        return;
      }

      dragRatioRef.current = next;
      setDragRatio(next);
      setDragging(true);
    },
    [disabled, ratioFromX],
  );

  const handleMove = useCallback(
    (event: GestureResponderEvent) => {
      if (disabled || dragRatioRef.current === null) {
        return;
      }

      const next = ratioFromX(event.nativeEvent.locationX);

      if (next === null) {
        return;
      }

      dragRatioRef.current = next;
      setDragRatio(next);
    },
    [disabled, ratioFromX],
  );

  const handleRelease = useCallback(() => {
    const value = dragRatioRef.current;

    setDragging(false);

    if (value === null) {
      return;
    }

    onSeek(value);

    if (settleTimerRef.current) {
      clearTimeout(settleTimerRef.current);
    }

    settleTimerRef.current = setTimeout(() => {
      settleTimerRef.current = null;
      dragRatioRef.current = null;
      setDragRatio(null);
    }, SETTLE_MS);
  }, [onSeek]);

  useEffect(
    () => () => {
      if (settleTimerRef.current) {
        clearTimeout(settleTimerRef.current);
      }
    },
    [],
  );

  const displayRatio = clamp01(dragRatio ?? ratio);
  const fillWidth = trackWidth * displayRatio;
  const knobLeft = Math.min(
    Math.max(fillWidth - KNOB_SIZE / 2, 0),
    Math.max(0, trackWidth - KNOB_SIZE),
  );
  const bubbleLeft = Math.min(
    Math.max(fillWidth - BUBBLE_WIDTH / 2, 0),
    Math.max(0, trackWidth - BUBBLE_WIDTH),
  );
  return (
    <View style={styles.row}>
      <Pressable
        onPress={onPrevious}
        disabled={!canPrevious}
        hitSlop={10}
        style={({ pressed }) => [
          styles.chapterButton,
          {
            backgroundColor: withReaderColorAlpha(palette.text, 0.06),
            borderColor: palette.separator,
          },
          !canPrevious && styles.disabled,
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel="上一章"
      >
        <SymbolView
          name="arrow.left"
          size={16}
          weight="semibold"
          tintColor={canPrevious ? palette.text : palette.mutedText}
        />
      </Pressable>

      <View
        style={[styles.trackHost, disabled && styles.disabled]}
        onLayout={handleLayout}
        onStartShouldSetResponder={() => !disabled}
        onMoveShouldSetResponder={() => !disabled}
        onResponderTerminationRequest={() => false}
        onResponderGrant={handleGrant}
        onResponderMove={handleMove}
        onResponderRelease={handleRelease}
        onResponderTerminate={handleRelease}
        accessibilityRole="adjustable"
        accessibilityLabel="章节进度"
        accessibilityHint="拖动可跳转本章"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(displayRatio * 100) }}
      >
        <View style={styles.trackHeader} pointerEvents="none">
          <View style={styles.headerSlot}>
            <AppText numberOfLines={1} style={[styles.bookProgress, { color: palette.mutedText }]}>
              {bookProgressLabel}
            </AppText>
          </View>
          <View style={[styles.headerSlot, styles.headerSlotCenter]}>
            <AppText numberOfLines={1} style={[styles.chapterTitle, { color: palette.text }]}>
              {chapterTitle || '当前章节'}
            </AppText>
          </View>
          <View style={[styles.headerSlot, styles.headerSlotRight]}>
            <AppText numberOfLines={1} style={[styles.progressLabel, { color: palette.mutedText }]}>
              {formatLabel(displayRatio) || '—'}
            </AppText>
          </View>
        </View>
        <View style={styles.trackLine} pointerEvents="none">
          <View style={[styles.track, { backgroundColor: palette.separator }]}>
            <View style={[styles.fill, { backgroundColor: accent, width: fillWidth }]} />
          </View>

          <View
            pointerEvents="none"
            style={[styles.knob, { backgroundColor: accent, left: knobLeft }]}
          />

          {dragging && trackWidth > 0 ? (
            <View
              pointerEvents="none"
              style={[
                styles.bubble,
                {
                  left: bubbleLeft,
                  backgroundColor: palette.toolbar,
                  borderColor: palette.separator,
                },
              ]}
            >
              <AppText numberOfLines={1} style={{ color: palette.text, fontSize: 12 }}>
                {formatLabel(displayRatio)}
              </AppText>
            </View>
          ) : null}
        </View>
      </View>

      <Pressable
        onPress={onNext}
        disabled={!canNext}
        hitSlop={10}
        style={({ pressed }) => [
          styles.chapterButton,
          {
            backgroundColor: withReaderColorAlpha(palette.text, 0.06),
            borderColor: palette.separator,
          },
          !canNext && styles.disabled,
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel="下一章"
      >
        <SymbolView
          name="arrow.right"
          size={16}
          weight="semibold"
          tintColor={canNext ? palette.text : palette.mutedText}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    gap: 8,
  },
  chapterButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackHost: {
    flex: 1,
    height: 44,
    justifyContent: 'flex-end',
    overflow: 'visible',
  },
  trackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  headerSlot: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-start',
  },
  headerSlotCenter: {
    alignItems: 'center',
  },
  headerSlotRight: {
    alignItems: 'flex-end',
  },
  bookProgress: {
    flexShrink: 1,
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  progressLabel: {
    fontSize: 10,
    lineHeight: 13,
    fontVariant: ['tabular-nums'],
  },
  chapterTitle: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  trackLine: {
    width: '100%',
    height: TRACK_LINE_HEIGHT,
    justifyContent: 'center',
  },
  track: {
    height: 4,
    borderRadius: BAR_HEIGHT / 2,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: BAR_HEIGHT / 2,
  },
  knob: {
    position: 'absolute',
    top: (TRACK_LINE_HEIGHT - KNOB_SIZE) / 2,
    width: KNOB_SIZE,
    height: KNOB_SIZE,
    borderRadius: KNOB_SIZE / 2,
  },
  bubble: {
    position: 'absolute',
    bottom: TRACK_LINE_HEIGHT - 6,
    width: BUBBLE_WIDTH,
    paddingVertical: 4,
    alignItems: 'center',
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pressed: {
    opacity: 0.62,
  },
  disabled: {
    opacity: 0.42,
  },
});
