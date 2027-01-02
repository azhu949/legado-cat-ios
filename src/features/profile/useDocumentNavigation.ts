import { useRef, useState, type ComponentRef } from 'react';
import type { ScrollView, ScrollViewProps } from 'react-native';

export const DOCUMENT_TOP = -1;
const TOLERANCE = 1;

interface DocumentPosition {
  offsets: number[];
  height: number;
  contentHeight: number;
  y: number;
  target: number | null;
}

// 只根据布局、用户选定的锚点和实际滚动位置计算结果，不触发原生滚动。
function locate(position: DocumentPosition, contactIndex: number, scrolling: boolean) {
  const { offsets, height, contentHeight, y, target } = position;
  if (!height || !contentHeight) return null;
  const maxY = Math.max(0, contentHeight - height);
  if (target !== null) {
    const offset = target === DOCUMENT_TOP ? 0 : offsets[target];
    if (offset === undefined) return null;
    const destination = Math.min(offset, maxY);
    // 文末多项可能共用一个落点，滚离后才恢复按位置识别。
    if (!scrolling || Math.abs(destination - y) <= TOLERANCE) {
      return { index: target, destination };
    }
  }

  if (maxY > TOLERANCE && y >= maxY - TOLERANCE) {
    return { index: contactIndex, destination: null };
  }
  let index = DOCUMENT_TOP;
  offsets.forEach((offset, i) => {
    if (offset <= y + TOLERANCE) index = i;
  });
  return { index, destination: null };
}

export function useDocumentNavigation(contactIndex: number) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const position = useRef<DocumentPosition>({
    offsets: [],
    height: 0,
    contentHeight: 0,
    y: 0,
    target: null,
  });
  const [activeIndex, setActiveIndex] = useState(DOCUMENT_TOP);

  const update = (change: Partial<DocumentPosition>) => {
    const next = { ...position.current, ...change };
    position.current = next;
    const scrolling = change.y !== undefined;
    const location = locate(next, contactIndex, scrolling);
    if (!location) return;

    const { index, destination } = location;
    if (destination === null) {
      next.target = null;
    } else if (
      !scrolling &&
      (change.target !== undefined || Math.abs(next.y - destination) > TOLERANCE)
    ) {
      next.y = destination;
      scroll.current?.scrollTo({ y: destination, animated: false });
    }
    setActiveIndex(index);
  };

  const scrollProps: ScrollViewProps = {
    onLayout: ({ nativeEvent }) => update({ height: nativeEvent.layout.height }),
    onContentSizeChange: (_, contentHeight) => update({ contentHeight }),
    onScrollBeginDrag: () => update({ target: null }),
    onScroll: ({ nativeEvent }) => update({ y: nativeEvent.contentOffset.y }),
    scrollEventThrottle: 32,
  };

  const measureSection = (index: number, y: number) => {
    const offsets = position.current.offsets.slice();
    offsets[index] = y;
    update({ offsets });
  };

  const jumpTo = (target: number) => update({ target });
  return { scroll, scrollProps, activeIndex, measureSection, jumpTo };
}
