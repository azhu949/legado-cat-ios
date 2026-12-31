import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { AppText } from '@/components/ui/AppText';
import type { BookWithProgress } from '@/domain';
import { darkenReaderColor, useAppTheme, withReaderColorAlpha } from '@/theme';

/** 书底压住层板上沿 6pt，露出 4pt 台面和完整的刻字面。 */
const LEDGE_TOP = 10;
const FACE_HEIGHT = 28;
const LEDGE_HEIGHT = LEDGE_TOP + FACE_HEIGHT;
const BEVEL = LEDGE_TOP / LEDGE_HEIGHT;
export const LIST_LEDGE_HEIGHT = 10;
const GRAIN_POSITIONS = ['top', 'center', 'bottom'] as const;

// 两层共用单行省略规则，避免长书名缩小或反光错位。
const TITLE_PROPS = {
  numberOfLines: 1,
  ellipsizeMode: 'tail',
  maxFontSizeMultiplier: 1.2,
} as const;

/** 列表的薄层板沿用网格的木纹、倒角和主题色，省去刻字面。 */
export function ShelfLedge({ index, compact = false }: { index: number; compact?: boolean }) {
  const { scheme, colors, bookMaterials } = useAppTheme();
  const dark = scheme === 'dark';
  const shade = withReaderColorAlpha(colors.shadow, 1);
  const base = dark ? darkenReaderColor(colors.background, 0.64) : colors.background;
  const face = dark ? shade : bookMaterials.foil;

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      style={[
        styles.ledge,
        compact && styles.compactLedge,
        { backgroundColor: base, shadowColor: shade },
      ]}
    >
      <Image
        accessible={false}
        source={require('../../../../assets/images/bookshelf-maple.webp')}
        contentFit="cover"
        contentPosition={GRAIN_POSITIONS[index % GRAIN_POSITIONS.length]}
        style={[StyleSheet.absoluteFill, { opacity: dark ? 0.32 : compact ? 0.66 : 0.8 }]}
      />
      <Svg style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="bevel" x1="0" y1="0" x2="0" y2="1">
            <Stop offset={0} stopColor={shade} stopOpacity={0.24} />
            <Stop offset={BEVEL - 0.04} stopColor={shade} stopOpacity={0.02} />
            <Stop offset={BEVEL} stopColor={bookMaterials.title} stopOpacity={0.32} />
            <Stop offset={BEVEL + 0.04} stopColor={face} stopOpacity={dark ? 0.05 : 0.16} />
            <Stop offset={0.92} stopColor={face} stopOpacity={dark ? 0.11 : 0.08} />
            <Stop offset={1} stopColor={shade} stopOpacity={0.34} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#bevel)" />
      </Svg>
    </View>
  );
}

/** 外层 Pressable 负责触摸和朗读完整书名。刻痕上缘背光，下缘露出一线木色反光。 */
export function ShelfBookTitle({ title }: { title: string }) {
  const { scheme, bookMaterials } = useAppTheme();
  const { ink, shadow, highlight } = bookMaterials.engraving[scheme];
  const fontWeight = scheme === 'light' ? '400' : '500';

  return (
    <View style={styles.nameplate} pointerEvents="none" aria-hidden>
      <AppText
        {...TITLE_PROPS}
        style={[styles.engraving, styles.lowerEdge, { fontWeight, color: highlight }]}
      >
        {title}
      </AppText>
      <AppText
        {...TITLE_PROPS}
        style={[
          styles.engraving,
          styles.upperEdge,
          { fontWeight, color: ink, textShadowColor: shadow },
        ]}
      >
        {title}
      </AppText>
    </View>
  );
}

interface BookshelfRowsProps {
  books: readonly BookWithProgress[];
  contentWidth: number;
  classic?: boolean;
  renderBook: (book: BookWithProgress, width: number) => ReactNode;
}

export function BookshelfRows({ books, contentWidth, classic, renderBook }: BookshelfRowsProps) {
  const { layout, colors, spacing } = useAppTheme();
  if (classic) {
    const width = Math.floor((contentWidth - spacing.md * 2) / 3);
    return (
      <View style={[styles.grid, { columnGap: spacing.md, rowGap: spacing.xl }]}>
        {books.map((book) => (
          <View key={book.id} style={{ width }}>
            {renderBook(book, width)}
          </View>
        ))}
      </View>
    );
  }

  const columns = contentWidth >= 640 ? 5 : contentWidth >= 500 ? 4 : 3;
  const gap = contentWidth < 320 ? spacing.md : spacing.lg;
  const width = Math.floor((contentWidth - (columns - 1) * gap) / columns);
  const rows = [];

  for (let start = 0; start < books.length; start += columns) {
    rows.push(
      <View
        key={start}
        style={[
          styles.row,
          {
            marginHorizontal: -layout.screenPadding,
            paddingHorizontal: layout.screenPadding,
            paddingTop: Math.min(spacing.huge, Math.round(width * 0.37)),
            columnGap: gap,
          },
        ]}
      >
        <Svg pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="wall" x1="0" y1="0" x2="0.36" y2="1">
              <Stop offset={0} stopColor={colors.background} stopOpacity={0} />
              <Stop offset={0.55} stopColor={colors.accent} stopOpacity={0.035} />
              <Stop offset={1} stopColor={colors.label} stopOpacity={0.09} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#wall)" />
        </Svg>
        <ShelfLedge index={start / columns} />
        {books.slice(start, start + columns).map((book) => (
          // 隔开 Link 的触发器和菜单，避免隐藏的菜单也占一列间距。
          <View key={book.id} style={{ width }}>
            {renderBook(book, width)}
          </View>
        ))}
      </View>,
    );
  }

  return <View>{rows}</View>;
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  nameplate: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 100, // 14pt 下约 7 个汉字，窄列按书封实际宽度截尾。
    height: FACE_HEIGHT,
    marginTop: 4,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  engraving: {
    position: 'absolute',
    left: 0,
    right: 0,
    fontSize: 14,
    lineHeight: 19,
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  lowerEdge: {
    transform: [{ translateY: 0.75 }],
  },
  upperEdge: {
    textShadowOffset: { width: 0, height: -0.5 },
    textShadowRadius: 0.2,
  },
  ledge: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: LEDGE_HEIGHT,
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 9 },
  },
  compactLedge: {
    height: LIST_LEDGE_HEIGHT,
    shadowOpacity: 0.16,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 4 },
  },
});
