import {
  BookOpenCheck,
  BookOpenText,
  ChevronDown,
  Gauge,
  ListMusic,
  Moon,
  Music2,
  X,
} from 'lucide-react-native';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import type { Book, Chapter } from '@/domain';
import { BookCover } from '@/features/bookshelf/components/BookCover';
import { ReaderCatalogList } from '@/features/reader/components/ReaderCatalogList';
import { useReaderPanelColors } from '@/features/reader/components/ReaderSettingsControls';
import type { TtsPage } from '@/features/reader/components/TtsPanel';
import { TtsVoiceEntry, type VoiceInfo } from '@/features/reader/components/TtsVoice';
import {
  TtsPlaybackControls,
  type TtsPlaybackProps,
} from '@/features/reader/components/TtsPlaybackControls';
import type { ReaderTtsParagraph } from '@/features/reader/tts/useReaderTts';
import { formatVideoTime } from '@/features/reader/utils/videoSource';
import { TtsScene } from './TtsScene';

interface TtsFullscreenProps extends TtsPlaybackProps {
  book: Book;
  chapters: readonly Chapter[];
  voice: VoiceInfo;
  sleepUntil: number | null;
  musicEnabled: boolean;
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
  const { book, palette, chapterIndex, chapters, switching, paragraph, onClose } = props;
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
      <View style={styles.header}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="收起播放页"
          style={({ pressed }) => [styles.icon, pressed && styles.pressed]}
        >
          <ChevronDown size={26} color={palette.text} />
        </Pressable>
        <View style={styles.book}>
          <View accessibilityElementsHidden style={styles.thumbnail}>
            <View style={styles.cover}>
              <BookCover
                title={book.title}
                coverUrl={book.coverUrl}
                width={80}
                height={112}
                borderRadius={10}
              />
            </View>
          </View>
          <AppText
            variant="headline"
            numberOfLines={1}
            maxFontSizeMultiplier={1.4}
            style={{ color: palette.text, flexShrink: 1 }}
          >
            {book.title}
          </AppText>
        </View>
        <View accessible accessibilityLabel="已在书架" style={styles.icon}>
          <BookOpenCheck size={21} color={palette.text} />
        </View>
      </View>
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
              <TtsScene {...props} {...size} title={title} />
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

function TimerLabel({ until, color }: { until: number | null; color: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [until]);
  return (
    <AppText
      variant="caption1"
      maxFontSizeMultiplier={1.2}
      adjustsFontSizeToFit
      numberOfLines={1}
      style={{ color, fontVariant: ['tabular-nums'] }}
    >
      {until ? formatVideoTime(Math.ceil((until - now) / 1000)) : '定时'}
    </AppText>
  );
}

function Chapters({
  chapters,
  chapterIndex,
  palette,
  onChapter,
  onDismiss,
}: TtsFullscreenProps & { onDismiss: () => void }) {
  const colors = useReaderPanelColors(palette, 'tts');
  const insets = useSafeAreaInsets();
  const [keyword, setKeyword] = useState('');
  const [collapsed, setCollapsed] = useState(new Set<string>());
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onDismiss}>
      <View style={[styles.overlay, { backgroundColor: palette.scrim }]}>
        <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={onDismiss} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: palette.background, paddingBottom: insets.bottom },
          ]}
        >
          <View style={styles.sheetHeader}>
            <AppText variant="headline" style={{ color: palette.text }}>
              章节 · {chapterIndex + 1} / {chapters.length}
            </AppText>
            <Pressable
              onPress={onDismiss}
              accessibilityRole="button"
              accessibilityLabel="关闭章节列表"
              style={styles.icon}
            >
              <X size={22} color={palette.text} />
            </Pressable>
          </View>
          <ReaderCatalogList
            colors={colors}
            chapters={chapters}
            chapterIndex={chapterIndex}
            keyword={keyword}
            onChangeKeyword={setKeyword}
            collapsed={collapsed}
            onChangeCollapsed={setCollapsed}
            onSelect={(index) => {
              onDismiss();
              if (index !== chapterIndex) onChapter(index);
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

/** 与正文共用播放会话。收起只卸下播放器，继续朗读。 */
export function TtsFullscreen(props: TtsFullscreenProps) {
  const { palette, onClose, rate, sleepUntil, musicEnabled, voice, onSettings, switching } = props;
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const colors = useReaderPanelColors(palette, 'tts');
  const [showChapters, setShowChapters] = useState(false);
  const landscape = width > height && width >= 550;
  const available = height - insets.top - Math.max(8, insets.bottom);
  const compact = available < (landscape ? 375 : 650) || fontScale > 1.35;
  const actions = [
    { label: '定时', Icon: Moon, enabled: !!sleepUntil, press: () => onSettings('timer') },
    { label: '语速', Icon: Gauge, enabled: rate !== 1, press: () => onSettings('rate') },
    { label: '章节', Icon: ListMusic, enabled: false, press: () => setShowChapters(true) },
    { label: '背景音乐', Icon: Music2, enabled: musicEnabled, press: () => onSettings('bgm') },
    { label: '原文', Icon: BookOpenText, enabled: false, press: onClose },
  ];

  return (
    <View
      accessibilityViewIsModal
      style={[
        styles.root,
        {
          backgroundColor: palette.background,
          paddingTop: insets.top,
          paddingBottom: Math.max(8, insets.bottom),
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      <View style={[styles.page, landscape && styles.columns]}>
        <ListeningPages {...props} />
        <View
          style={[
            styles.player,
            landscape && styles.column,
            { gap: compact ? 6 : 16, paddingHorizontal: width < 365 || landscape ? 14 : 22 },
          ]}
        >
          <TtsPlaybackControls {...props} compact={compact} />
          <View style={styles.row}>
            {actions.map(({ label, Icon, enabled, press }) => {
              const color = enabled ? palette.accent : palette.text;
              const disabled = switching && label !== '原文';
              return (
                <Pressable
                  key={label}
                  accessibilityRole="button"
                  accessibilityLabel={label === '原文' ? '返回原文' : label}
                  accessibilityValue={{
                    text:
                      label === '语速'
                        ? rate + ' 倍'
                        : label === '背景音乐'
                          ? musicEnabled
                            ? '已开启'
                            : '已关闭'
                          : undefined,
                  }}
                  accessibilityState={{ disabled }}
                  onPress={press}
                  disabled={disabled}
                  style={({ pressed }) => [
                    styles.action,
                    pressed && styles.pressed,
                    disabled && styles.disabled,
                  ]}
                >
                  <Icon size={21} color={color} />
                  {label === '定时' ? (
                    <TimerLabel key={sleepUntil} until={sleepUntil} color={color} />
                  ) : (
                    <AppText
                      variant="caption1"
                      maxFontSizeMultiplier={1.2}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={{ color }}
                    >
                      {label === '语速' && enabled ? rate + '×' : label}
                    </AppText>
                  )}
                </Pressable>
              );
            })}
          </View>
          <TtsVoiceEntry
            voice={voice}
            colors={colors}
            compact={compact || width < 365 || landscape}
            onPress={() => onSettings('voice')}
            disabled={switching}
          />
        </View>
      </View>
      {showChapters ? <Chapters {...props} onDismiss={() => setShowChapters(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, zIndex: 30, alignItems: 'center' },
  page: { flex: 1, width: '100%', maxWidth: 640 },
  columns: { flexDirection: 'row', alignItems: 'stretch', maxWidth: 1100 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10 },
  book: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  thumbnail: {
    width: 20,
    height: 28,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  cover: { transform: [{ scale: 0.25 }] },
  icon: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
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
  player: { width: '100%', alignSelf: 'center', maxWidth: 504 },
  column: { width: '51%', minWidth: 270 },
  action: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 48 },
  pressed: { opacity: 0.52 },
  disabled: { opacity: 0.38 },
  overlay: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    height: '78%',
    width: '100%',
    maxWidth: 640,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingLeft: 22,
    paddingRight: 10,
    paddingVertical: 6,
  },
});
