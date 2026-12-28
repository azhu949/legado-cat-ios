import { Pause, Play, X } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Book } from '@/domain';
import { BookCover } from '@/features/bookshelf/components/BookCover';
import type { ReaderPalette } from '@/theme/readerTheme';

interface TtsBarProps {
  book: Book;
  palette: ReaderPalette;
  paused: boolean;
  bottom: number;
  left: number;
  onToggle: () => void;
  onStop: () => void;
  onOpenFullscreen: () => void;
}

const coverSize = 40;

/** 与正文工具栏一起显示，收起时不影响朗读。 */
export function TtsBar({
  book,
  palette,
  paused,
  bottom,
  left,
  onToggle,
  onStop,
  onOpenFullscreen,
}: TtsBarProps) {
  const Toggle = paused ? Play : Pause;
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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={paused ? '继续朗读' : '暂停朗读'}
        onPress={onToggle}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Toggle size={22} color={palette.text} fill={palette.text} />
      </Pressable>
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
  button: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  cover: { width: coverSize, height: coverSize, borderRadius: coverSize / 2, overflow: 'hidden' },
  pressed: { opacity: 0.5 },
});
