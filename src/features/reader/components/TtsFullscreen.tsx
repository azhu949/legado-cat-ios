import { ChevronDown, Gauge, Moon, SlidersHorizontal } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import {
  type ReaderPanelColors,
  ReaderSegmentedControl,
  useReaderPanelColors,
} from '@/features/reader/components/ReaderSettingsControls';
import {
  formatSpeechRate,
  type TtsPlaybackProps,
  TtsRateControl,
  TtsStatus,
  TtsStopButton,
  TtsTransport,
} from '@/features/reader/components/TtsPlaybackControls';
import type { ReaderTtsParagraph } from '@/features/reader/tts/useReaderTts';
import { SLEEP_TIMER_OPTIONS } from '@/stores/readerSettingsStore';
import { withReaderColorAlpha } from '@/theme/readerTheme';

interface TtsFullscreenProps extends TtsPlaybackProps {
  visible: boolean;
  bookTitle: string;
  chapterTitle: string;
  chapterLabel: string;
  paragraph: ReaderTtsParagraph | null;
  paragraphs: readonly ReaderTtsParagraph[];
  sleepMinutes: number;
  sleepUntil: number | null;
  onSleepChange: (minutes: number) => void;
  onClose: () => void;
}

const TIMER_OPTIONS = [
  { value: 0, label: '关闭' },
  ...SLEEP_TIMER_OPTIONS.map((value) => ({ value, label: `${value} 分钟` })),
];

/** 队列可能从选区或页首开始，按正文位置找上下文，不能把播放序号当成章节段号。 */
function Transcript({
  paragraph,
  paragraphs,
  palette,
  compact,
}: Pick<TtsFullscreenProps, 'paragraph' | 'paragraphs' | 'palette'> & { compact: boolean }) {
  const { fontScale } = useWindowDimensions();
  const [space, setSpace] = useState(0);
  const contextLineHeight = compact ? 26 : 30;
  const gap = compact ? 16 : 26;
  const lines = Math.min(3, Math.floor((space - gap) / (contextLineHeight * fontScale)));
  const position = paragraph
    ? paragraphs.findIndex((item) => item.blockIndex === paragraph.blockIndex)
    : -1;
  const original = paragraphs[position]?.text ?? '';
  const start = paragraph?.startOffset ?? 0;
  const end = start + (paragraph?.text.length ?? 0);
  const before = original.slice(0, start).trim() || paragraphs[position - 1]?.text;
  const after =
    original.slice(end).trim() || (position >= 0 ? paragraphs[position + 1]?.text : undefined);
  const contextStyle = {
    fontSize: compact ? 16 : 18,
    lineHeight: contextLineHeight,
    color: palette.mutedText,
  };

  return (
    <View style={styles.transcript}>
      <View
        style={[styles.context, styles.before]}
        onLayout={(e) => setSpace(e.nativeEvent.layout.height)}
      >
        {lines > 0 && before ? (
          <AppText
            numberOfLines={lines}
            ellipsizeMode="head"
            style={[contextStyle, { marginBottom: gap }]}
          >
            {before}
          </AppText>
        ) : null}
      </View>
      <ScrollView
        key={`${paragraph?.startChar}:${start}`}
        style={styles.current}
        contentContainerStyle={styles.currentContent}
        showsVerticalScrollIndicator={false}
      >
        <AppText
          style={[
            styles.bodyText,
            { color: palette.text, fontSize: compact ? 20 : 24, lineHeight: compact ? 33 : 41 },
          ]}
        >
          {paragraph?.text || '准备朗读…'}
        </AppText>
      </ScrollView>
      <View style={styles.context}>
        {lines > 0 && after ? (
          <AppText numberOfLines={lines} style={[contextStyle, { marginTop: gap }]}>
            {after}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

/** 仅倒计时本身需要每秒重绘。 */
function Countdown({ until, color }: { until: number; color: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.ceil((until - now) / 1000));
  return (
    <AppText variant="footnote" numberOfLines={1} style={[styles.numeric, { color }]}>
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
    </AppText>
  );
}

function ListeningOptions({
  colors,
  rate,
  engineLabel,
  sleepMinutes,
  sleepUntil,
  onRateChange,
  onSleepChange,
  onOpenSettings,
}: Pick<
  TtsFullscreenProps,
  | 'rate'
  | 'engineLabel'
  | 'sleepMinutes'
  | 'sleepUntil'
  | 'onRateChange'
  | 'onSleepChange'
  | 'onOpenSettings'
> & { colors: ReaderPanelColors }) {
  const [panel, setPanel] = useState<'rate' | 'timer' | null>(null);
  const rateOpen = panel === 'rate';
  const timerOpen = panel === 'timer';
  return (
    <View>
      {panel ? (
        <View style={styles.optionPanel}>
          {rateOpen ? (
            <TtsRateControl colors={colors} rate={rate} onRateChange={onRateChange} />
          ) : (
            <ReaderSegmentedControl
              colors={colors}
              value={sleepMinutes}
              options={TIMER_OPTIONS}
              style={styles.timerOptions}
              accessibilityLabel="朗读定时"
              onChange={(minutes) => {
                onSleepChange(minutes);
                setPanel(null);
              }}
            />
          )}
        </View>
      ) : null}
      <View style={styles.actions}>
        <Pressable
          onPress={() => setPanel(rateOpen ? null : 'rate')}
          accessibilityRole="button"
          accessibilityLabel={`调整朗读语速，当前 ${formatSpeechRate(rate)}`}
          accessibilityState={{ expanded: rateOpen }}
          style={({ pressed }) => [
            styles.action,
            (pressed || rateOpen) && { backgroundColor: colors.control },
          ]}
        >
          <Gauge size={19} color={colors.text} />
          <AppText
            variant="footnote"
            numberOfLines={1}
            style={[styles.numeric, { color: colors.text }]}
          >
            {formatSpeechRate(rate)}
          </AppText>
        </Pressable>
        <Pressable
          onPress={() => setPanel(timerOpen ? null : 'timer')}
          accessibilityRole="button"
          accessibilityLabel={
            sleepUntil === null ? '朗读定时' : `朗读定时，已设置 ${sleepMinutes} 分钟`
          }
          accessibilityState={{ expanded: timerOpen }}
          style={({ pressed }) => [
            styles.action,
            (pressed || timerOpen) && { backgroundColor: colors.control },
          ]}
        >
          <Moon
            size={18}
            color={sleepUntil === null ? colors.text : colors.accent}
            fill={sleepUntil === null ? 'none' : colors.accent}
          />
          {sleepUntil === null ? (
            <AppText variant="footnote" numberOfLines={1} style={{ color: colors.text }}>
              定时
            </AppText>
          ) : (
            <Countdown key={sleepUntil} until={sleepUntil} color={colors.text} />
          )}
        </Pressable>
        <Pressable
          onPress={onOpenSettings}
          accessibilityRole="button"
          accessibilityLabel={`打开音色与朗读设置，${engineLabel}`}
          style={({ pressed }) => [styles.action, pressed && { backgroundColor: colors.control }]}
        >
          <SlidersHorizontal size={17} color={colors.text} />
          <AppText
            variant="footnote"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.engine, { color: colors.text }]}
          >
            {engineLabel}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

/** 全屏和工具栏复用同一次朗读。仅收起时继续播放，停止由独立按钮触发。 */
export function TtsFullscreen(props: TtsFullscreenProps) {
  const {
    visible,
    palette,
    bookTitle,
    chapterTitle,
    chapterLabel,
    paused,
    index,
    total,
    onClose,
    onStop,
  } = props;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const colors = useReaderPanelColors(palette);
  const secondary = withReaderColorAlpha(palette.text, 0.78);
  const compact = height - insets.top - insets.bottom < 640;
  const sideBySide = width > height && width - insets.left - insets.right >= 460;
  const padding = width < 360 || sideBySide ? 16 : 24;
  const progress = total > 0 ? (index + 1) / total : 0;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View
        style={[
          styles.root,
          {
            backgroundColor: palette.background,
            paddingTop: insets.top + (compact ? 4 : 10),
            paddingBottom: insets.bottom + (compact ? 8 : 16),
            paddingLeft: Math.max(insets.left, padding),
            paddingRight: Math.max(insets.right, padding),
          },
        ]}
      >
        <View style={[styles.page, { maxWidth: sideBySide ? 1024 : 580 }]}>
          <View style={styles.header}>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="收起全屏听书"
              style={({ pressed }) => [styles.collapse, pressed && styles.pressed]}
            >
              <ChevronDown size={26} color={palette.text} />
            </Pressable>
            <View style={styles.heading}>
              <AppText variant="headline" numberOfLines={1} style={{ color: palette.text }}>
                {bookTitle}
              </AppText>
              <AppText variant="caption1" numberOfLines={1} style={{ color: secondary }}>
                {chapterLabel}
              </AppText>
            </View>
            <TtsStopButton color={secondary} onStop={onStop} />
          </View>

          <View style={[styles.content, sideBySide && styles.columns]}>
            <Transcript
              key={chapterLabel}
              paragraph={props.paragraph}
              paragraphs={props.paragraphs}
              palette={palette}
              compact={compact}
            />
            <View
              style={[styles.player, sideBySide && styles.playerColumn, { gap: compact ? 8 : 22 }]}
            >
              <View style={styles.progress}>
                <AppText
                  variant={compact ? 'headline' : 'title3'}
                  numberOfLines={1}
                  style={{ color: palette.text }}
                >
                  {chapterTitle || bookTitle}
                </AppText>
                <View
                  style={[styles.track, { backgroundColor: palette.separator }]}
                  accessibilityRole="progressbar"
                  accessibilityLabel="段落进度"
                  accessibilityValue={{ min: 0, max: total, now: index + 1 }}
                >
                  <View
                    style={[
                      styles.fill,
                      { width: `${progress * 100}%`, backgroundColor: colors.accent },
                    ]}
                  />
                </View>
                <View style={styles.meta}>
                  <TtsStatus paused={paused} colors={colors} />
                  <AppText
                    variant="footnote"
                    numberOfLines={1}
                    style={[styles.numeric, { color: secondary }]}
                  >
                    {index + 1} / {total} 段
                  </AppText>
                </View>
              </View>
              <TtsTransport {...props} />
              <ListeningOptions {...props} colors={colors} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center' },
  page: { width: '100%', flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  collapse: { width: 48, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  pressed: { opacity: 0.5 },
  heading: { flex: 1, alignItems: 'center', gap: 3 },
  content: { flex: 1 },
  columns: { flexDirection: 'row', alignItems: 'center', gap: 24 },
  transcript: { flex: 1, alignSelf: 'stretch', paddingVertical: 14 },
  context: { flex: 1, overflow: 'hidden' },
  before: { justifyContent: 'flex-end' },
  current: { flexGrow: 0, flexShrink: 1 },
  currentContent: { paddingRight: 4 },
  bodyText: { fontWeight: '600', letterSpacing: 0.45 },
  player: { width: '100%', maxWidth: 450, alignSelf: 'center' },
  playerColumn: { width: '46%', minWidth: 258, maxWidth: 390 },
  progress: { gap: 10 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  numeric: { fontVariant: ['tabular-nums'], fontWeight: '500' },
  optionPanel: { flexDirection: 'row', minHeight: 44, alignItems: 'center', marginBottom: 6 },
  timerOptions: { flex: 1 },
  actions: { flexDirection: 'row', alignItems: 'center' },
  action: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 14,
    paddingHorizontal: 3,
  },
  engine: { flexShrink: 1 },
});
