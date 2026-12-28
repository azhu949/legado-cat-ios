/**
 * 页脚章节导航条。拖动时只更新滑块，松手才定位，避免 WebView 反复重排。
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
import { darkenReaderColor, type ReaderPalette } from '@/theme/readerTheme';

interface ChapterProgressBarProps {
  /** 本章内进度，0~1 */
  ratio: number;
  palette: ReaderPalette;
  accent: string;
  /** 单页章节没有可跳转的位置 */
  disabled?: boolean;
  canPrevious: boolean;
  canNext: boolean;
  onSeek: (ratio: number) => void;
  onPrevious: () => void;
  onNext: () => void;
}

const BAR_HEIGHT = 14;
const CONTROL_HEIGHT = 44;
const KNOB_SIZE = 14;
const KNOB_RADIUS = KNOB_SIZE / 2;
const KNOB_COLOR = '#FFFFFF';
/** 松手后保留拖动值的时间，等父级把新进度回传上来，避免条回跳 */
const SETTLE_MS = 450;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function ChapterProgressBar({
  ratio,
  palette,
  accent,
  disabled = false,
  canPrevious,
  canNext,
  onSeek,
  onPrevious,
  onNext,
}: ChapterProgressBarProps) {
  const [trackWidth, setTrackWidth] = useState(0);
  const [dragRatio, setDragRatio] = useState<number | null>(null);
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
    const usableWidth = width - KNOB_SIZE;
    return usableWidth > 0 ? clamp01((x - KNOB_RADIUS) / usableWidth) : null;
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
  const usableTrackWidth = Math.max(0, trackWidth - KNOB_SIZE);
  const knobLeft = usableTrackWidth * displayRatio;
  const fillWidth = trackWidth > 0 ? KNOB_RADIUS + knobLeft : 0;
  const progressColor = darkenReaderColor(accent);

  const renderChapterButton = (direction: 'previous' | 'next') => {
    const previous = direction === 'previous';
    const enabled = previous ? canPrevious : canNext;
    const label = previous ? '上一章' : '下一章';
    const color = enabled ? palette.text : palette.mutedText;

    return (
      <Pressable
        onPress={previous ? onPrevious : onNext}
        disabled={!enabled}
        style={({ pressed }) => [
          styles.chapterButton,
          !previous && styles.nextButton,
          !enabled && styles.disabled,
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !enabled }}
      >
        <SymbolView
          name={previous ? 'chevron.left' : 'chevron.right'}
          size={20}
          weight="semibold"
          tintColor={color}
        />
        <AppText
          variant="footnote"
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          style={[styles.chapterLabel, { color }]}
        >
          {label}
        </AppText>
      </Pressable>
    );
  };

  return (
    <View style={styles.row}>
      {renderChapterButton('previous')}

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
        <View pointerEvents="none" style={[styles.track, { backgroundColor: palette.separator }]}>
          <View style={[styles.fill, { backgroundColor: progressColor, width: fillWidth }]} />
        </View>
        <View
          pointerEvents="none"
          style={[styles.knob, { backgroundColor: KNOB_COLOR, left: knobLeft }]}
        />
      </View>

      {renderChapterButton('next')}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chapterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: CONTROL_HEIGHT,
    paddingHorizontal: 4,
    justifyContent: 'center',
  },
  chapterLabel: {
    fontWeight: '600',
  },
  nextButton: {
    flexDirection: 'row-reverse',
  },
  trackHost: {
    flex: 1,
    height: CONTROL_HEIGHT,
    justifyContent: 'center',
  },
  track: {
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: BAR_HEIGHT / 2,
  },
  knob: {
    position: 'absolute',
    top: (CONTROL_HEIGHT - KNOB_SIZE) / 2,
    width: KNOB_SIZE,
    height: KNOB_SIZE,
    borderRadius: KNOB_SIZE / 2,
  },
  pressed: {
    opacity: 0.62,
  },
  disabled: {
    opacity: 0.42,
  },
});
