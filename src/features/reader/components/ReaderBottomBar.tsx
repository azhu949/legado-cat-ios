import { Background, Host, Overlay, RNHostView, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  Animation,
  animation,
  background,
  clipped,
  frame,
  offset,
  opacity,
  padding,
} from '@expo/ui/swift-ui/modifiers';
import {
  useEffect,
  useLayoutEffect,
  useState,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AutoReadSettingsContent,
  type AutoReadSettingsContentProps,
} from '@/features/reader/components/AutoReadPanel';
import { ReaderGlass } from '@/features/reader/components/ReaderGlass';
import {
  ReaderSettingsPanel,
  useReaderSettingsNavigation,
} from '@/features/reader/components/ReaderSettingsPanel';
import {
  ReaderSettingsSheet,
  useReaderSettingsPages,
} from '@/features/reader/components/ReaderSettingsSheet';
import { SourceIconButton } from '@/features/source/components/SourceIconButton';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useAppTheme } from '@/theme';

const PANEL_DURATION = 0.3;
const PANEL_ANIMATION = Animation.smooth({ duration: PANEL_DURATION });
const MATCH_HEIGHT = { vertical: true };

export type ReaderBottomBarMode = 'progress' | 'settings';

interface ReaderToolbarsProps {
  mode: ReaderBottomBarMode;
  visible: boolean;
  topBar: ReactElement;
  reduceMotion: boolean;
  maxHeight: number;
  dark: boolean;
  veil: string;
  settings: Omit<ComponentProps<typeof ReaderSettingsPanel>, 'pages' | 'active'>;
  audio: ReactNode;
  progress: ReactNode;
  toolbar: ReactNode;
  onSearch?: () => void;
  onProgressHeightChange: (height: number) => void;
}

export function useReaderToolbarMotion(mode: ReaderBottomBarMode | null) {
  const reduceMotion = useReduceMotion();
  const [mountedMode, setMountedMode] = useState(mode);
  if (mode !== mountedMode && (mode || reduceMotion)) setMountedMode(mode);

  // 整体滑出时保留原面板，避免外观先跳回进度栏。中途重新打开会取消回收。
  useEffect(() => {
    if (mode || !mountedMode) return;
    const timer = setTimeout(() => setMountedMode(null), PANEL_DURATION * 1000);
    return () => clearTimeout(timer);
  }, [mode, mountedMode]);

  return { reduceMotion, mountedMode };
}

export function ReaderToolbars({
  mode,
  visible,
  topBar,
  reduceMotion,
  maxHeight,
  dark,
  veil,
  settings,
  audio,
  progress,
  toolbar,
  onSearch,
  onProgressHeightChange,
}: ReaderToolbarsProps) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const sideInsets = { paddingLeft: insets.left, paddingRight: insets.right };
  const showSettings = mode === 'settings';
  const pages = useReaderSettingsNavigation(showSettings, reduceMotion);
  const picker = showSettings && pages.page.name === 'pageMode';
  const [topHeight, setTopHeight] = useState(0);
  const [toolbarHeight, setToolbarHeight] = useState(0);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [progressHeight, setProgressHeight] = useState(0);
  const [settingsHeight, setSettingsHeight] = useState(0);
  // 从子页收起时保留其内容淡出，重开时直接使用首页的上次测量值。
  const [mainHeight, setMainHeight] = useState(0);
  const mainPage = pages.page.name === 'main';

  // 两层各自按内容测量。切换时只改变 SwiftUI 的裁切高度，不让滚动区逐帧重新排版。
  const available = Math.max(0, maxHeight - toolbarHeight - headerHeight);
  const compact = Math.min(available, progressHeight);
  const expanded = Math.min(available, mainPage ? mainHeight : settingsHeight);
  const settingsVisible = showSettings && expanded > 0;
  const contentHeight = settingsVisible ? expanded : compact;
  const panelHeight = contentHeight > 0 ? headerHeight + contentHeight : 0;
  // 外观的高度变化独立于整组工具栏的位移。
  const animationHeight = settingsVisible ? panelHeight : 0;

  // 首次布局先把两栏放到各自的屏幕边缘，下一帧一起滑入。切换外观时不重播。
  const measured = topHeight > 0 && toolbarHeight > 0 && headerHeight > 0 && progressHeight > 0;
  // 减弱动态效果仅跳过入场动画，设置页仍需等首次测量完成。
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    if (!measured || ready) return;
    const handle = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(handle);
  }, [measured, ready]);

  const open = visible && (ready || reduceMotion);
  // 初测时移到屏幕外，避免透明的父容器影响原生玻璃材质的初始化。
  const bottomDistance = measured || ready ? toolbarHeight + panelHeight : maxHeight;
  const slide = (distance: number) =>
    reduceMotion ? [] : [offset({ y: open ? 0 : distance }), animation(PANEL_ANIMATION, open)];

  const progressBarHeight =
    toolbarHeight && headerHeight && compact
      ? Math.ceil(toolbarHeight + headerHeight + compact)
      : 0;
  useLayoutEffect(() => {
    if (!picker && progressBarHeight) {
      onProgressHeightChange(progressBarHeight);
    }
  }, [onProgressHeightChange, picker, progressBarHeight]);

  return (
    <View pointerEvents={open ? 'box-none' : 'none'} aria-hidden={!open} style={styles.bars}>
      <Host
        matchContents={MATCH_HEIGHT}
        alignment="top"
        ignoreSafeArea="all"
        onLayoutContent={({ nativeEvent }) => setTopHeight(nativeEvent.height)}
        modifiers={slide(-(topHeight || maxHeight))}
        style={styles.topHost}
      >
        <RNHostView matchContents={MATCH_HEIGHT}>{topBar}</RNHostView>
      </Host>
      <Host
        matchContents={MATCH_HEIGHT}
        alignment="bottom"
        ignoreSafeArea="all"
        modifiers={slide(bottomDistance)}
        style={styles.bottomHost}
      >
        <Background
          alignment="top"
          modifiers={[
            // 底色随整块外观面板伸缩，玻璃未绘制时也能遮住正文。
            background(settingsVisible ? settings.palette.background : 'transparent'),
            ...(reduceMotion ? [] : [animation(PANEL_ANIMATION, animationHeight)]),
          ]}
        >
          {/* 外观随玻璃上沿收放，进度条贴着工具按钮原位显隐。 */}
          <Overlay alignment="bottom" modifiers={[clipped(), padding({ bottom: toolbarHeight })]}>
            <VStack spacing={0} modifiers={[frame({ height: panelHeight, alignment: 'top' })]}>
              <RNHostView matchContents={MATCH_HEIGHT}>
                <View
                  collapsable={false}
                  onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}
                  style={[styles.header, sideInsets]}
                >
                  {picker ? null : audio}
                </View>
              </RNHostView>
              <ZStack modifiers={[opacity(settingsVisible ? 1 : 0)]}>
                <RNHostView matchContents={MATCH_HEIGHT}>
                  <View
                    collapsable={false}
                    onLayout={({ nativeEvent: { layout } }) => {
                      setSettingsHeight(layout.height);
                      if (mainPage) setMainHeight(layout.height);
                    }}
                    pointerEvents={settingsVisible ? 'auto' : 'none'}
                    aria-hidden={!settingsVisible}
                    style={[sideInsets, { maxHeight: available }]}
                  >
                    {/*
                     * 首次打开工具栏时，SwiftUI 还没有给 RNHostView 一个稳定的宽度。
                     * 如果这时就挂载设置页，首页的可换行按钮会按内容自然宽度测量，
                     * 后续即使工具栏完成入场，也会继续沿用错误的三列布局。
                     * 等首次测量完成后再挂载，设置页会在屏幕宽度内完成布局，
                     * 同时避免首次入场动画与设置页的自然尺寸测量抢同一个布局事务。
                     */}
                    {ready ? (
                      <ReaderSettingsPanel
                        {...settings}
                        pages={pages}
                        active={visible && showSettings}
                      />
                    ) : null}
                  </View>
                </RNHostView>
              </ZStack>
            </VStack>
            <Overlay.Content>
              <ZStack modifiers={[opacity(settingsVisible ? 0 : 1)]}>
                <RNHostView matchContents={MATCH_HEIGHT}>
                  <View
                    collapsable={false}
                    onLayout={(event) => setProgressHeight(event.nativeEvent.layout.height)}
                    pointerEvents={settingsVisible ? 'none' : 'auto'}
                    aria-hidden={settingsVisible}
                    style={sideInsets}
                  >
                    <View style={styles.progress}>{progress}</View>
                  </View>
                </RNHostView>
              </ZStack>
            </Overlay.Content>
          </Overlay>
          {/* 一整块玻璃始终保持原尺寸，固定在面板上沿，超出屏幕的部分由外层裁切。 */}
          <Background.Content>
            <RNHostView matchContents={MATCH_HEIGHT}>
              <View collapsable={false} pointerEvents="none" style={{ height: maxHeight }}>
                <ReaderGlass
                  dark={dark}
                  veil={veil}
                  borderColor={settings.palette.separator}
                  style={styles.glass}
                >
                  {null}
                </ReaderGlass>
                <View style={styles.highlight} />
              </View>
            </RNHostView>
          </Background.Content>
        </Background>
        {/* 与进度、音频和玻璃一起滑动，外观展开时按钮仍贴底。 */}
        <RNHostView matchContents={MATCH_HEIGHT}>
          <View
            collapsable={false}
            onLayout={(event) => setToolbarHeight(event.nativeEvent.layout.height)}
            style={[sideInsets, { paddingBottom: Math.max(insets.bottom - theme.spacing.sm, 0) }]}
          >
            {picker ? null : toolbar}
          </View>
        </RNHostView>
      </Host>
      {/* 工具栏退场时仍挂载，搜索按钮随展开状态立即移除。 */}
      {open && !showSettings && progressBarHeight > 0 && onSearch ? (
        <View
          style={[
            styles.searchButton,
            {
              bottom: Math.max(insets.bottom + 170, progressBarHeight + theme.spacing.md),
              backgroundColor: settings.palette.toolbar,
              borderColor: settings.palette.separator,
            },
          ]}
        >
          <SourceIconButton
            symbol="magnifyingglass"
            size={28}
            boxSize={56}
            tintColor={settings.palette.text}
            label="搜索正文"
            onPress={onSearch}
          />
        </View>
      ) : null}
    </View>
  );
}

type AutoReadSettingsBarProps = AutoReadSettingsContentProps &
  Pick<ReaderToolbarsProps, 'maxHeight' | 'reduceMotion' | 'veil'> & {
    onClose: () => void;
  };

/** 在自动阅读期间预先量好卡片，让展开和收起共用固定在底部的原生容器。 */
export function AutoReadSettingsBar({
  visible,
  maxHeight,
  reduceMotion,
  veil,
  onClose,
  ...settings
}: AutoReadSettingsBarProps) {
  const { colors, state } = settings;
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const { navigation } = useReaderSettingsPages(visible, 'autoRead');
  const [height, setHeight] = useState(0);
  const keepMounted = visible || state !== 'off';
  const [mounted, setMounted] = useState(keepMounted);
  if (keepMounted && !mounted) setMounted(true);

  // 返回时保持已测量的面板。退出自动阅读后才回收，计时器不参与动画或交互状态切换。
  useEffect(() => {
    if (keepMounted || !mounted) return;
    const timer = setTimeout(
      () => {
        setMounted(false);
        setHeight(0);
      },
      reduceMotion ? 0 : PANEL_DURATION * 1000,
    );
    return () => clearTimeout(timer);
  }, [keepMounted, mounted, reduceMotion]);

  if (!mounted) return null;

  const fullHeight = Math.min(height, maxHeight);
  const open = visible && fullHeight > 0;
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={visible ? 'box-none' : 'none'}
      aria-hidden={!open}
    >
      <Host
        alignment="bottom"
        ignoreSafeArea="all"
        style={[styles.autoReadHost, { height: maxHeight }]}
      >
        <VStack
          spacing={0}
          modifiers={[
            frame({ height: open ? fullHeight : 0, alignment: 'top' }),
            clipped(),
            opacity(open ? 1 : 0),
            // 初测前就点开时，Host 和外框也保持同高，只有内框从底部展开。
            frame({ height: maxHeight, alignment: 'bottom' }),
            ...(reduceMotion ? [] : [animation(PANEL_ANIMATION, open)]),
          ]}
        >
          <RNHostView matchContents={MATCH_HEIGHT}>
            <View
              collapsable={false}
              onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
              style={[
                styles.header,
                {
                  maxHeight,
                  paddingLeft: insets.left,
                  paddingRight: insets.right,
                  paddingBottom: Math.max(insets.bottom - theme.spacing.sm, 0),
                },
              ]}
            >
              <ReaderGlass
                dark={colors.dark}
                veil={veil}
                borderColor={colors.separator}
                style={styles.autoReadGlass}
              >
                {null}
              </ReaderGlass>
              <View pointerEvents="none" style={styles.highlight} />
              <ReaderSettingsSheet
                visible
                colors={colors}
                presentation="embedded"
                title="自动阅读"
                pageKey="autoRead"
                layout="picker"
                navigation={{ ...navigation, onBack: onClose }}
              >
                <AutoReadSettingsContent {...settings} visible={open} />
              </ReaderSettingsSheet>
            </View>
          </RNHostView>
        </VStack>
      </Host>
      {/* 关闭热区盖住 Host 的空白部分，给卡片内的按钮和滑块留出操作区域。 */}
      {visible ? (
        <Pressable
          style={[StyleSheet.absoluteFill, { bottom: fullHeight }]}
          accessibilityRole="button"
          accessibilityLabel="关闭自动阅读设置"
          onPress={onClose}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bars: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  topHost: {
    width: '100%',
  },
  bottomHost: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
  },
  searchButton: {
    position: 'absolute',
    right: 18,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 2 },
  },
  autoReadHost: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
    overflow: 'hidden',
  },
  autoReadGlass: {
    ...StyleSheet.absoluteFill,
    borderWidth: 0,
  },
  glass: {
    flex: 1,
    borderWidth: 0,
  },
  highlight: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255, 255, 255, 0.32)',
  },
  header: {
    paddingTop: 6,
  },
  progress: {
    paddingHorizontal: 12,
    paddingBottom: 2,
  },
});
