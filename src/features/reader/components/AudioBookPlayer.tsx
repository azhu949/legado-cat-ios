import { ArrowRightLeft, Captions } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type { Book, Chapter } from '@/domain';
import { useAudioProgress } from '@/features/reader/useAudioProgress';
import { formatVideoTime } from '@/features/reader/utils/videoSource';
import type { ReaderPalette } from '@/theme';

import type { ChapterAudioState } from './ChapterAudioBar';
import { ListeningPlayer } from './ListeningPlayer';
import type { ListeningTimerProps } from './ListeningTimer';
import { PlaybackControls, PlaybackProgress } from './TtsPlaybackControls';
import { ListeningScene } from './TtsScene';

interface Props extends ListeningTimerProps {
  palette: ReaderPalette;
  onRateChange: (rate: number) => void;
  book: Book;
  chapters: readonly Chapter[];
  index: number;
  audio: ChapterAudioState;
  src: string | null;
  error: string | null;
  pending: boolean;
  onBack: () => void;
  onSelect: (index: number) => void;
  onRefresh: () => void;
  onSwitchSource: () => void;
  onCopyUrl?: () => void;
  onPay?: () => void;
  onSourceButton?: (longPress: boolean) => void;
  onExtras?: () => void;
}

/** 进度只在控制区订阅，避免播放期间反复渲染插画和章节列表。 */
function AudioControls({
  palette,
  chapters,
  index,
  audio,
  src,
  error,
  pending,
  onRefresh,
  onSelect,
  compact,
}: Props & { compact: boolean }) {
  const player = pending ? null : audio.player;
  const progress = useAudioProgress(player);
  const duration = Number.isFinite(progress.duration) ? Math.max(0, progress.duration) : 0;
  const time = Number.isFinite(progress.currentTime) ? Math.max(0, progress.currentTime) : 0;
  const failure = error ?? (!pending && !src ? '本章没有可播放的音频地址' : null);
  const canPlay = !!src && !!player && !failure;
  const canSeek = canPlay && duration > 0;

  return (
    <PlaybackControls
      palette={palette}
      compact={compact}
      chapterIndex={index}
      chapterCount={chapters.length}
      onChapter={onSelect}
      paused={!audio.playing}
      toggleLabel={audio.playing ? '暂停章节音频' : '播放章节音频'}
      onToggle={audio.toggle}
      canPlay={canPlay}
      canSeek={canSeek}
      onJump={(seconds) => audio.seek(Math.max(0, Math.min(duration, time + seconds)))}
    >
      {failure ? (
        <View style={styles.status}>
          <AppText
            variant="footnote"
            numberOfLines={2}
            accessibilityLiveRegion="polite"
            style={{ color: palette.text, flexShrink: 1 }}
          >
            {failure}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="重试"
            onPress={onRefresh}
            style={({ pressed }) => [styles.retry, pressed && styles.pressed]}
          >
            <AppText variant="callout" style={{ color: palette.accent }}>
              重试
            </AppText>
          </Pressable>
        </View>
      ) : canSeek ? (
        <PlaybackProgress
          palette={palette}
          playing={audio.playing}
          buffering={progress.loading}
          currentTime={time}
          duration={duration}
          onSeek={audio.seek}
        />
      ) : pending || progress.loading ? (
        <View style={styles.status}>
          <ActivityIndicator color={palette.accent} />
          <AppText
            variant="footnote"
            accessibilityLiveRegion="polite"
            style={{ color: palette.mutedText }}
          >
            {audio.playing ? '正在缓冲' : '正在加载音频'}
          </AppText>
        </View>
      ) : (
        <View style={styles.status}>
          <AppText variant="footnote" style={{ color: palette.mutedText }}>
            {formatVideoTime(time)} / --:--
          </AppText>
        </View>
      )}
    </PlaybackControls>
  );
}

export function AudioBookPlayer(props: Props) {
  const {
    palette,
    book,
    chapters,
    index,
    audio,
    sleepMinutes,
    sleepUntil,
    onSleepChange,
    onBack,
    onSelect,
    onRefresh,
    onSwitchSource,
    onCopyUrl,
    onPay,
    onSourceButton,
    onExtras,
  } = props;
  const chapter = chapters[index];
  const [size, setSize] = useState({ width: 0, height: 0 });
  const openActions = () => {
    Alert.alert(book.title, chapter.title, [
      { text: '重新获取音频', onPress: onRefresh },
      ...(onPay ? [{ text: '购买/解锁', onPress: onPay }] : []),
      ...(onSourceButton
        ? [
            { text: '书源按钮', onPress: () => onSourceButton(false) },
            { text: '书源按钮（长按）', onPress: () => onSourceButton(true) },
          ]
        : []),
      ...(onCopyUrl ? [{ text: '复制播放地址', onPress: onCopyUrl }] : []),
      { text: '取消', style: 'cancel' },
    ]);
  };
  const extrasLabel =
    chapter.lyric && chapter.danmaku ? '歌词与弹幕' : chapter.lyric ? '歌词' : '弹幕';

  return (
    <ListeningPlayer
      mode="audio"
      book={book}
      chapters={chapters}
      chapterIndex={index}
      palette={palette}
      onClose={onBack}
      onMore={openActions}
      onChapter={onSelect}
      sleepMinutes={sleepMinutes}
      sleepUntil={sleepUntil}
      onSleepChange={onSleepChange}
      rate={audio.rate}
      onRateChange={props.onRateChange}
      actions={[
        { label: '换源', Icon: ArrowRightLeft, press: onSwitchSource },
        ...(onExtras ? [{ label: extrasLabel, Icon: Captions, press: onExtras }] : []),
      ]}
      renderControls={(compact) => <AudioControls key={chapter.id} {...props} compact={compact} />}
    >
      <View
        style={styles.scene}
        onLayout={({ nativeEvent: { layout } }) =>
          setSize({ width: layout.width, height: layout.height })
        }
      >
        {size.width > 0 && size.height > 0 ? (
          <ListeningScene
            {...size}
            title={chapter.title}
            author={book.author}
            palette={palette}
            chapterIndex={index}
            chapterCount={chapters.length}
          />
        ) : null}
      </View>
    </ListeningPlayer>
  );
}

const styles = StyleSheet.create({
  scene: { flex: 1 },
  status: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  retry: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  pressed: { opacity: 0.52 },
});
