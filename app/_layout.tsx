import { isRunningInExpoGo } from 'expo';
import {
  DarkTheme,
  DefaultTheme,
  router,
  Stack,
  ThemeProvider as NavigationThemeProvider,
  usePathname,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { View, type ColorValue } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { SourceBrowserHost } from '@/components/ui/SourceBrowserHost';
import { SourceWebViewHost } from '@/components/ui/SourceWebViewHost';
import { BookOpeningProvider } from '@/features/bookshelf/components/BookOpening';
import { AppUpdateDownload } from '@/features/profile/components/AppUpdateDownload';
import { SourceEditButton } from '@/features/source/components/SourceEditButton';
import { SourceNavButton } from '@/features/source/components/SourceNavButton';
import { useDatabaseBootstrap } from '@/hooks/useDatabaseBootstrap';
import { useStartupSplash } from '@/hooks/useStartupSplash';
import { lockPortraitOrientation } from '@/services/screenOrientation';
import { AppThemeProvider, useAppTheme } from '@/theme';
import { READER_BACK_GESTURE_WIDTH } from '@/theme/readerGestureThresholds';
import { installGlobalErrorLogging } from '@/utils/logger';

// Expo Go 的原生状态栏行为由宿主应用的 Info.plist 决定。
const isExpoGo = isRunningInExpoGo();

SplashScreen.preventAutoHideAsync().catch(() => {
  // 启动屏可能已经隐藏，忽略重复调用
});

installGlobalErrorLogging();

// 用当前栈项的返回状态，避免转场时读到上一页的 router.canGoBack()。
function fallbackBackButton(path: '/(tabs)/profile' | '/backup' | '/about', label: string) {
  return function HeaderLeft({
    canGoBack,
    tintColor,
  }: {
    canGoBack?: boolean;
    tintColor?: ColorValue;
  }) {
    return canGoBack ? null : (
      <SourceNavButton
        symbol="chevron.left"
        label={label}
        tintColor={tintColor}
        onPress={() => router.replace(path)}
      />
    );
  };
}

const profileHeaderLeft = fallbackBackButton('/(tabs)/profile', '返回我的页面');
const webDavHeaderLeft = fallbackBackButton('/backup', '返回备份与恢复');
const aboutHeaderLeft = fallbackBackButton('/about', '返回关于我们');

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppThemeProvider>
          <BookOpeningProvider>
            <RootNavigator />
          </BookOpeningProvider>
        </AppThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function RootNavigator() {
  const theme = useAppTheme();
  const { status, error, retry } = useDatabaseBootstrap();
  const pathname = usePathname();
  const isReaderRoute = pathname.startsWith('/reader/');
  const splashVisible = useStartupSplash(status);

  // 应用默认竖屏；阅读页在聚焦时按设置自行切换方向，离开后这里重新锁回竖屏
  useEffect(() => {
    if (isReaderRoute) {
      return;
    }

    void lockPortraitOrientation();
  }, [isReaderRoute]);

  const navigationTheme = useMemo(() => {
    const baseTheme = theme.scheme === 'dark' ? DarkTheme : DefaultTheme;

    return {
      ...baseTheme,
      colors: {
        ...baseTheme.colors,
        primary: theme.colors.accent,
        background: theme.colors.background,
        card: theme.colors.surface,
        text: theme.colors.label,
        border: theme.colors.separator,
        notification: theme.colors.accent,
      },
    };
  }, [theme]);

  if (status === 'error') {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          padding: theme.spacing.xxl,
          backgroundColor: theme.colors.background,
        }}
      >
        <AppText variant="title2" style={{ textAlign: 'center' }}>
          无法打开本地数据库
        </AppText>

        <AppText
          variant="subheadline"
          color="secondaryLabel"
          style={{ marginTop: theme.spacing.sm, textAlign: 'center' }}
        >
          {error ?? '请稍后重试'}
        </AppText>

        <View style={{ marginTop: theme.spacing.xl }}>
          <AppButton label="重试" onPress={retry} />
        </View>
      </View>
    );
  }

  // 在入栈时就确定导航栏和返回键的布局，页面只负责搜索、操作按钮等动态内容。
  const nativeHeader = (title: string) => ({
    title,
    headerShown: true,
    headerBackButtonDisplayMode: 'minimal' as const,
    headerTintColor: theme.colors.label,
    headerStyle: { backgroundColor: theme.colors.background },
    headerShadowVisible: false,
    headerTransparent: false,
    // 保留页面从右侧推入，避免 iOS 同时对页面和原生导航栏做两次横向转场。
    animation: 'simple_push' as const,
  });
  const profileHeader = (title: string) => ({
    ...nativeHeader(title),
    // 返回无导航栏的「我的」时，让 UIKit 随页面一起收起标题和工具栏按钮。
    animation: 'default' as const,
    headerLeft: profileHeaderLeft,
  });

  return (
    <NavigationThemeProvider value={navigationTheme}>
      {isExpoGo ? null : <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />}

      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Screen name="(tabs)" options={splashVisible ? { animation: 'none' } : undefined} />
        <Stack.Screen name="book/[id]" />
        <Stack.Screen name="book/switch-source" />
        <Stack.Screen name="book/batch-switch-source" />
        <Stack.Screen name="book/import-url" />
        <Stack.Screen name="group/manage" />
        <Stack.Screen name="group/auto" />
        {/*
          阅读页保留系统侧滑返回：正文中间的横滑归 WebView 翻页，左边缘由系统手势接管。
          iOS 26 起系统返回手势默认全屏响应，会把工具栏里拖动语速滑块的横滑误判成返回，
          这里限定只有屏幕左边缘 40pt 内起手才触发返回。
        */}
        <Stack.Screen
          name="reader/[id]"
          options={{ gestureResponseDistance: { start: 0, end: READER_BACK_GESTURE_WIDTH } }}
        />
        <Stack.Screen
          name="source/[id]"
          options={{
            ...nativeHeader('书源详情'),
            headerTitleStyle: {
              color: theme.colors.label,
              fontSize: theme.typography.headline.fontSize,
              fontWeight: '600',
            },
            // 提前占用编辑按钮的位置，书源加载后只改变可用状态。
            headerRight: () => <SourceEditButton />,
          }}
        />
        <Stack.Screen name="source/groups" />
        <Stack.Screen name="source/order" />
        <Stack.Screen name="source/test/[id]" />
        <Stack.Screen name="source/search/[id]" />
        <Stack.Screen name="source/login/[id]" />
        <Stack.Screen name="source/explore/[id]" />
        <Stack.Screen name="source/logs/[id]" />
        <Stack.Screen name="source/preview" />
        <Stack.Screen name="source/switch" />
        <Stack.Screen name="source/edit/[id]" />
        <Stack.Screen name="source/import" />
        <Stack.Screen name="source/scan" />
        <Stack.Screen name="source/batch-test" />
        <Stack.Screen name="source/subscriptions" />
        <Stack.Screen name="source/rules/[id]" />
        <Stack.Screen name="replace-rules" options={profileHeader('替换净化')} />
        <Stack.Screen name="txt-toc-rules" options={profileHeader('TXT 目录规则')} />
        <Stack.Screen name="highlight-tag-rules" options={profileHeader('高亮标签规则')} />
        <Stack.Screen name="dict-rules" options={profileHeader('词典规则')} />
        <Stack.Screen name="tts-engines" options={profileHeader('朗读引擎')} />
        <Stack.Screen name="dict-query" />
        <Stack.Screen name="rss" options={profileHeader('RSS 订阅')} />
        <Stack.Screen name="rss-sources" />
        <Stack.Screen name="rss-source-edit" />
        <Stack.Screen name="rss-favorites" />
        <Stack.Screen name="rss-article" />
        <Stack.Screen name="offline-books" options={profileHeader('离线管理')} />
        <Stack.Screen name="backup" options={profileHeader('备份与恢复')} />
        <Stack.Screen name="storage" options={profileHeader('存储管理')} />
        <Stack.Screen name="about" options={profileHeader('关于我们')} />
        <Stack.Screen
          name="about-document"
          options={{ ...nativeHeader(''), headerLeft: aboutHeaderLeft }}
        />
        <Stack.Screen
          name="about-update"
          options={{ ...nativeHeader('更新日志'), headerLeft: aboutHeaderLeft }}
        />
        <Stack.Screen name="diagnostics" options={profileHeader('运行日志')} />
        <Stack.Screen
          name="webdav"
          options={{ ...nativeHeader('WebDAV 设置'), headerLeft: webDavHeaderLeft }}
        />
        <Stack.Screen name="reader-settings" options={profileHeader('阅读设置')} />
        <Stack.Screen name="bookshelf-settings" options={profileHeader('书架设置')} />
        <Stack.Screen name="network" options={profileHeader('网络设置')} />
        <Stack.Screen name="bookmarks" options={profileHeader('书签')} />
        <Stack.Screen name="highlights" options={profileHeader('划线')} />
        <Stack.Screen name="reading-history" options={profileHeader('阅读历史')} />
        <Stack.Screen name="local-books" options={profileHeader('本地书籍')} />
      </Stack>

      {/* 全局书源网页弹层与后台 WebView，任意入口的 startBrowser / java.webView 共用 */}
      <SourceBrowserHost />
      <SourceWebViewHost />
      <AppUpdateDownload />
    </NavigationThemeProvider>
  );
}
