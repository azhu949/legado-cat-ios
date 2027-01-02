import { BookOpenText, Music2 } from 'lucide-react-native';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type { Book, Chapter } from '@/domain';
import { useReaderPanelColors } from '@/features/reader/components/ReaderSettingsControls';
import type { TtsPage } from '@/features/reader/components/TtsPanel';
import { TtsVoiceEntry, type VoiceInfo } from '@/features/reader/components/TtsVoice';
import {
  TtsPlaybackControls,
  type TtsPlaybackProps,
} from '@/features/reader/components/TtsPlaybackControls';
import type { ReaderTtsParagraph } from '@/features/reader/tts/useReaderTts';
import { ListeningPlayer } from './ListeningPlayer';
import type { ListeningTimerProps } from './ListeningTimer';
import { ListeningScene } from './TtsScene';

interface TtsFullscreenProps extends TtsPlaybackProps, ListeningTimerProps {
  book: Book;
  chapters: readonly Chapter[];
  voice: VoiceInfo;
  musicEnabled: boolean;
  onRateChange: (rate: number) => void;
  onSettings: (page: TtsPage) => void;
}

function Transcript({ paragraphs, paragraph, palette }: TtsFullscreenProps) {
  const list = useRef<FlatList<ReaderTtsParagraph>>(null);
  const [measured, setMeasured] = useState(0);
  const current = paragraph
    ? paragraphs.findIndex((item) => item.blockIndex === paragraph.blockIndex)
    : -1;
  const retry = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attempts = useRef(0);

  useEffect(() => {
    if (current < 0 || !measured) return;
    attempts.current = 0;
    const frame = requestAnimationFrame(() => {
      list.current?.scrollToIndex({ index: current, animated: false, viewPosition: 0.25 });
    });
    return () => {
      cancelAnimationFrame(frame);
      if (retry.current) clearTimeout(retry.current);
    };
  }, [current, measured]);

  return (
    <FlatList
      ref={list}
      data={paragraphs}
      extraData={paragraph}
      keyExtractor={(item) => String(item.blockIndex)}
      onLayout={(event) => setMeasured(event.nativeEvent.layout.height)}
      onScrollToIndexFailed={({ averageItemLength, index }) => {
        if (attempts.current++ >= 3) return;
        list.current?.scrollToOffset({ offset: averageItemLength * index, animated: false });
        if (retry.current) clearTimeout(retry.current);
        retry.current = setTimeout(() => {
          list.current?.scrollToIndex({ index, animated: false, viewPosition: 0.25 });
        }, 120);
      }}
      contentContainerStyle={styles.textContent}
      renderItem={({ item, index }) => {
        const active = current === index;
        const start = active ? (paragraph?.startOffset ?? 0) : 0;
        const end = start + (paragraph?.text.length ?? 0);
        return (
          <AppText
            style={[styles.paragraph, { color: palette.mutedText }]}
            accessibilityState={{ selected: active }}
          >
            {active ? (
              <>
                {item.text.slice(0, start)}
                <AppText style={[styles.paragraph, { fontWeight: '600', color: palette.text }]}>
                  {item.text.slice(start, end)}
                </AppText>
                {item.text.slice(end)}
              </>
            ) : (
              item.text
            )}
          </AppText>
        );
      }}
    />
  );
}

function ListeningPages(props: TtsFullscreenProps) {
  const { palette, chapterIndex, chapters, switching, paragraph } = props;
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [page, setPage] = useState(0);
  const title = chapters[chapterIndex]?.title;
  const go = (next: number) => {
    pager.current?.scrollTo({ x: next * size.width, animated: true });
    setPage(next);
  };

  return (
    <View style={styles.flex}>
      <View
        style={styles.flex}
        onLayout={({ nativeEvent: { layout } }) =>
          setSize({ width: layout.width, height: layout.height })
        }
      >
        {size.width > 0 && size.height > 0 ? (
          <ScrollView
            horizontal
            pagingEnabled
            ref={pager}
            showsHorizontalScrollIndicator={false}
            directionalLockEnabled
            bounces={false}
            onContentSizeChange={() =>
              pager.current?.scrollTo({ x: page * size.width, animated: false })
            }
            onMomentumScrollEnd={(event) =>
              setPage(Math.round(event.nativeEvent.contentOffset.x / size.width))
            }
          >
            <Pressable
              onPress={() => go(1)}
              accessibilityRole="button"
              accessibilityLabel={[title, '显示本章原文'].filter(Boolean).join('，')}
              accessibilityValue={!switching && paragraph ? { text: paragraph.text } : undefined}
              style={({ pressed }) => [size, pressed && styles.pressed]}
            >
              <ListeningScene
                {...size}
                title={title}
                palette={palette}
                chapterIndex={chapterIndex}
                chapterCount={props.chapterCount}
                speech={props}
              />
            </Pressable>
            <View style={[size, styles.transcript]}>
              <AppText
                variant="headline"
                numberOfLines={1}
                style={{ color: palette.text, textAlign: 'center' }}
              >
                {title || '第 ' + (chapterIndex + 1) + ' 章'}
              </AppText>
              {!switching ? <Transcript key={chapterIndex} {...props} /> : null}
            </View>
          </ScrollView>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={page ? '切换到朗读页' : '切换到本章原文'}
        onPress={() => go(1 - page)}
        style={styles.dots}
        hitSlop={6}
      >
        {[0, 1].map((index) => (
          <View
            key={index}
            style={[
              styles.dot,
              {
                backgroundColor: index === page ? palette.accent : palette.separator,
                width: index === page ? 13 : 5,
              },
            ]}
          />
        ))}
      </Pressable>
    </View>
  );
}

/** 与正文共用播放会话。收起只卸下播放器，继续朗读。 */
export function TtsFullscreen(props: TtsFullscreenProps) {
  const { palette, onClose, rate, sleepUntil, musicEnabled, voice, onSettings, switching } = props;
  const colors = useReaderPanelColors(palette, 'tts');
  return (
    <ListeningPlayer
      mode="tts"
      book={props.book}
      chapters={props.chapters}
      chapterIndex={props.chapterIndex}
      palette={palette}
      onClose={onClose}
      onChapter={props.onChapter}
      switching={switching}
      sleepMinutes={props.sleepMinutes}
      sleepUntil={sleepUntil}
      onSleepChange={props.onSleepChange}
      rate={rate}
      onRateChange={props.onRateChange}
      actions={[
        {
          label: '背景音乐',
          Icon: Music2,
          active: musicEnabled,
          value: musicEnabled ? '已开启' : '已关闭',
          disabled: switching,
          press: () => onSettings('bgm'),
        },
        { label: '原文', Icon: BookOpenText, accessibilityLabel: '返回原文', press: onClose },
      ]}
      renderControls={(compact) => <TtsPlaybackControls {...props} compact={compact} />}
      renderFooter={(compact) => (
        <TtsVoiceEntry
          voice={voice}
          colors={colors}
          compact={compact}
          onPress={() => onSettings('voice')}
          disabled={switching}
        />
      )}
    >
      <ListeningPages {...props} />
    </ListeningPlayer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  dots: {
    height: 22,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'center',
    minWidth: 60,
  },
  dot: { height: 5, borderRadius: 3 },
  transcript: { paddingHorizontal: 16, paddingTop: 10 },
  textContent: { paddingVertical: 18, paddingHorizontal: 8, gap: 16 },
  paragraph: { fontSize: 19, lineHeight: 32, letterSpacing: 0.4 },
  pressed: { opacity: 0.52 },
});
