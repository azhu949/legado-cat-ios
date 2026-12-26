import { useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { ReaderGlass } from '@/features/reader/components/ReaderGlass';
import {
  PanelCircleButton,
  type ReaderPanelColors,
} from '@/features/reader/components/ReaderSettingsControls';
import { useAppTheme } from '@/theme';
import { buildReaderToolbarVeil, type ReaderPalette } from '@/theme/readerTheme';

/** 面板圆角，与阅读页悬浮底栏一致 */
const PANEL_RADIUS = 28;
/** 横屏等宽屏下面板的最大宽度，避免拉得过宽 */
const PANEL_MAX_WIDTH = 520;
/** 面板最多占窗口高度的比例，上方留出正文，调整排版时能实时看到效果 */
const PANEL_MAX_HEIGHT_RATIO = 0.72;
/** 页面切换动画时长 */
const PAGE_TRANSITION_DURATION = 220;
/** 页面切换时内容的横向位移 */
const PAGE_TRANSITION_OFFSET = 24;

/** 阅读设置和朗读设置共用的面板导航，关闭动画结束前保留当前页。 */
export function useReaderSettingsPages<Page>(visible: boolean, initialPage: Page) {
  /** 页面栈，最后一项是当前页；首项固定为首页 */
  const [stack, setStack] = useState<readonly Page[]>([initialPage]);
  /** 上一次渲染时的 visible；重新打开时回到首页，不在关闭动画途中切换内容 */
  const [lastVisible, setLastVisible] = useState(visible);
  const [transition] = useState(() => new Animated.Value(1));
  const [transitionDirection, setTransitionDirection] = useState<1 | -1>(1);

  if (visible !== lastVisible) {
    setLastVisible(visible);

    if (visible) {
      setStack([initialPage]);
    }
  }

  const page = stack[stack.length - 1] ?? initialPage;

  const startTransition = (direction: 1 | -1) => {
    setTransitionDirection(direction);
    transition.setValue(0);
    Animated.timing(transition, {
      toValue: 1,
      duration: PAGE_TRANSITION_DURATION,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const pushPage = (next: Page) => {
    startTransition(1);
    setStack((current) => [...current, next]);
  };

  const popPage = () => {
    if (stack.length <= 1) {
      return;
    }

    startTransition(-1);
    setStack((current) => current.slice(0, -1));
  };

  return {
    page,
    pushPage,
    navigation: {
      onBack: stack.length > 1 ? popPage : undefined,
      transition,
      transitionDirection,
    },
  };
}

interface ReaderSettingsSheetProps {
  visible: boolean;
  palette: ReaderPalette;
  colors: ReaderPanelColors;
  bottomInset: number;
  title: string;
  closeLabel: string;
  pageKey: string;
  /** 首页间距紧凑，首页和短菜单按内容收缩，设置列表固定高度。 */
  layout: 'main' | 'menu' | 'list';
  navigation: {
    onBack?: () => void;
    transition: Animated.Value;
    transitionDirection: 1 | -1;
  };
  onClose: () => void;
  children: ReactNode;
}

/** 跟随阅读主题的悬浮玻璃面板，固定标题栏，切换页面时内容回到顶部。 */
export function ReaderSettingsSheet({
  visible,
  palette,
  colors,
  bottomInset,
  title,
  closeLabel,
  pageKey,
  layout,
  navigation: { onBack, transition, transitionDirection },
  onClose,
  children,
}: ReaderSettingsSheetProps) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const panelBottom = Math.max(bottomInset - theme.spacing.md, theme.spacing.md);
  const panelMaxHeight = Math.round(
    Math.min(
      windowHeight * PANEL_MAX_HEIGHT_RATIO,
      windowHeight - insets.top - panelBottom - theme.spacing.xl,
    ),
  );
  const translateX = transition.interpolate({
    inputRange: [0, 1],
    outputRange: [transitionDirection * PAGE_TRANSITION_OFFSET, 0],
  });

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />

        <View
          pointerEvents="box-none"
          style={[
            styles.dock,
            {
              left: Math.max(insets.left, theme.layout.screenPadding),
              right: Math.max(insets.right, theme.layout.screenPadding),
              bottom: panelBottom,
            },
          ]}
        >
          <ReaderGlass
            dark={colors.dark}
            veil={buildReaderToolbarVeil(palette.background, 0.6)}
            borderColor={palette.separator}
            style={[
              styles.panel,
              layout !== 'list' ? { maxHeight: panelMaxHeight } : { height: panelMaxHeight },
            ]}
          >
            <Animated.View
              style={[styles.page, { opacity: transition, transform: [{ translateX }] }]}
            >
              <View style={styles.header}>
                <View style={styles.headerSide}>
                  {onBack ? (
                    <PanelCircleButton
                      colors={colors}
                      symbol="chevron.left"
                      label="返回"
                      onPress={onBack}
                    />
                  ) : null}
                </View>

                <AppText
                  variant="headline"
                  numberOfLines={1}
                  accessibilityRole="header"
                  style={[styles.headerTitle, { color: colors.text }]}
                >
                  {title}
                </AppText>

                <View style={[styles.headerSide, styles.headerSideEnd]}>
                  <PanelCircleButton
                    colors={colors}
                    symbol="xmark"
                    label={closeLabel}
                    onPress={onClose}
                  />
                </View>
              </View>

              <ScrollView
                key={pageKey}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[
                  styles.pageContent,
                  layout === 'main' ? styles.mainContent : styles.listContent,
                ]}
              >
                {children}
              </ScrollView>
            </Animated.View>
          </ReaderGlass>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
  },
  dock: {
    position: 'absolute',
    alignItems: 'center',
  },
  panel: {
    width: '100%',
    maxWidth: PANEL_MAX_WIDTH,
    borderRadius: PANEL_RADIUS,
    overflow: 'hidden',
  },
  page: {
    flexShrink: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 10,
  },
  headerSide: {
    width: 32,
  },
  headerSideEnd: {
    alignItems: 'flex-end',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
  },
  pageContent: {
    paddingHorizontal: 16,
    paddingBottom: 18,
  },
  mainContent: {
    gap: 14,
  },
  listContent: {
    gap: 22,
  },
});
