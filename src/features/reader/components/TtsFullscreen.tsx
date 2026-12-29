import {
  AudioLines,
  ChevronDown,
  ChevronRight,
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
import {
  TtsPlaybackControls,
  type TtsPlaybackProps,
} from '@/features/reader/components/TtsPlaybackControls';
import type { ReaderTtsParagraph } from '@/features/reader/tts/useReaderTts';
import { formatVideoTime } from '@/features/reader/utils/videoSource';
import { typography } from '@/theme';

interface TtsFullscreenProps extends TtsPlaybackProps {
  book: Book;
  chapters: readonly Chapter[];
  voice: string;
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

function CoverPages(props: TtsFullscreenProps) {
  const { book, palette, chapterIndex } = props;
  const colors = useReaderPanelColors(palette);
  const { fontScale } = useWindowDimensions();
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [page, setPage] = useState(0);
  const preview = props.switching ? undefined : props.paragraph?.text;
  // 按可用高度预留固定行数，切换长短段落时封面保持原位。
  const lineHeight = Math.ceil(styles.previewText.lineHeight * fontScale);
  const previewPadding = 16;
  const fittingLines = Math.floor((size.height - previewPadding) / (3 * lineHeight));
  const previewLines = Math.max(1, Math.min(3, fittingLines));
  const previewHeight = Math.min(size.height, previewLines * lineHeight + previewPadding);
  const coverSpace = size.height - 12 - (preview ? previewHeight + styles.coverPage.gap : 0);
  const coverHeight = Math.max(1, Math.min(coverSpace, size.width * 1.08, 420));
  const go = (next: number) => {
    pager.current?.scrollTo({ x: next * size.width, animated: true });
    setPage(next);
  };

  return (
    <View style={styles.media}>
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
              accessibilityLabel={preview ? '当前段落，显示本章原文' : '书籍封面，显示本章原文'}
              accessibilityValue={preview ? { text: preview } : undefined}
              style={({ pressed }) => [styles.coverPage, size, pressed && styles.pressed]}
            >
              {!preview || coverHeight >= 60 ? (
                <View style={[styles.cover, { shadowColor: palette.shadow }]}>
                  <BookCover
                    title={book.title}
                    author={book.author ?? undefined}
                    coverUrl={book.coverUrl}
                    width={Math.round(coverHeight * 0.72)}
                    height={coverHeight}
                    borderRadius={10}
                  />
                </View>
              ) : null}
              {preview ? (
                <View
                  style={[styles.preview, { height: previewHeight, backgroundColor: colors.group }]}
                >
                  <AppText
                    variant="callout"
                    numberOfLines={previewLines}
                    style={[styles.previewText, { color: palette.text }]}
                  >
                    {preview}
                  </AppText>
                  <ChevronRight size={16} color={palette.mutedText} />
                </View>
              ) : null}
            </Pressable>
            <View style={size}>
              <Transcript key={chapterIndex} {...props} />
            </View>
          </ScrollView>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={page ? '切换到封面' : '切换到本章原文'}
        onPress={() => go(1 - page)}
        style={styles.dots}
        hitSlop={6}
      >
        {[0, 1].map((index) => (
          <View
            key={index}
            style={[
              styles.dot,
              { backgroundColor: palette.text, opacity: index === page ? 0.85 : 0.22 },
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
    <AppText variant="caption1" numberOfLines={1} style={{ color, fontVariant: ['tabular-nums'] }}>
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
  const colors = useReaderPanelColors(palette);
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

/** 与正文共用播放会话。收起只是卸下这一层，设置面板与阅读器复用。 */
export function TtsFullscreen(props: TtsFullscreenProps) {
  const {
    book,
    chapters,
    chapterIndex,
    palette,
    onClose,
    rate,
    sleepUntil,
    musicEnabled,
    voice,
    onSettings,
    switching,
  } = props;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const colors = useReaderPanelColors(palette);
  const [showChapters, setShowChapters] = useState(false);
  const landscape = width > height && width >= 550;
  const compact = height - insets.top - insets.bottom < 650;
  const gap = compact ? 8 : 18;
  const padding = width < 365 ? 14 : 22;
  const actions = [
    { label: '定时', Icon: Moon, enabled: !!sleepUntil, press: () => onSettings('timer') },
    { label: '语速', Icon: Gauge, enabled: rate !== 1, press: () => onSettings('rate') },
    { label: '章节', Icon: ListMusic, enabled: false, press: () => setShowChapters(true) },
    { label: '背景音乐', Icon: Music2, enabled: musicEnabled, press: () => onSettings('bgm') },
  ];
  const heading = chapters[chapterIndex]?.title || `第 ${chapterIndex + 1} 章`;

  return (
    <View
      accessibilityViewIsModal
      style={[
        styles.root,
        {
          backgroundColor: palette.background,
          paddingTop: insets.top,
          paddingBottom: Math.max(8, insets.bottom),
          paddingLeft: Math.max(padding, insets.left),
          paddingRight: Math.max(padding, insets.right),
        },
      ]}
    >
      <View style={[styles.page, { maxWidth: landscape ? 1000 : 580 }]}>
        <View style={[styles.info, { gap: compact ? 2 : 6 }, landscape && styles.shortHeader]}>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="收起播放页"
            style={({ pressed }) => [
              styles.icon,
              styles.collapse,
              landscape && styles.shortCollapse,
              pressed && styles.pressed,
            ]}
          >
            <ChevronDown size={27} color={palette.text} />
          </Pressable>
          <AppText
            variant={compact ? 'headline' : 'title2'}
            accessibilityRole="header"
            numberOfLines={1}
            style={{ color: palette.text, textAlign: 'center' }}
          >
            {heading}
          </AppText>
          <AppText variant="subheadline" numberOfLines={1} style={{ color: palette.mutedText }}>
            {book.title}
          </AppText>
        </View>
        <View style={[styles.flex, { gap }, landscape && styles.columns]}>
          <CoverPages {...props} />
          <View style={[styles.player, landscape && styles.column, { gap }]}>
            <View style={styles.row}>
              {actions.map(({ label, Icon, enabled, press }) => {
                const color = enabled ? colors.accent : palette.text;
                return (
                  <Pressable
                    key={label}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    accessibilityValue={{
                      text:
                        label === '语速'
                          ? `${rate} 倍`
                          : label === '背景音乐'
                            ? musicEnabled
                              ? '已开启'
                              : '已关闭'
                            : undefined,
                    }}
                    onPress={press}
                    disabled={switching}
                    style={({ pressed }) => [
                      styles.action,
                      pressed && styles.pressed,
                      switching && styles.disabled,
                    ]}
                  >
                    <Icon size={22} color={color} />
                    {label === '定时' ? (
                      <TimerLabel key={sleepUntil} until={sleepUntil} color={color} />
                    ) : (
                      <AppText
                        variant="caption1"
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        style={{ color }}
                      >
                        {label === '语速' && enabled ? `语速 ${rate}×` : label}
                      </AppText>
                    )}
                  </Pressable>
                );
              })}
            </View>
            <TtsPlaybackControls {...props} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`朗读音色，${voice}`}
              onPress={() => onSettings('voice')}
              disabled={switching}
              style={({ pressed }) => [
                styles.voice,
                { backgroundColor: colors.group },
                pressed && styles.pressed,
              ]}
            >
              <AudioLines size={19} color={palette.text} />
              <AppText variant="subheadline" style={{ color: palette.text }}>
                朗读音色
              </AppText>
              <AppText
                variant="subheadline"
                numberOfLines={1}
                style={[styles.flex, { color: palette.mutedText, textAlign: 'right' }]}
              >
                {voice}
              </AppText>
              <ChevronRight size={16} color={palette.mutedText} />
            </Pressable>
          </View>
        </View>
      </View>
      {showChapters ? <Chapters {...props} onDismiss={() => setShowChapters(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, zIndex: 30, alignItems: 'center' },
  page: { flex: 1, width: '100%' },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  coverPage: { alignItems: 'center', justifyContent: 'center', gap: 16 },
  preview: {
    width: '100%',
    maxWidth: 460,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 16,
    paddingRight: 12,
    borderRadius: 15,
  },
  previewText: { flex: 1, lineHeight: typography.body.lineHeight, letterSpacing: 0.3 },
  info: { alignItems: 'center', paddingBottom: 10 },
  icon: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  collapse: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  shortHeader: { paddingHorizontal: 46, paddingBottom: 4 },
  shortCollapse: { position: 'absolute', left: 0, top: 0 },
  columns: { flexDirection: 'row', alignItems: 'center' },
  media: { flex: 1, alignSelf: 'stretch' },
  cover: { shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.18, shadowRadius: 10 },
  dots: {
    height: 28,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'center',
    minWidth: 60,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  textContent: { paddingVertical: 18, paddingHorizontal: 8, gap: 16 },
  paragraph: { fontSize: 19, lineHeight: 32, letterSpacing: 0.4 },
  player: { width: '100%', alignSelf: 'center', maxWidth: 460 },
  column: { width: '51%', minWidth: 278 },
  action: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 50 },
  voice: {
    flexDirection: 'row',
    gap: 8,
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 15,
    alignItems: 'center',
  },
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
