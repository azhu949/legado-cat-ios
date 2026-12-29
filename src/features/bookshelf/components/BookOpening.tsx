import {
  useIsFocused,
  useNavigation,
  usePathname,
  type NativeStackNavigationProp,
} from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  type PropsWithChildren,
} from 'react';
import { Animated, StyleSheet, useWindowDimensions } from 'react-native';
import { useTransitionProgress } from 'react-native-screens';

import type { BookWithProgress } from '@/domain';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useAppTheme } from '@/theme';
import { IOS_MAJOR_VERSION } from '@/utils/iosVersion';
import { coverToneIndex } from '../utils/coverTone';
import { BookCover } from './BookCover';

type OpeningBook = Pick<BookWithProgress, 'id' | 'title' | 'author' | 'coverUrl'>;

type Opening = { book: OpeningBook; clear: () => void };

// 分开提供触发函数和封面，避免开书时让书架里的每一本书都重新渲染。
export const BookOpeningContext = createContext<((book: OpeningBook) => void) | null>(null);
const ActiveOpeningContext = createContext<Opening | null>(null);

export function BookOpeningProvider({ children }: PropsWithChildren) {
  const [opening, setOpening] = useState<Opening | null>(null);
  const reduceMotion = useReduceMotion(true);
  const enabled = IOS_MAJOR_VERSION >= 18 && !reduceMotion;
  const pathname = usePathname();
  const start = useCallback(({ id, title, author, coverUrl }: OpeningBook) => {
    // 每次打开都取一份快照，快速重开同一本书时旧回调只能清除自己的封面。
    const book = { id, title, author, coverUrl };
    const clear = () => setOpening((current) => (current?.book === book ? null : current));
    setOpening({ book, clear });
  }, []);

  useEffect(() => {
    if (!opening) return;
    const { book, clear } = opening;
    if (enabled && pathname === `/reader/${book.id}`) return clear;
    if (!enabled || pathname !== '/bookshelf') {
      clear();
      return;
    }
    // 只回收未发生跳转的请求，不用计时器驱动或截断转场。
    const timer = setTimeout(clear, 1000);
    return () => clearTimeout(timer);
  }, [opening, enabled, pathname]);

  return (
    <BookOpeningContext.Provider value={enabled ? start : null}>
      <ActiveOpeningContext.Provider value={enabled ? opening : null}>
        {children}
      </ActiveOpeningContext.Provider>
    </BookOpeningContext.Provider>
  );
}

/** 与阅读内容同处一个原生页面，加载、正文和错误视图的切换不影响封面。 */
export function BookOpening({ bookId }: { bookId: string }) {
  const opening = useContext(ActiveOpeningContext);
  const focused = useIsFocused();
  if (!focused || opening?.book.id !== bookId) return null;
  return <OpeningCover {...opening} />;
}

function OpeningCover({ book, clear }: Opening) {
  const { width, height } = useWindowDimensions();
  const theme = useAppTheme();
  const navigation = useNavigation<NativeStackNavigationProp<ReactNavigation.RootParamList>>();
  const { progress, closing } = useTransitionProgress();

  useLayoutEffect(() => {
    const removeEnd = navigation.addListener('transitionEnd', clear);
    const removeStart = navigation.addListener('transitionStart', ({ data }) => {
      if (data.closing) clear();
    });
    return () => {
      removeEnd();
      removeStart();
    };
  }, [clear, navigation]);

  // 直接绑定原生栈的进度。退场时 progress 会归零，先隐藏书封以免闪回。
  const visibility = closing.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const angle = progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-90deg'] });
  const shade = progress.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] });

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      style={[styles.overlay, { opacity: visibility }]}
    >
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.overlay, opacity: shade }]}
      />
      <Animated.View
        style={{
          transformOrigin: 'left center',
          transform: [{ perspective: width * 3 }, { rotateY: angle }],
          opacity: progress.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }),
        }}
      >
        <BookCover
          title={book.title}
          author={book.author ?? undefined}
          coverUrl={book.coverUrl}
          toneIndex={coverToneIndex(book.id, theme.coverTones.length)}
          width={width}
          height={height}
          borderRadius={0}
          transitionRole="opening"
        />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
});
