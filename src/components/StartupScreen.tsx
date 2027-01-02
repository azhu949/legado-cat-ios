import { Image } from 'expo-image';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  ScrollView,
  StyleSheet,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { hideNativeSplash } from '@/hooks/useStartupSplash';
import { useAppStore, type BootstrapStage, type BootstrapStatus } from '@/stores/appStore';
import { createTheme, startupColors } from '@/theme';
import { AppThemeScope } from '@/theme/ThemeProvider';
import { AppButton } from './ui/AppButton';
import { AppText } from './ui/AppText';

const MARK_SIZE = 144; // 与原生启动屏的 imageWidth 一致
const stageLabels: Record<BootstrapStage, string> = {
  database: '正在准备本地书库',
  cleanup: '正在整理本地书籍',
  preferences: '正在恢复阅读设置',
};

type Feedback = 'native' | 'loading' | 'slow' | 'timeout';

interface StartupScreenProps {
  status: BootstrapStatus;
  error: string | null;
  onRetry: () => void;
}

/** 快速启动只显示系统启动屏。超时仅更新提示，不能打断迁移或并发重试。 */
export function StartupScreen({ status, error, onRetry }: StartupScreenProps) {
  const [feedback, setFeedback] = useState<Feedback>('native');
  const stage = useAppStore((state) => state.bootstrapStage);

  useEffect(() => {
    if (status !== 'initializing') return;
    const loading = setTimeout(() => setFeedback('loading'), 2_000);
    const slow = setTimeout(() => setFeedback('slow'), 10_000);
    const timeout = setTimeout(() => setFeedback('timeout'), 30_000);
    return () => {
      clearTimeout(loading);
      clearTimeout(slow);
      clearTimeout(timeout);
    };
  }, [status]);

  if (feedback === 'native' && status !== 'error') return null;

  function retry() {
    setFeedback('loading');
    onRetry();
  }

  const message = status === 'ready' ? '正在打开页面' : stageLabels[stage];
  return (
    <StartupFeedback
      message={message}
      feedback={status === 'ready' ? 'loading' : feedback}
      error={error}
      onRetry={retry}
    />
  );
}

interface StartupFeedbackProps {
  message: string;
  feedback: Feedback;
  error: string | null;
  onRetry: () => void;
}

function StartupFeedback({ message, feedback, error, onRetry }: StartupFeedbackProps) {
  // 原生启动屏使用系统外观。恢复应用内主题时保持启动标识和底色不变。
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const theme = useMemo(() => {
    const base = createTheme(scheme);
    return { ...base, colors: { ...base.colors, ...startupColors[scheme] } };
  }, [scheme]);
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { colors, spacing } = theme;
  // 默认与原生标识同心。横屏等高度受限时，给提示和重试操作留出空间。
  const centeredTop = (height - MARK_SIZE) / 2;
  const availableTop = height - insets.bottom - MARK_SIZE - 156;
  const reduceMotion = useReduceMotion(true);
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    // 正常在标识显示后交接，图片解码没有回调时仍能看到提示和重试按钮。
    const timer = setTimeout(hideNativeSplash, 600);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (error || reduceMotion) return;
    const breathe = Animated.loop(
      Animated.sequence(
        [0.86, 1].map((toValue) =>
          Animated.timing(opacity, {
            toValue,
            duration: 1400,
            useNativeDriver: true,
            isInteraction: false,
          }),
        ),
      ),
    );
    breathe.start();
    return () => {
      breathe.stop();
      opacity.setValue(1);
    };
  }, [error, opacity, reduceMotion]);

  return (
    <AppThemeScope value={theme}>
      <ScrollView
        accessibilityViewIsModal
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}
        contentInsetAdjustmentBehavior="never"
        bounces={false}
        contentContainerStyle={{
          alignItems: 'center',
          paddingTop: Math.max(insets.top, Math.min(centeredTop, availableTop)),
          paddingBottom: insets.bottom + spacing.xxl,
          paddingHorizontal: Math.max(insets.left, insets.right) + spacing.xl,
        }}
      >
        <Animated.View style={{ opacity }}>
          <Image
            source={
              scheme === 'dark'
                ? require('../../assets/images/startup-mark-dark.png')
                : require('../../assets/images/startup-mark.png')
            }
            style={{ width: MARK_SIZE, height: MARK_SIZE }}
            contentFit="contain"
            cachePolicy="memory"
            accessibilityLabel="阅读喵"
            accessible
            onDisplay={hideNativeSplash}
            onError={hideNativeSplash}
          />
        </Animated.View>
        <View style={[styles.feedback, { marginTop: spacing.xl, gap: spacing.md }]}>
          {error ? (
            <>
              <AppText accessibilityRole="alert" variant="callout" style={styles.center}>
                {error}
              </AppText>
              <View style={{ minWidth: 112, marginTop: spacing.sm }}>
                <AppButton label="重试" onPress={onRetry} fullWidth />
              </View>
            </>
          ) : (
            <>
              <ActivityIndicator color={colors.accent} accessible={false} />
              <AppText
                accessibilityLiveRegion="polite"
                color="secondaryLabel"
                variant="subheadline"
                style={styles.center}
              >
                {message}
              </AppText>
              {feedback === 'slow' || feedback === 'timeout' ? (
                <AppText accessibilityRole="alert" variant="subheadline" style={styles.center}>
                  {feedback === 'timeout'
                    ? '启动已超过 30 秒。请继续等待，如果长时间没有进展，请重新打开应用。'
                    : '本次启动需要多一点时间，请稍候。'}
                </AppText>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>
    </AppThemeScope>
  );
}

const styles = StyleSheet.create({
  feedback: { alignItems: 'center', maxWidth: 320 },
  center: { textAlign: 'center' },
});
