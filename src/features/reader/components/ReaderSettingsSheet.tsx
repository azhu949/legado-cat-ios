import { BottomSheet, Group, Host, RNHostView } from '@expo/ui/swift-ui';
import {
  preferredColorScheme,
  presentationBackground,
  presentationDetents,
  presentationDragIndicator,
} from '@expo/ui/swift-ui/modifiers';
import { useLayoutEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  type ScrollViewProps,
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
/** 原生设置弹窗的默认高度，容纳拖动条、页头和四行分组入口。 */
const SHEET_COMPACT_HEIGHT = 360;
/** 按「顶栏与菜单」的分组、操作行和说明预留空间，更长的动作列表在面板内滚动。 */
const SHEET_EXPANDED_HEIGHT = 584;
/** 矮窗口也要让上拉至少多显示一行设置。 */
const SHEET_HEIGHT_STEP = 56;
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

export type ReaderSettingsLayout = 'main' | 'menu' | 'sections' | 'list';

type ReaderSettingsSheetProps = {
  visible: boolean;
  colors: ReaderPanelColors;
  pageKey: string;
  layout: ReaderSettingsLayout;
  children: ReactNode;
} & (
  | { presentation: 'embedded'; title: null; navigation?: never }
  | ({
      title: string;
      palette: ReaderPalette;
      closeLabel: string;
      onClose: () => void;
      navigation: {
        onBack?: () => void;
        transition: Animated.Value;
        transitionDirection: 1 | -1;
      };
    } & (
      | {
          presentation: 'native';
          headerLeading?: ReactNode;
          sectionBar?: ReactNode;
          compactHeight?: number;
          backOnRight?: boolean;
          onDismiss: () => void;
        }
      | { presentation?: 'modal'; bottomInset: number }
    ))
);

/** 内嵌首页直接显示设置项，子页保留返回导航，独立弹窗另有关闭按钮。 */
export function ReaderSettingsSheet(props: ReaderSettingsSheetProps) {
  const { visible, colors, title, pageKey, layout, navigation, children } = props;
  const onBack = navigation?.onBack;
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight, fontScale, scale } = useWindowDimensions();
  const [requiredHeight, setRequiredHeight] = useState(0);
  const embedded = props.presentation === 'embedded';
  const native = props.presentation === 'native';
  const leading = native ? props.headerLeading : null;
  const sideStyle = leading ? styles.headerActionSide : styles.headerSide;
  const rightBack = native && props.backOnRight ? onBack : undefined;
  const panelBottom =
    embedded || native ? 0 : Math.max(props.bottomInset - theme.spacing.md, theme.spacing.md);
  const panelMaxHeight = Math.round(
    Math.min(
      windowHeight * PANEL_MAX_HEIGHT_RATIO,
      windowHeight - insets.top - panelBottom - theme.spacing.xl,
    ),
  );
  const translateX =
    navigation?.transition.interpolate({
      inputRange: [0, 1],
      outputRange: [navigation.transitionDirection * PAGE_TRANSITION_OFFSET, 0],
    }) ?? 0;
  const scrollProps: ScrollViewProps = {
    children,
    contentContainerStyle: [
      styles.pageContent,
      !embedded && styles.standaloneContent,
      layout === 'main' ? styles.mainContent : styles.listContent,
      layout === 'sections' && styles.sectionContent,
    ],
  };

  const panelContent = (
    <Animated.View
      style={[
        native ? styles.fill : styles.page,
        navigation && { opacity: navigation.transition, transform: [{ translateX }] },
      ]}
    >
      {title !== null ? (
        <View style={styles.header}>
          <View style={sideStyle}>
            {onBack && !rightBack ? (
              <PanelCircleButton
                colors={colors}
                symbol="chevron.left"
                label="返回"
                onPress={onBack}
              />
            ) : (
              leading
            )}
          </View>

          <AppText
            variant="headline"
            numberOfLines={1}
            adjustsFontSizeToFit={native}
            maxFontSizeMultiplier={native ? 1.4 : undefined}
            accessibilityRole="header"
            style={[styles.headerTitle, { color: colors.text }]}
          >
            {title}
          </AppText>

          <View style={[sideStyle, styles.headerSideEnd]}>
            <PanelCircleButton
              colors={colors}
              symbol="xmark"
              label={rightBack ? '返回字体' : props.closeLabel}
              onPress={rightBack ?? props.onClose}
            />
          </View>
        </View>
      ) : null}

      {native && props.sectionBar ? (
        <View style={styles.sectionBar}>{props.sectionBar}</View>
      ) : null}

      {native ? (
        <SheetScrollView key={pageKey} {...scrollProps} onMeasure={setRequiredHeight} />
      ) : (
        <ScrollView key={pageKey} {...scrollProps} showsVerticalScrollIndicator={false} />
      )}
    </Animated.View>
  );

  if (native) {
    const textAllowance = Math.round(160 * Math.max(0, Math.min(fontScale, 1.3) - 1));
    const available = windowHeight - insets.top - insets.bottom;
    const compactHeight = Math.min(
      (props.compactHeight ?? SHEET_COMPACT_HEIGHT) + textAllowance,
      panelMaxHeight,
      available - theme.spacing.xl - SHEET_HEIGHT_STEP,
    );
    // 竖屏给正文留出约四分之一的空间，所有分类共用同一展开高度。
    const expandedHeight = Math.min(
      SHEET_EXPANDED_HEIGHT + textAllowance,
      Math.max(Math.round(available * 0.75), compactHeight + SHEET_HEIGHT_STEP),
    );
    return (
      <NativeSettingsSheet
        {...props}
        compactHeight={compactHeight}
        expandedHeight={expandedHeight}
        canExpand={requiredHeight > compactHeight + 1 / scale}
      >
        {panelContent}
      </NativeSettingsSheet>
    );
  }

  const panelSize = layout === 'list' ? { height: panelMaxHeight } : { maxHeight: panelMaxHeight };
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

/** 随 pageKey 重建，等本页的页头（含分区栏）和内容都量好再更新档位。 */
function SheetScrollView({
  onMeasure,
  ...props
}: ScrollViewProps & { onMeasure: (height: number) => void }) {
  const [top, setTop] = useState<number>();
  const [contentHeight, setContentHeight] = useState<number>();

  useLayoutEffect(() => {
    if (top === undefined || contentHeight === undefined) return;
    // 拖动时视口高度会变，只计算最后一项的底边，不计末尾留白。
    const contentBottom = top + contentHeight - styles.standaloneContent.paddingBottom;
    onMeasure(styles.nativeSheet.paddingTop + contentBottom);
  }, [top, contentHeight, onMeasure]);

  return (
    <ScrollView
      {...props}
      style={styles.fill}
      showsVerticalScrollIndicator
      onLayout={({ nativeEvent }) => setTop(nativeEvent.layout.y)}
      onContentSizeChange={(_, height) => setContentHeight(height)}
    />
  );
}

/** 长页之间保留用户选择的档位，内容能放下时收起并清除展开状态。 */
function NativeSettingsSheet({
  visible,
  colors,
  palette,
  compactHeight,
  expandedHeight,
  canExpand,
  onClose,
  onDismiss,
  children,
}: Extract<ReaderSettingsSheetProps, { presentation: 'native' }> & {
  compactHeight: number;
  expandedHeight: number;
  canExpand: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  if (!canExpand && expanded) setExpanded(false);
  const compact = { height: compactHeight };
  const tall = { height: expandedHeight };
  const scheme = colors.dark ? 'dark' : 'light';

  return (
    <Host style={styles.host} pointerEvents="none" colorScheme={scheme} seedColor={colors.accent}>
      <BottomSheet
        isPresented={visible}
        onIsPresentedChange={(open) => {
          if (!open) onClose();
        }}
        onDismiss={onDismiss}
      >
        <Group
          modifiers={[
            preferredColorScheme(scheme),
            presentationBackground(palette.background),
            presentationDetents(canExpand ? [compact, tall] : [compact], {
              selection: canExpand && expanded ? tall : compact,
              onSelectionChange: (detent) => {
                if (!canExpand || typeof detent !== 'object' || !('height' in detent)) return;
                if (detent.height === expandedHeight || detent.height === compactHeight) {
                  setExpanded(detent.height === expandedHeight);
                }
              },
            }),
            presentationDragIndicator(canExpand ? 'visible' : 'hidden'),
          ]}
        >
          <RNHostView>
            <View style={styles.nativeSheet}>{children}</View>
          </RNHostView>
        </Group>
      </BottomSheet>
    </Host>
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
  fill: {
    flex: 1,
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
  headerActionSide: {
    width: 52,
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
  sectionBar: {
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  host: {
    position: 'absolute',
  },
  nativeSheet: {
    flex: 1,
    width: '100%',
    maxWidth: PANEL_MAX_WIDTH,
    alignSelf: 'center',
    paddingTop: 10,
  },
  sectionContent: {
    gap: 14,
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
