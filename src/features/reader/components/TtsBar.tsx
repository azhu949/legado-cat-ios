import { Pause, Play, X } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import type { Book } from '@/domain';
import { BookCover } from '@/features/bookshelf/components/BookCover';
import { useSpeechProgress } from '@/features/reader/tts/useSpeechProgress';
import type { TtsPlaybackProps } from './TtsPlaybackControls';

type PlaybackButtonProps = Pick<
  TtsPlaybackProps,
  'palette' | 'timeline' | 'paragraph' | 'paused' | 'onToggle'
>;

interface TtsBarProps extends PlaybackButtonProps {
  book: Book;
  bottom: number;
  left: number;
  onStop: () => void;
  onOpenFullscreen: () => void;
}

const coverSize = 40;
const buttonSize = 44;
const center = buttonSize / 2;
const ring = { cx: center, cy: center, r: 17, strokeWidth: 2, fill: 'none' };
const circumference = 2 * Math.PI * ring.r;

function PlaybackButton({ palette, timeline, paragraph, paused, onToggle }: PlaybackButtonProps) {
  const { position } = useSpeechProgress(timeline, paragraph, paused);
  const { currentTime, duration } = position;
  const progress = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;
  const Toggle = paused ? Play : Pause;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={paused ? '继续朗读' : '暂停朗读'}
      accessibilityValue={
        duration > 0 ? { text: `本章已读 ${Math.round(progress * 100)}%` } : undefined
      }
      onPress={onToggle}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Svg
        width={buttonSize}
        height={buttonSize}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      >
        <Circle {...ring} stroke={palette.text} strokeOpacity={0.2} />
        {progress > 0 && (
          <Circle
            {...ring}
            stroke={palette.accent}
            strokeLinecap="round"
            strokeDasharray={[circumference, circumference]}
            strokeDashoffset={circumference * (1 - progress)}
            rotation={-90}
            originX={center}
            originY={center}
          />
        )}
      </Svg>
      <Toggle
        size={20}
        color={palette.text}
        fill={palette.text}
        style={paused && { marginLeft: 2 }}
      />
    </Pressable>
  );
}

/** 与正文工具栏一起显示，收起时不影响朗读。 */
export function TtsBar({ book, bottom, left, onStop, onOpenFullscreen, ...playback }: TtsBarProps) {
  const { palette } = playback;
  return (
    <View
      style={[
        styles.bar,
        {
          bottom,
          left,
          backgroundColor: palette.background,
          borderColor: palette.separator,
          shadowColor: palette.shadow,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`打开《${book.title}》播放页`}
        onPress={onOpenFullscreen}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <View style={styles.cover}>
          <BookCover
            title={book.title}
            coverUrl={book.coverUrl}
            width={coverSize}
            height={coverSize}
            borderRadius={coverSize / 2}
          />
        </View>
      </Pressable>
      <PlaybackButton {...playback} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="关闭播放器并停止朗读"
        onPress={onStop}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <X size={20} color={palette.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    zIndex: 20,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 25,
    padding: 3,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
  },
  button: { width: buttonSize, height: buttonSize, justifyContent: 'center', alignItems: 'center' },
  cover: { width: coverSize, height: coverSize, borderRadius: coverSize / 2, overflow: 'hidden' },
  pressed: { opacity: 0.5 },
});
