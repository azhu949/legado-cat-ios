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
export function useReaderSettingsPages<Page>(
  visible: boolean,
  initialPage: Page,
  shouldSlide: (from: Page, to: Page) => boolean = () => true,
  reduceMotion = false,
) {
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
      transition.stopAnimation();
      transition.setValue(1);
    }
  }

  const page = stack[stack.length - 1] ?? initialPage;

  const startTransition = (direction: 1 | -1, slide: boolean) => {
    setTransitionDirection(direction);

    transition.stopAnimation();

    if (!slide || reduceMotion) {
      transition.setValue(1);
      return;
    }

    transition.setValue(0);
    Animated.timing(transition, {
      toValue: 1,
      duration: PAGE_TRANSITION_DURATION,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const pushPage = (next: Page) => {
    const current = stack[stack.length - 1] ?? initialPage;
    startTransition(1, shouldSlide(current, next));
    setStack((current) => [...current, next]);
  };

  const popPage = () => {
    if (stack.length <= 1) {
      return;
    }

    const current = stack[stack.length - 1] ?? initialPage;
    const previous = stack[stack.length - 2] ?? initialPage;
    startTransition(-1, shouldSlide(current, previous));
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

type ReaderSettingsSheetProps = {
  visible: boolean;
  colors: ReaderPanelColors;
  pageKey: string;
  /** 首页和短菜单按内容收缩，选择器独占底栏，设置列表固定高度。 */
  layout: 'main' | 'menu' | 'picker' | 'list';
  navigation: {
    onBack?: () => void;
    transition: Animated.Value;
    transitionDirection: 1 | -1;
  };
  children: ReactNode;
} & (
  | { presentation: 'embedded'; title: string | null }
  | {
      presentation?: 'modal';
      title: string;
      palette: ReaderPalette;
      bottomInset: number;
      closeLabel: string;
      onClose: () => void;
    }
);

/** 内嵌首页直接显示设置项，子页保留返回导航，独立弹窗另有关闭按钮。 */
export function ReaderSettingsSheet(props: ReaderSettingsSheetProps) {
  const { visible, colors, title, pageKey, layout, navigation, children } = props;
  const { onBack, transition, transitionDirection } = navigation;
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const embedded = props.presentation === 'embedded';
  const collapseOnBack = layout === 'picker' || (embedded && layout === 'menu');
  const panelBottom = embedded
    ? 0
    : Math.max(props.bottomInset - theme.spacing.md, theme.spacing.md);
  const panelMaxHeight = Math.round(
    Math.min(
      windowHeight * PANEL_MAX_HEIGHT_RATIO,
      windowHeight - insets.top - panelBottom - theme.spacing.xl,
    ),
  );
  const panelSize = layout === 'list' ? { height: panelMaxHeight } : { maxHeight: panelMaxHeight };
  const translateX = transition.interpolate({
    inputRange: [0, 1],
    outputRange: [transitionDirection * PAGE_TRANSITION_OFFSET, 0],
  });

  const panelContent = (
    <Animated.View style={[styles.page, { opacity: transition, transform: [{ translateX }] }]}>
      {title !== null ? (
        <View style={styles.header}>
          <View style={styles.headerSide}>
            {onBack ? (
              <PanelCircleButton
                colors={colors}
                symbol={collapseOnBack ? 'chevron.down' : 'chevron.left'}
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
            {!embedded ? (
              <PanelCircleButton
                colors={colors}
                symbol="xmark"
                label={props.closeLabel}
                onPress={props.onClose}
              />
            ) : null}
          </View>
        </View>
      ) : null}

      <ScrollView
        key={pageKey}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.pageContent,
          (!embedded || layout === 'picker') && styles.standaloneContent,
          layout === 'main' ? styles.mainContent : styles.listContent,
        ]}
      >
        {children}
      </ScrollView>
    </Animated.View>
  );

  if (embedded) {
    return visible ? <View style={[styles.embeddedPanel, panelSize]}>{panelContent}</View> : null;
  }

  const { palette, onClose } = props;
  const panel = (
    <ReaderGlass
      dark={colors.dark}
      veil={buildReaderToolbarVeil(palette.background, 0.6)}
      borderColor={palette.separator}
      style={[styles.panel, panelSize]}
    >
      {panelContent}
    </ReaderGlass>
  );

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
          {panel}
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
  embeddedPanel: {
    width: '100%',
    flexShrink: 1,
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
  },
  standaloneContent: {
    paddingBottom: 18,
  },
  mainContent: {
    gap: 14,
  },
  listContent: {
    gap: 22,
  },
});
