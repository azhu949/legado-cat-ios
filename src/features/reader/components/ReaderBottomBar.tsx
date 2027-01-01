import { Host, RNHostView, VStack, ZStack } from '@expo/ui/swift-ui';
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
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ReaderSettingsPanel } from '@/features/reader/components/ReaderSettingsPanel';
import {
  READER_TOP_BAR_HEIGHT,
  ReaderToolbarDivider,
} from '@/features/reader/components/ReaderToolbar';
import { useReduceMotion } from '@/hooks/useReduceMotion';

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
  settings: Omit<ComponentProps<typeof ReaderSettingsPanel>, 'reduceMotion' | 'active'>;
  audio: ReactNode;
  progress: ReactNode;
  toolbar: ReactNode;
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
  settings,
  audio,
  progress,
  toolbar,
  onProgressHeightChange,
}: ReaderToolbarsProps) {
  const insets = useSafeAreaInsets();
  const sideInsets = { paddingLeft: insets.left, paddingRight: insets.right };
  const showSettings = mode === 'settings';
  const [topHeight, setTopHeight] = useState(0);
  const [toolbarHeight, setToolbarHeight] = useState(0);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [progressHeight, setProgressHeight] = useState(0);
  const [settingsHeight, setSettingsHeight] = useState(0);

  // 两层各自按内容测量。切换时只改变 SwiftUI 的裁切高度，不让滚动区逐帧重新排版。
  const available = Math.max(0, maxHeight - toolbarHeight - headerHeight);
  const compact = Math.min(available, progressHeight);
  const expanded = Math.min(available, settingsHeight);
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
  // 初测时移到屏幕外，等两栏都量好再滑入。
  const bottomDistance = measured || ready ? toolbarHeight + panelHeight : maxHeight;
  const slide = (distance: number) =>
    reduceMotion ? [] : [offset({ y: open ? 0 : distance }), animation(PANEL_ANIMATION, open)];

  const progressBarHeight =
    toolbarHeight && headerHeight && compact
      ? Math.ceil(toolbarHeight + headerHeight + compact)
      : 0;
  useLayoutEffect(() => {
    if (progressBarHeight) {
      onProgressHeightChange(progressBarHeight);
    }
  }, [onProgressHeightChange, progressBarHeight]);

  return (
    <View pointerEvents={open ? 'box-none' : 'none'} aria-hidden={!open} style={styles.bars}>
      <Host
        matchContents={MATCH_HEIGHT}
        alignment="top"
        ignoreSafeArea="all"
        onLayoutContent={({ nativeEvent }) => setTopHeight(nativeEvent.height)}
        modifiers={slide(-(topHeight || maxHeight))}
        style={[styles.topHost, { minHeight: insets.top + READER_TOP_BAR_HEIGHT }]}
      >
        {/* 首次测量就限制长标题的宽度。宿主的最小高度随安全区更新，避免旋转后沿用旧高度。 */}
        <RNHostView matchContents={MATCH_HEIGHT} boundedByHost>
          {topBar}
        </RNHostView>
      </Host>
      <Host
        matchContents={MATCH_HEIGHT}
        alignment="bottom"
        ignoreSafeArea="all"
        modifiers={slide(bottomDistance)}
        style={styles.bottomHost}
      >
        {/* 只有分隔线、音频和外观面板随上沿展开。底部按钮和进度栏各自贴底。 */}
        <VStack
          spacing={0}
          modifiers={[
            frame({ height: panelHeight, alignment: 'top' }),
            clipped(),
            padding({ bottom: toolbarHeight }),
            background(settings.palette.background),
            ...(reduceMotion ? [] : [animation(PANEL_ANIMATION, animationHeight)]),
          ]}
        >
          <RNHostView matchContents={MATCH_HEIGHT}>
            <View
              collapsable={false}
              onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}
              style={sideInsets}
            >
              <ReaderToolbarDivider color={settings.palette.separator} />
              <View style={styles.header}>{audio}</View>
            </View>
          </RNHostView>
          <ZStack modifiers={[opacity(settingsVisible ? 1 : 0)]}>
            <RNHostView matchContents={MATCH_HEIGHT}>
              <View
                collapsable={false}
                onLayout={({ nativeEvent }) => setSettingsHeight(nativeEvent.layout.height)}
                pointerEvents={settingsVisible ? 'auto' : 'none'}
                aria-hidden={!settingsVisible}
                style={[sideInsets, { maxHeight: available }]}
              >
                {/* 等宿主宽度稳定再预量设置页，避免首次入场时按内容自然宽度排版。 */}
                {ready ? (
                  <ReaderSettingsPanel
                    {...settings}
                    reduceMotion={reduceMotion}
                    active={visible && showSettings}
                  />
                ) : null}
              </View>
            </RNHostView>
          </ZStack>
        </VStack>
        {/* 进度栏不继承面板的高度动画。展开时立即隐藏，收起时用纸面底色遮住退场内容。 */}
        <ZStack
          modifiers={[
            frame({ height: compact, alignment: 'bottom' }),
            clipped(),
            background(settings.palette.background),
            padding({ bottom: toolbarHeight }),
            opacity(settingsVisible ? 0 : 1),
          ]}
        >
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
        <RNHostView matchContents={MATCH_HEIGHT}>
          <View
            collapsable={false}
            onLayout={(event) => setToolbarHeight(event.nativeEvent.layout.height)}
            style={[sideInsets, { paddingBottom: Math.max(insets.bottom, 8) }]}
          >
            {toolbar}
          </View>
        </RNHostView>
      </Host>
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
  header: {
    paddingTop: 6,
  },
  progress: {
    paddingHorizontal: 18,
    paddingBottom: 4,
  },
});
