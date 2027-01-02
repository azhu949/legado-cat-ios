import {
  BookOpenCheck,
  ChevronDown,
  ChevronLeft,
  Gauge,
  ListMusic,
  Moon,
  MoreHorizontal,
  type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import type { Book, Chapter } from '@/domain';
import { BookCover } from '@/features/bookshelf/components/BookCover';
import { ReaderCatalogHeader } from '@/features/reader/components/ReaderCatalogHeader';
import { ReaderCatalogList } from '@/features/reader/components/ReaderCatalogList';
import { ReaderCatalogSheet } from '@/features/reader/components/ReaderCatalogSheet';
import { useReaderPanelColors } from '@/features/reader/components/ReaderSettingsControls';
import { withReaderColorAlpha, type ReaderPalette } from '@/theme';

import { ListeningRateSheet } from './ListeningRateSheet';
import { ListeningTimerSheet, useSleepCountdown, type ListeningTimerProps } from './ListeningTimer';

interface ChapterProps {
  book: Book;
  chapters: readonly Chapter[];
  chapterIndex: number;
  palette: ReaderPalette;
  onChapter: (index: number) => void;
  mode: 'audio' | 'tts';
}

interface PlayerAction {
  label: string;
  Icon: LucideIcon;
  press: () => void;
  active?: boolean;
  value?: string;
  accessibilityLabel?: string;
  disabled?: boolean;
}

interface ListeningPlayerProps extends ChapterProps, ListeningTimerProps {
  onClose: () => void;
  onMore?: () => void;
  rate: number;
  onRateChange: (rate: number) => void;
  switching?: boolean;
  actions: readonly PlayerAction[];
  children: ReactNode;
  renderControls: (compact: boolean) => ReactNode;
  renderFooter?: (compact: boolean) => ReactNode;
}

function Header({ book, palette, mode, onClose, onMore }: ListeningPlayerProps) {
  const Back = mode === 'audio' ? ChevronLeft : ChevronDown;
  return (
    <View style={styles.header}>
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={mode === 'audio' ? '返回' : '收起播放页'}
        style={({ pressed }) => [styles.icon, pressed && styles.pressed]}
      >
        <Back size={26} color={palette.text} />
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
      {onMore ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="更多听书操作"
          onPress={onMore}
          style={({ pressed }) => [styles.icon, pressed && styles.pressed]}
        >
          <MoreHorizontal size={22} color={palette.text} />
        </Pressable>
      ) : (
        <View accessible accessibilityLabel="已在书架" style={styles.icon}>
          <BookOpenCheck size={21} color={palette.text} />
        </View>
      )}
    </View>
  );
}

function ActionButton({
  palette,
  label,
  accessibilityLabel,
  Icon,
  active,
  value,
  disabled,
  press,
}: PlayerAction & { palette: ReaderPalette }) {
  const color = active ? palette.accent : palette.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityValue={value ? { text: value } : undefined}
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
      <AppText
        variant="caption1"
        maxFontSizeMultiplier={1.2}
        adjustsFontSizeToFit
        numberOfLines={1}
        style={{ color, fontVariant: ['tabular-nums'] }}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

function TimerButton({
  until,
  ...props
}: Pick<PlayerAction, 'press' | 'disabled'> & { palette: ReaderPalette; until: number | null }) {
  const countdown = useSleepCountdown(until);
  return (
    <ActionButton
      {...props}
      Icon={Moon}
      label={countdown ?? '定时'}
      active={countdown !== null}
      accessibilityLabel="定时"
      value={countdown ? `剩余 ${countdown}` : '未开启'}
    />
  );
}

function Chapters({
  book,
  chapters,
  chapterIndex,
  palette,
  onChapter,
  mode,
  visible,
  onClose,
}: ChapterProps & { visible: boolean; onClose: () => void }) {
  const panelColors = useReaderPanelColors(palette);
  const colors = { ...panelColors, secondary: withReaderColorAlpha(palette.text, 0.8) };
  const [keyword, setKeyword] = useState('');
  const [collapsed, setCollapsed] = useState(new Set<string>());
  return (
    <ReaderCatalogSheet
      visible={visible}
      backgroundColor={palette.background}
      onClose={onClose}
      onDismiss={() => setKeyword('')}
    >
      <ReaderCatalogHeader
        book={book}
        colors={colors}
        counts={{ catalog: chapters.length }}
        busy={false}
        onClose={onClose}
      />
      <ReaderCatalogList
        colors={colors}
        chapters={chapters}
        showCached={mode !== 'audio'}
        chapterIndex={chapterIndex}
        keyword={keyword}
        onChangeKeyword={setKeyword}
        collapsed={collapsed}
        onChangeCollapsed={setCollapsed}
        onSelect={(index) => {
          onClose();
          if (index !== chapterIndex) onChapter(index);
        }}
      />
    </ReaderCatalogSheet>
  );
}

/** 朗读和书源音频共用全屏布局与章节选择，播放时钟由各自的控件提供。 */
export function ListeningPlayer(props: ListeningPlayerProps) {
  const {
    palette,
    rate,
    sleepMinutes,
    sleepUntil,
    onSleepChange,
    onRateChange,
    switching = false,
    children,
    renderControls,
    renderFooter,
  } = props;
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const [panel, setPanel] = useState<'timer' | 'rate' | 'chapters' | null>(null);
  const landscape = width > height && width >= 550;
  const available = height - insets.top - Math.max(8, insets.bottom);
  const compact = available < (landscape ? 375 : 650) || fontScale > 1.35;
  const actions: PlayerAction[] = [
    {
      label: rate === 1 ? '倍速' : rate + '×',
      accessibilityLabel: '倍速',
      Icon: Gauge,
      active: rate !== 1,
      value: rate + ' 倍',
      press: () => setPanel('rate'),
      disabled: switching,
    },
    { label: '章节', Icon: ListMusic, press: () => setPanel('chapters'), disabled: switching },
    ...props.actions,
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
        <View style={styles.flex}>
          <Header {...props} />
          {children}
        </View>
        <View
          style={[
            styles.player,
            landscape && styles.column,
            { gap: compact ? 6 : 16, paddingHorizontal: width < 365 || landscape ? 14 : 22 },
          ]}
        >
          {renderControls(compact)}
          <View style={styles.row}>
            <TimerButton
              key={sleepUntil}
              palette={palette}
              until={sleepUntil}
              disabled={switching}
              press={() => setPanel('timer')}
            />
            {actions.map((action) => (
              <ActionButton
                key={action.accessibilityLabel ?? action.label}
                palette={palette}
                {...action}
              />
            ))}
          </View>
          {renderFooter?.(compact || width < 365 || landscape)}
        </View>
      </View>
      <Chapters {...props} visible={panel === 'chapters'} onClose={() => setPanel(null)} />
      {panel === 'timer' ? (
        <ListeningTimerSheet
          mode={props.mode}
          palette={palette}
          sleepMinutes={sleepMinutes}
          sleepUntil={sleepUntil}
          onSleepChange={onSleepChange}
          onDismiss={() => setPanel(null)}
        />
      ) : null}
      {panel === 'rate' ? (
        <ListeningRateSheet
          palette={palette}
          rate={rate}
          onRateChange={onRateChange}
          onDismiss={() => setPanel(null)}
        />
      ) : null}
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
  player: { width: '100%', alignSelf: 'center', maxWidth: 504 },
  column: { width: '51%', minWidth: 270 },
  action: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 48 },
  pressed: { opacity: 0.52 },
  disabled: { opacity: 0.38 },
});
