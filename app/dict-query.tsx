import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight, Globe, RotateCw, type LucideIcon } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { ActionSheet } from '@/components/ui/ActionSheet';
import { AppText } from '@/components/ui/AppText';
import { EmptyState } from '@/components/ui/EmptyState';
import { TextButton } from '@/components/ui/TextButton';
import { buildDictQueryUrl, isValidDictUrlRule } from '@/services/dictRules';
import { useDictRulesStore } from '@/stores/dictRulesStore';
import { useAppTheme } from '@/theme';
import { mainPageStackOptions, ReaderPageTheme } from '@/theme/ReaderPageTheme';

function hostname(url: string) {
  if (!/^https?:\/\//i.test(url)) return '';
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

interface Query {
  url: string;
  title: string;
  keyword: string;
}

export default function DictQueryScreen() {
  const params = useLocalSearchParams<Partial<Query>>();
  const url = typeof params.url === 'string' ? params.url.trim() : '';
  const title = typeof params.title === 'string' ? params.title.trim() : '';
  const keyword = typeof params.keyword === 'string' ? params.keyword.trim() : '';

  return (
    <ReaderPageTheme>
      <QueryContent key={JSON.stringify([url, keyword, title])} {...{ url, title, keyword }} />
    </ReaderPageTheme>
  );
}

function QueryContent({ url, title, keyword }: Query) {
  const theme = useAppTheme();
  const router = useRouter();
  const rules = useDictRulesStore((state) => state.rules);
  const load = useDictRulesStore((state) => state.load);
  const [current, setCurrent] = useState({ url, title: title || hostname(url) || '词典' });
  const [choosing, setChoosing] = useState(false);

  useEffect(() => {
    void load();
  }, [load]);

  // 始终用阅读器选中的原词查询，不把网页跳转后的地址当作新关键词。
  const alternatives = useMemo(() => {
    if (!keyword) return [];
    return rules.flatMap((rule) => {
      if (!rule.enabled || !isValidDictUrlRule(rule.urlRule)) return [];
      const target = buildDictQueryUrl(rule.urlRule, keyword);
      const host = hostname(target);
      if (!host || target === current.url) return [];
      return [{ value: rule.id, label: rule.name.trim() || host, url: target }];
    });
  }, [rules, keyword, current.url]);

  const choose = alternatives.length ? () => setChoosing(true) : undefined;
  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/profile');
  };

  return (
    <>
      <Stack.Screen
        options={{
          ...mainPageStackOptions(theme),
          title: current.title,
          headerBackVisible: false,
          unstable_headerLeftItems: ({ tintColor }) => [
            {
              type: 'button',
              icon: { type: 'sfSymbol', name: 'xmark' },
              label: '',
              accessibilityLabel: '关闭词典',
              tintColor,
              onPress: close,
            },
          ],
          headerTitle: () => (
            <View style={styles.title}>
              <AppText variant="headline" numberOfLines={1} style={{ color: theme.colors.label }}>
                {current.title}
              </AppText>
              {keyword ? (
                <AppText
                  variant="caption1"
                  numberOfLines={1}
                  style={{ color: theme.colors.secondaryLabel }}
                >
                  {keyword}
                </AppText>
              ) : null}
            </View>
          ),
        }}
      />
      <Stack.Toolbar placement="right">
        {choose ? (
          <Stack.Toolbar.Button icon="book.closed" onPress={choose}>
            更换词典
          </Stack.Toolbar.Button>
        ) : null}
      </Stack.Toolbar>
      <DictionaryBrowser key={current.url} url={current.url} onSwitch={choose} />
      <ActionSheet
        visible={choosing}
        title="更换词典"
        options={alternatives}
        onSelect={(id) => {
          const next = alternatives.find((item) => item.value === id);
          if (next) setCurrent({ url: next.url, title: next.label });
        }}
        onClose={() => setChoosing(false)}
      />
    </>
  );
}

interface Failure {
  url: string;
  status?: number;
  // 关联词条请求在提交前失败时，WebView 仍停留在上一条释义。
  previousVisible: boolean;
}

interface BrowserControlProps {
  label: string;
  icon: LucideIcon;
  disabled?: boolean;
  onPress: () => void;
}

function BrowserControl({ label, icon: Icon, disabled = false, onPress }: BrowserControlProps) {
  const { colors, layout } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.control,
        { minHeight: layout.minTouchTarget, opacity: pressed ? 0.5 : 1 },
      ]}
    >
      <Icon size={21} color={disabled ? colors.tertiaryLabel : colors.accent} />
    </Pressable>
  );
}

function DictionaryBrowser({ url, onSwitch }: { url: string; onSwitch?: () => void }) {
  const { colors, spacing } = useAppTheme();
  const insets = useSafeAreaInsets();
  const web = useRef<ComponentRef<typeof WebView>>(null);
  const requested = useRef(url);
  const committed = useRef('');
  const [source, setSource] = useState(url);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState({ canGoBack: false, canGoForward: false });
  const valid = !!hostname(url);
  const showError = !valid || !!failure;

  function refresh() {
    if (!valid) return;
    setFailure(null);
    setLoading(true);
    // iOS 的 reload 会刷新已提交页面。关联词条尚未提交时应重新请求目标地址。
    if (failure && failure.url !== source) setSource(failure.url);
    else web.current?.reload();
  }

  function back() {
    if (failure?.previousVisible) {
      setFailure(null);
      setLoading(false);
    } else if (history.canGoBack) {
      web.current?.goBack();
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.container}>
        {valid ? (
          <View
            style={styles.container}
            pointerEvents={showError ? 'none' : 'auto'}
            accessibilityElementsHidden={showError}
          >
            <WebView
              ref={web}
              source={{ uri: source }}
              style={styles.web}
              renderLoading={() => <View />}
              onNavigationStateChange={({ canGoBack, canGoForward }) =>
                setHistory({ canGoBack, canGoForward })
              }
              onLoadStart={({ nativeEvent }) => {
                if (hostname(nativeEvent.url)) requested.current = nativeEvent.url;
                setFailure(null);
                setLoading(true);
              }}
              onLoad={({ nativeEvent }) => {
                if (hostname(nativeEvent.url)) {
                  committed.current = nativeEvent.url;
                  // 保持 source 与已提交地址一致。WebKit 对相同地址不会重复导航。
                  setSource(nativeEvent.url);
                }
                setLoading(false);
              }}
              onError={(event) => {
                event.preventDefault();
                const target = requested.current;
                const previous = committed.current;
                if (previous) setSource(previous);
                setFailure({ url: target, previousVisible: !!previous && previous !== target });
                setLoading(false);
              }}
              onHttpError={({ nativeEvent }) => {
                setFailure({
                  url: hostname(nativeEvent.url) ? nativeEvent.url : requested.current,
                  status: nativeEvent.statusCode,
                  previousVisible: false,
                });
                setLoading(false);
              }}
            />
          </View>
        ) : null}
        {showError ? (
          <ScrollView
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}
            contentContainerStyle={styles.error}
            showsVerticalScrollIndicator={false}
          >
            <EmptyState
              icon={Globe}
              title={valid ? '页面加载失败' : '查询地址无效'}
              description={
                !valid
                  ? '词典规则需要有效的 HTTP 或 HTTPS 地址。'
                  : failure?.status
                    ? `词典网站返回 HTTP ${failure.status}，请稍后重试。`
                    : '请检查网络连接后重试。'
              }
              actionLabel={valid ? '重试' : undefined}
              onActionPress={valid ? refresh : undefined}
            />
            {onSwitch ? (
              <TextButton label="更换词典" symbol="book.closed" onPress={onSwitch} fullWidth />
            ) : null}
          </ScrollView>
        ) : loading ? (
          <View style={styles.loading} pointerEvents="none">
            <ActivityIndicator color={colors.accent} accessibilityLabel="正在加载词典" />
          </View>
        ) : null}
      </View>
      {valid ? (
        <View
          style={[
            styles.toolbar,
            {
              borderTopColor: colors.separator,
              paddingBottom: insets.bottom,
              paddingHorizontal: spacing.lg,
            },
          ]}
        >
          <BrowserControl
            label="网页后退"
            icon={ChevronLeft}
            disabled={!history.canGoBack && !failure?.previousVisible}
            onPress={back}
          />
          <BrowserControl
            label="网页前进"
            icon={ChevronRight}
            disabled={!history.canGoForward || failure?.previousVisible}
            onPress={() => web.current?.goForward()}
          />
          <BrowserControl label={failure ? '重试' : '刷新网页'} icon={RotateCw} onPress={refresh} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  title: { alignItems: 'center', maxWidth: '100%' },
  web: { flex: 1, backgroundColor: 'transparent' },
  error: { flexGrow: 1, justifyContent: 'center' },
  toolbar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  control: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
