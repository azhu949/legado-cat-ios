import { Image } from 'expo-image';
import { Stack, useFocusEffect, useNavigationContainerRef, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import {
  Bell,
  ChevronRight,
  CircleAlert,
  LockKeyhole,
  RefreshCw,
  ShieldUser,
  SquareMenu,
  type LucideIcon,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { usePaperLayout } from '@/components/ui/PaperBackdrop';
import { Screen } from '@/components/ui/Screen';
import { Spinner } from '@/components/ui/Spinner';
import { aboutDocuments } from '@/features/profile/aboutDocuments';
import { checkAndNotifyAppUpdate } from '@/features/profile/appUpdateAlerts';
import { APP_VERSION, loadUpdateReminder, saveUpdateReminder } from '@/services/appUpdate';
import { useAppStore } from '@/stores/appStore';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';

const ICON_SIZE = 22;
const PAGE_TITLE = '关于我们';
const reminderHint = '启动时检查更新，每个新版本只提醒一次。';

const aboutArt = {
  light: {
    header: require('../assets/images/about-header.webp'),
    window: require('../assets/images/about-window.webp'),
    hills: require('../assets/images/about-hills.webp'),
  },
  dark: {
    header: require('../assets/images/about-header-night.webp'),
    window: require('../assets/images/about-window-night.webp'),
    hills: require('../assets/images/about-hills-night.webp'),
  },
} as const;

const documentIcons = {
  terms: ShieldUser,
  privacy: LockKeyhole,
  disclaimer: CircleAlert,
} as const;

const documentHints = {
  terms: '使用范围、内容来源与软件许可',
  privacy: '设备数据、联网请求与外部服务',
  disclaimer: '第三方内容、缓存与更新风险',
} as const;

export default function AboutScreen() {
  return (
    <MainPageTheme accentOnFill>
      <AboutScreenContent />
    </MainPageTheme>
  );
}

function AboutScreenContent() {
  const theme = useAppTheme();
  const { colors, layout, radius, scheme, spacing } = theme;
  const groupStyle = {
    backgroundColor: scheme === 'dark' ? colors.fill : colors.surface,
    borderColor: colors.separator,
    borderWidth: layout.hairline,
    borderRadius: radius.card,
  };
  const router = useRouter();
  const ready = useAppStore((state) => state.bootstrapStatus === 'ready');
  const [reminder, setReminder] = useState<boolean | 'loading' | 'failed'>('loading');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!ready || reminder !== 'loading') return;
    let active = true;
    loadUpdateReminder()
      .then((enabled) => {
        if (active) setReminder(enabled);
      })
      .catch(() => {
        if (active) setReminder('failed');
      });
    return () => {
      active = false;
    };
  }, [ready, reminder]);

  const toggleReminder = async (enabled: boolean) => {
    if (saving || typeof reminder !== 'boolean') return;
    setSaving(true);
    setReminder(enabled);
    try {
      await saveUpdateReminder(enabled);
    } catch {
      setReminder(reminder);
      Alert.alert('未能保存更新提醒', '已恢复之前的设置，请稍后重试。');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          ...mainPageStackOptions(theme),
          title: PAGE_TITLE,
          // 标题随窗景一起滚动，透明导航栏只保留原生返回键。
          headerTitle: '',
          headerTransparent: true,
          scrollEdgeEffects: { top: 'hidden' },
          headerStyle: { backgroundColor: 'transparent' },
          headerTintColor: colors.label,
        }}
      />
      <Screen scroll topInset={false}>
        <AboutIntro />
        <View style={{ gap: spacing.lg }}>
          <View style={[groupStyle, scheme === 'light' && styles.checkShadow]}>
            <CheckUpdateRow />
          </View>
          <View style={groupStyle}>
            <AboutRow
              icon={SquareMenu}
              title="更新日志"
              hint={`查看 v${APP_VERSION} 的版本变更`}
              onPress={() => router.push('/about-update')}
              divider
            />
            <AboutRow
              icon={Bell}
              title="更新提醒"
              description={reminder === 'failed' ? '无法读取更新提醒设置，请重试。' : reminderHint}
              hint={reminder === 'failed' ? '读取失败，轻点重试' : undefined}
              onPress={reminder === 'failed' ? () => setReminder('loading') : undefined}
              accessory={
                reminder === 'failed' ? (
                  <AppText variant="callout" color="accent">
                    重试
                  </AppText>
                ) : reminder === 'loading' ? (
                  <Spinner size="small" />
                ) : (
                  <Switch
                    value={reminder}
                    disabled={saving}
                    onValueChange={toggleReminder}
                    accessibilityLabel="更新提醒"
                    accessibilityHint={reminderHint}
                  />
                )
              }
            />
          </View>
          <View style={groupStyle}>
            {aboutDocuments.map(({ id, title }, index) => (
              <AboutRow
                key={id}
                icon={documentIcons[id]}
                title={title}
                hint={documentHints[id]}
                onPress={() => router.push({ pathname: '/about-document', params: { id } })}
                divider={index < aboutDocuments.length - 1}
              />
            ))}
          </View>
        </View>
        <Image
          source={aboutArt[scheme].hills}
          accessible={false}
          style={{
            aspectRatio: 859 / 308,
            marginHorizontal: -layout.screenPadding,
            marginBottom: -spacing.huge,
          }}
        />
      </Screen>
    </>
  );
}

function AboutIntro() {
  const { colors, layout, radius, scheme, spacing } = useAppTheme();
  const headerHeight = useHeaderHeight();
  const { artWidth: paperWidth, top } = usePaperLayout();
  const artWidth = Math.min(paperWidth, 480);
  const artHeight = artWidth * (398 / 859);
  const art = aboutArt[scheme];
  const iconSize = artWidth * 0.2;

  return (
    <View
      style={{
        minHeight: headerHeight + artHeight,
        gap: spacing.xxl,
        paddingBottom: spacing.xxl,
      }}
    >
      {/* 两段窗景共用滚动坐标，上段适配原生栏高度，下段保持原画比例。 */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          right: -layout.screenPadding,
          width: artWidth,
        }}
      >
        <Image
          source={art.header}
          accessible={false}
          contentFit="fill"
          style={{ height: headerHeight }}
        />
        <Image source={art.window} accessible={false} style={{ height: artHeight }} />
      </View>
      <View style={{ height: headerHeight, paddingTop: top, justifyContent: 'center' }}>
        <AppText
          variant="headline"
          accessibilityRole="header"
          maxFontSizeMultiplier={1.3}
          style={styles.pageTitle}
        >
          {PAGE_TITLE}
        </AppText>
      </View>
      <View style={[styles.row, { gap: spacing.xl }]}>
        <Image
          source={require('../assets/images/legado-cat-icon.png')}
          cachePolicy="memory"
          accessible={false}
          style={{
            width: iconSize,
            height: iconSize,
            borderRadius: iconSize * 0.22,
          }}
        />
        {/* 窗棂从画宽的七成处开始，名称和版本号留在左侧纸面上。 */}
        <View style={{ width: artWidth / 3, gap: spacing.xs }}>
          <View style={[styles.row, { gap: spacing.sm }]}>
            <AppText
              variant="title1"
              accessibilityRole="header"
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1.1}
              style={styles.name}
            >
              阅读喵
            </AppText>
            <Image
              source={require('../assets/images/profile-seal.webp')}
              accessible={false}
              style={styles.seal}
            />
          </View>
          <AppText
            variant="callout"
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.1}
            style={styles.englishName}
          >
            LegadoCat
          </AppText>
          <AppText
            variant="footnote"
            selectable
            accessibilityLabel={`当前版本 v${APP_VERSION}`}
            style={{
              alignSelf: 'flex-start',
              marginTop: spacing.xs,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.xxs,
              borderRadius: radius.pill,
              overflow: 'hidden',
              backgroundColor: colors.separator,
            }}
          >
            {`v${APP_VERSION}`}
          </AppText>
        </View>
      </View>
    </View>
  );
}

function CheckUpdateRow() {
  const navigation = useNavigationContainerRef();
  const [checking, setChecking] = useState(false);
  const canceled = useRef(false);

  useFocusEffect(
    useCallback(() => {
      return () => {
        canceled.current = true;
      };
    }, []),
  );

  const checkUpdate = async () => {
    if (checking) return;
    canceled.current = false;
    setChecking(true);
    try {
      await checkAndNotifyAppUpdate('manual', () => canceled.current, navigation);
    } finally {
      setChecking(false);
    }
  };

  return (
    <AboutRow
      icon={RefreshCw}
      title={checking ? '正在检查更新' : '检查更新'}
      busy={checking}
      onPress={checkUpdate}
    />
  );
}

interface AboutRowProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  hint?: string;
  onPress?: () => void;
  accessory?: ReactNode;
  busy?: boolean;
  divider?: boolean;
}

function AboutRow({
  icon: Icon,
  title,
  description,
  hint,
  onPress,
  accessory,
  busy = false,
  divider,
}: AboutRowProps) {
  const { colors, spacing, layout } = useAppTheme();
  const content = (
    <View
      style={[
        styles.rowContent,
        {
          marginHorizontal: layout.cardPadding,
          paddingVertical: spacing.md,
          gap: spacing.xs,
          borderBottomWidth: divider ? layout.hairline : 0,
          borderBottomColor: colors.separator,
        },
      ]}
    >
      <View style={[styles.row, { gap: spacing.md, minHeight: description ? 31 : undefined }]}>
        <Icon size={ICON_SIZE} strokeWidth={1.8} color={colors.label} />
        <AppText style={styles.rowTitle}>{title}</AppText>
        {busy ? (
          <Spinner size="small" />
        ) : (
          (accessory ?? <ChevronRight size={17} color={colors.secondaryLabel} />)
        )}
      </View>
      {description ? (
        <AppText
          variant="footnote"
          color="secondaryLabel"
          style={{ paddingLeft: ICON_SIZE + spacing.md }}
        >
          {description}
        </AppText>
      ) : null}
    </View>
  );

  if (!onPress) return content;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={hint}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  pageTitle: { textAlign: 'center', fontFamily: 'Songti SC', fontSize: 18 },
  name: { flexShrink: 1, fontFamily: 'Songti SC', fontWeight: '700', letterSpacing: 1 },
  seal: { width: 16, height: 16 },
  englishName: { fontFamily: 'Georgia', letterSpacing: 0.3 },
  checkShadow: {
    shadowColor: '#49331F',
    shadowOpacity: 0.08,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
  },
  rowContent: { minHeight: 54, justifyContent: 'center' },
  rowTitle: { flex: 1, fontFamily: 'Songti SC', fontWeight: '500', letterSpacing: 0.5 },
  pressed: { opacity: 0.55 },
});
