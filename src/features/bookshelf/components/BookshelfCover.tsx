import { Link } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import type { BookWithProgress } from '@/domain';
import type { BOOK_KIND_LABELS } from '@/features/book/bookKind';
import { useAppTheme, withReaderColorAlpha } from '@/theme';
import { coverToneIndex } from '../utils/coverTone';
import { BookCover } from './BookCover';
import { BookKindBadge } from './BookKindBadge';
import { BookSelectionMark } from './BookSelectionMark';

interface BookshelfCoverProps {
  book: BookWithProgress;
  width: number;
  height: number;
  showAuthor?: boolean;
  /** 仅在 BookContextMenu 的阅读链接内启用。 */
  zoomOnOpen?: boolean;
}

export function BookshelfCover({
  book,
  width,
  height,
  showAuthor,
  zoomOnOpen,
}: BookshelfCoverProps) {
  const theme = useAppTheme();
  const cover = (
    <BookCover
      title={book.title}
      author={showAuthor ? (book.author ?? undefined) : undefined}
      coverUrl={book.coverUrl}
      toneIndex={coverToneIndex(book.id, theme.coverTones.length)}
      width={width}
      height={height}
      borderRadius={Math.min(3, width * 0.05)}
      transitionRole={zoomOnOpen ? 'source' : undefined}
    />
  );

  // 整行仍由 Link.Trigger 响应点按，只从封面展开，角标和进度留在书架上。
  return zoomOnOpen ? <Link.AppleZoom>{cover}</Link.AppleZoom> : cover;
}

interface BoundBookshelfCoverProps extends BookshelfCoverProps {
  /** 经典列表和网格只显示平面书封。 */
  flat?: boolean;
  kind?: keyof typeof BOOK_KIND_LABELS;
  selectionMode?: boolean;
  selected?: boolean;
  /** 普通模式下叠在书封上的标记，进入多选时由勾选标记替代。 */
  children?: ReactNode;
}

/** 网格和列表共用装帧。页边、圆脊和角标都留在开书动画之外。 */
export function BoundBookshelfCover({
  flat = false,
  kind,
  selectionMode,
  selected = false,
  children,
  ...cover
}: BoundBookshelfCoverProps) {
  const { colors, scheme, bookMaterials: material } = useAppTheme();
  const overlay = selectionMode ? (
    <View style={styles.mark}>
      <BookSelectionMark selected={selected} />
    </View>
  ) : (
    <>
      {kind ? <BookKindBadge kind={kind} coverWidth={cover.width} /> : null}
      {children}
    </>
  );
  if (flat) {
    return (
      <View>
        <BookshelfCover {...cover} />
        {overlay}
      </View>
    );
  }

  const { width, height } = cover;
  const shadow = withReaderColorAlpha(colors.shadow, 1);

  return (
    <View
      style={[
        styles.outline,
        styles.binding,
        { width, height, backgroundColor: colors.surface, shadowColor: shadow },
      ]}
    >
      <View
        pointerEvents="none"
        style={[
          styles.pages,
          { backgroundColor: material.pages[scheme], borderColor: material.pageEdge },
        ]}
      />
      <View style={[styles.outline, styles.front]}>
        <BookshelfCover {...cover} />
        {/* 圆脊沿用封面底色，光从外沿绕过弧顶，在书槽处收暗。 */}
        <Svg pointerEvents="none" style={styles.spine} width={8} height={height}>
          <Defs>
            <LinearGradient id="roundSpine" x1="0" y1="0" x2="1" y2="0">
              <Stop offset={0} stopColor={shadow} stopOpacity={0.42} />
              <Stop offset={0.12} stopColor={shadow} stopOpacity={0.14} />
              <Stop offset={0.23} stopColor={shadow} stopOpacity={0} />
              <Stop offset={0.38} stopColor={material.title} stopOpacity={0.3} />
              <Stop offset={0.53} stopColor={material.title} stopOpacity={0.12} />
              <Stop offset={0.65} stopColor={material.title} stopOpacity={0} />
              <Stop offset={0.81} stopColor={shadow} stopOpacity={0.18} />
              <Stop offset={1} stopColor={shadow} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#roundSpine)" />
        </Svg>
      </View>
      {overlay}
    </View>
  );
}

const styles = StyleSheet.create({
  outline: {
    borderRadius: 3,
    borderTopLeftRadius: 6,
    borderBottomLeftRadius: 6,
  },
  binding: {
    shadowOpacity: 0.22,
    shadowRadius: 3,
    shadowOffset: { width: 2, height: 2 },
  },
  front: {
    overflow: 'hidden',
  },
  pages: {
    position: 'absolute',
    right: -2,
    width: 5,
    top: 2,
    bottom: 0,
    borderRadius: 2,
    borderWidth: StyleSheet.hairlineWidth,
  },
  spine: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  mark: {
    position: 'absolute',
    right: 6,
    bottom: 6,
  },
});
