import { CircleAlert, RotateCw } from 'lucide-react-native';
import { useMemo, useState, type ComponentType, type Ref } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import RawWebView from 'react-native-webview';

import { useAppTheme } from '@/theme';

import { AppButton } from './AppButton';
import { AppText } from './AppText';
import { buildPreloadScript, PageNotice } from './SourceWebPage';

export interface ReviewWebHandle {
  injectJavaScript: (script: string) => void;
}

interface WebViewProps {
  ref?: Ref<ReviewWebHandle>;
  source: { uri: string } | { html: string; baseUrl: string };
  sharedCookiesEnabled?: boolean;
  injectedJavaScriptBeforeContentLoaded?: string;
  injectedJavaScript?: string;
  onMessage?: (event: { nativeEvent: { data: string } }) => void;
  style?: StyleProp<ViewStyle>;
  onLoadStart?: () => void;
  onLoadEnd?: () => void;
  onError?: () => void;
  onHttpError?: (event: { nativeEvent?: { statusCode?: number } }) => void;
}

/** react-native-webview 在 React 19 下的 props 声明会收窄成 never，按用到的能力收窄 */
const WebView = RawWebView as unknown as ComponentType<WebViewProps>;

export interface ReviewWebViewProps {
  uri: string;
  style?: StyleProp<ViewStyle>;
  webRef?: Ref<ReviewWebHandle>;
  html?: string;
  preloadJs?: string;
  script?: string;
  onMessage?: (data: string) => void;
  onReady?: () => void;
  onFailure?: () => void;
  onClose?: () => void;
}

/**
 * 评论网页视图。
 *
 * 书源评论规则缺失或只提供评论网页时使用。网络错误与非 2xx 状态都会给出明确提示，
 * 并在面板内直接重试，不需要退出应用重新打开。
 */
export function ReviewWebView({
  uri,
  style,
  webRef,
  html,
  preloadJs,
  script,
  onMessage,
  onReady,
  onFailure,
  onClose,
}: ReviewWebViewProps) {
  const theme = useAppTheme();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState('');
  const source = useMemo(() => (html?.trim() ? { html, baseUrl: uri } : { uri }), [html, uri]);
  const preload = buildPreloadScript(preloadJs, attempt, false);

  const retry = () => {
    setError(null);
    setLoading(true);
    setAttempt((value) => value + 1);
  };

  return (
    <View style={[styles.root, style]}>
      <WebView
        key={attempt}
        ref={webRef}
        style={[styles.web, { backgroundColor: theme.colors.surface }]}
        source={source}
        sharedCookiesEnabled
        injectedJavaScriptBeforeContentLoaded={preload}
        injectedJavaScript={script}
        onMessage={({ nativeEvent: { data } }) => {
          if (preload && data.length < 4096) {
            try {
              const event = JSON.parse(data);
              if (event?.id === attempt && event.type === 'rf-source-close') return onClose?.();
              if (event?.id === attempt && event.type === 'rf-source-notice') {
                if (typeof event.text === 'string') setNotice(event.text.slice(0, 512));
                return;
              }
            } catch {
              return;
            }
          }
          onMessage?.(data);
        }}
        onLoadStart={() => {
          if (!error) {
            setLoading(true);
          }
        }}
        onLoadEnd={() => {
          setLoading(false);
          onReady?.();
        }}
        onError={() => {
          setLoading(false);
          setError('评论页面加载失败，请检查网络后重试');
          onFailure?.();
        }}
        onHttpError={(event) => {
          const status = event.nativeEvent?.statusCode ?? 0;

          // 原生层只对主文档触发 onHttpError，重定向后最终 URL 变化也应提示
          if (status >= 400) {
            setLoading(false);
            setError(
              status === 401
                ? '评论页面需要登录，请检查书源的登录状态后重试'
                : `评论页面加载失败（HTTP ${status}）`,
            );
            onFailure?.();
          }
        }}
      />

      {notice ? <PageNotice key={notice} text={notice} /> : null}

      {loading && !error ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            styles.overlay,
            { backgroundColor: theme.colors.surface },
          ]}
        >
          <ActivityIndicator color={theme.colors.accent} />
          <AppText variant="footnote" color="secondaryLabel" style={styles.hint}>
            正在加载评论页面
          </AppText>
        </View>
      ) : null}

      {error ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            styles.overlay,
            styles.errorOverlay,
            { backgroundColor: theme.colors.surface },
          ]}
        >
          <CircleAlert size={30} color={theme.colors.secondaryLabel} strokeWidth={1.8} />
          <AppText variant="subheadline" color="secondaryLabel" style={styles.errorText}>
            {error}
          </AppText>
          <AppButton label="重试" variant="secondary" icon={RotateCw} onPress={retry} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
  },
  web: {
    flex: 1,
  },
  overlay: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorOverlay: {
    gap: 12,
  },
  hint: {
    marginTop: 10,
  },
  errorText: {
    textAlign: 'center',
  },
});
