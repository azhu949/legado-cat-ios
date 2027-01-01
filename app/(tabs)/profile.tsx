import { Button, HStack, Host, ScrollView, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { useFonts } from 'expo-font';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState, type ComponentProps } from 'react';
import { Alert, Linking, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '@/components/ui/AppText';
import { Screen } from '@/components/ui/Screen';
import { BookshelfGlass } from '@/features/bookshelf/components/BookshelfGlass';
import { ProfileBackdrop } from '@/features/profile/components/ProfileBackdrop';
import { ReadingHistoryCover } from '@/features/profile/components/ReadingHistoryCover';
import {
  nextReadingQuote,
  pickDailyQuote,
  type ReadingQuote,
} from '@/features/profile/dailyGreeting';
import { SourceIconButton } from '@/features/source/components/SourceIconButton';
import { useStartupTabReady } from '@/hooks/useStartupSplash';
import { GITHUB_URL } from '@/services/appUpdate';
import { loadReadingHistory, type ReadingHistoryEntry } from '@/services/readingHistory';
import { useAppStore } from '@/stores/appStore';
import { useBookshelfStore } from '@/stores/bookshelfStore';
import { THEME_MODE_LABELS, useThemeStore, type ThemeMode } from '@/stores/themeStore';
import { useAppTheme } from '@/theme';

type SymbolName = Extract<ComponentProps<typeof SymbolView>['name'], string>;

interface FeatureItem {
  label: string;
  symbol: SymbolName | 'github';
  hint?: string;
  onPress: () => void;
}

const RECENT_BOOK_LIMIT = 10;
const FEATURE_ICON_SIZE = 22;
// 取自阅读字体目录的文楷轻便版。新增诗句时同步更新正文用字子集。
const POEM_FONTS = { ProfileVerse: require('../../assets/fonts/ProfileVerse-Regular.ttf') };
const POEM_LETTER_SPACING = 1;
const THEME_ICONS: Record<ThemeMode, SymbolName> = {
  system: 'circle.lefthalf.filled',
  light: 'sun.max.fill',
  dark: 'moon.fill',
};

export default function ProfileScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const contentWidth =
    Math.min(width, theme.layout.maxContentWidth) - 2 * theme.layout.screenPadding;
  const themeMode = useThemeStore((state) => state.mode);
  const cycleThemeMode = useThemeStore((state) => state.cycleMode);
  const followThemeColor = useThemeStore((state) => state.followThemeColor);
  const background = useBookshelfStore((state) => state.profileBackgrounds[theme.scheme]);
  const headerInk =
    background.choice !== 'plain' && !followThemeColor ? theme.profileInks.onImage : theme.colors;
  const bootstrapStatus = useAppStore((state) => state.bootstrapStatus);

  const [recentBooks, setRecentBooks] = useState<ReadingHistoryEntry[] | null | 'error'>(null);
  const [quote, setQuote] = useState<ReadingQuote | null>(null);
  const [fontLoaded, fontError] = useFonts(POEM_FONTS);
  useStartupTabReady(quote !== null && recentBooks !== null && (fontLoaded || !!fontError));

  // 只有重新进入页面才换诗句，主题切换和历史记录加载不影响当前内容。
  useFocusEffect(
    useCallback(() => {
      const now = Date.now();
      setQuote((previous) => (previous ? nextReadingQuote(previous) : pickDailyQuote(now)));
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      if (bootstrapStatus !== 'ready') return;
      let active = true;
      void loadReadingHistory(RECENT_BOOK_LIMIT).then(
        (books) => {
          if (active) setRecentBooks(books);
        },
        () => {
          if (active) setRecentBooks('error');
        },
      );
      return () => {
        active = false;
      };
    }, [bootstrapStatus]),
  );

  const openGithub = useCallback(() => {
    void Linking.openURL(GITHUB_URL).catch(() => {
      Alert.alert('无法打开 GitHub', '请检查网络或稍后重试。');
    });
  }, []);

  const quickItems = [
    {
      label: '书签',
      symbol: 'bookmark.fill',
      color: theme.profileInks.bookmark,
      onPress: () => router.push('/bookmarks'),
    },
    {
      label: '划线',
      symbol: 'highlighter',
      color: theme.profileInks.highlight,
      onPress: () => router.push('/highlights'),
    },
    {
      label: '本地书籍',
      symbol: 'folder.fill',
      color: theme.profileInks.folder,
      onPress: () => router.push('/local-books'),
    },
  ] as const;

  const toolItems: readonly FeatureItem[] = [
    {
      label: '替换净化',
      symbol: 'line.3.horizontal.decrease',
      onPress: () => router.push('/replace-rules'),
    },
    {
      label: 'TXT 目录',
      symbol: 'list.bullet.indent',
      onPress: () => router.push('/txt-toc-rules'),
    },
    { label: '高亮标签', symbol: 'tag.fill', onPress: () => router.push('/highlight-tag-rules') },
    {
      label: '词典规则',
      symbol: 'character.book.closed.fill',
      onPress: () => router.push('/dict-rules'),
    },
    {
      label: '朗读引擎',
      symbol: 'speaker.wave.2.fill',
      onPress: () => router.push('/tts-engines'),
    },
    { label: 'RSS 订阅', symbol: 'dot.radiowaves.up.forward', onPress: () => router.push('/rss') },
  ];

  const systemItems: readonly FeatureItem[] = [
    {
      label: '阅读设置',
      symbol: 'book.fill',
      hint: '调整翻页模式、正文字号和阅读主题',
      onPress: () => router.push('/reader-settings'),
    },
    {
      label: '主页设置',
      symbol: 'house.fill',
      hint: '设置主页外观、启动页面、书架排序与更新',
      onPress: () => router.push('/bookshelf-settings'),
    },
    { label: '网络设置', symbol: 'network', onPress: () => router.push('/network') },
    {
      label: '离线管理',
      symbol: 'arrow.down.circle.fill',
      hint: '设置自动预读，下载和管理离线章节',
      onPress: () => router.push('/offline-books'),
    },
    { label: '存储管理', symbol: 'internaldrive.fill', onPress: () => router.push('/storage') },
    { label: '备份恢复', symbol: 'archivebox.fill', onPress: () => router.push('/backup') },
    {
      label: '运行日志',
      symbol: 'doc.text.fill',
      hint: '查看运行日志并导出诊断报告',
      onPress: () => router.push('/diagnostics'),
    },
    { label: '关于我们', symbol: 'info.circle.fill', onPress: () => router.push('/about') },
    {
      label: 'GitHub',
      symbol: 'github',
      hint: '打开阅读喵的 GitHub 项目页面',
      onPress: openGithub,
    },
  ];

  const poem = quote ?? pickDailyQuote(null);
  // 七言两句加标点共 16 字。大字模式和较长的诗句允许换行，不截掉下句。
  const poemSize = Math.max(16, Math.min(19, Math.floor(contentWidth / 16) - POEM_LETTER_SPACING));
  const fitsLine = poem.text.length * (poemSize + POEM_LETTER_SPACING) * fontScale <= contentWidth;
  const verse = fitsLine ? poem.text : poem.text.replace(/^([^，？]+[，？])([^，？]+)$/, '$1\n$2');
  const coverWidth = Math.floor((contentWidth - 3 * theme.spacing.md) / 4);
  const coverHeight = Math.round(coverWidth * 1.4);
  const bookTitleStyle = theme.typography.footnote;
  const recentListHeight = coverHeight + theme.spacing.sm + bookTitleStyle.lineHeight;
  // 图标和最长的四字标签并排放不下时，三个入口一起切换为上图下文。
  const stackQuickItems = contentWidth / 3 < 30 + 4 * theme.typography.callout.fontSize * fontScale;

  return (
    <Screen scroll automaticInsets topInset={false}>
      <ProfileBackdrop background={background}>
        <View style={styles.row}>
          <AppText
            variant="largeTitle"
            accessibilityRole="header"
            maxFontSizeMultiplier={1.4}
            style={[styles.title, { color: headerInk.label }]}
          >
            我的
          </AppText>
          <BookshelfGlass style={{ borderRadius: theme.radius.pill }}>
            <SourceIconButton
              symbol={THEME_ICONS[themeMode]}
              size={theme.typography.title3.fontSize}
              label={`切换应用外观，当前${THEME_MODE_LABELS[themeMode]}`}
              onPress={cycleThemeMode}
            />
          </BookshelfGlass>
        </View>
      </ProfileBackdrop>

      <View style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.xl }}>
        <AppText
          accessibilityLabel={poem.text}
          style={{
            fontFamily: fontLoaded ? 'ProfileVerse' : 'Songti SC',
            letterSpacing: POEM_LETTER_SPACING,
            color: headerInk.label,
            fontSize: poemSize,
            lineHeight: Math.ceil(poemSize * 1.5),
          }}
        >
          {verse}
        </AppText>
        <View style={[styles.byline, { gap: theme.spacing.sm }]}>
          <AppText
            variant="subheadline"
            style={[styles.source, { color: headerInk.secondaryLabel }]}
          >
            {poem.source}
          </AppText>
          <Image
            source={require('../../assets/images/profile-seal.webp')}
            cachePolicy="memory"
            accessible={false}
            style={styles.seal}
          />
        </View>
      </View>

      <View style={[styles.row, { marginBottom: theme.spacing.sm }]}>
        <AppText variant="title3" accessibilityRole="header" style={styles.heading}>
          最近阅读
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="阅读历史"
          onPress={() => router.push('/reading-history')}
          style={({ pressed }) => [styles.history, pressed && styles.pressed]}
        >
          <AppText variant="footnote" color="secondaryLabel">
            阅读历史
          </AppText>
          <SymbolView name="chevron.right" size={12} tintColor={theme.colors.secondaryLabel} />
        </Pressable>
      </View>
      {recentBooks === null ? (
        <View style={{ height: recentListHeight }} />
      ) : recentBooks === 'error' || recentBooks.length === 0 ? (
        <View style={[styles.empty, { minHeight: recentListHeight }]}>
          <AppText variant="subheadline" color="secondaryLabel">
            {recentBooks === 'error' ? '暂时无法读取阅读历史' : '开始阅读后，读过的书会出现在这里'}
          </AppText>
        </View>
      ) : (
        <Host
          ignoreSafeArea="container"
          colorScheme={theme.scheme}
          style={{ height: recentListHeight }}
        >
          <ScrollView axes="horizontal" showsIndicators={false}>
            <HStack spacing={theme.spacing.md}>
              {recentBooks.map((entry) => (
                <Button
                  key={entry.id}
                  onPress={() =>
                    router.push({ pathname: '/reader/[id]', params: { id: entry.bookId } })
                  }
                  modifiers={[
                    buttonStyle('plain'),
                    accessibilityLabel(`继续阅读 ${entry.bookTitle}`),
                  ]}
                >
                  <VStack spacing={theme.spacing.sm} modifiers={[contentShape(shapes.rectangle())]}>
                    <ReadingHistoryCover
                      entry={entry}
                      width={coverWidth}
                      height={coverHeight}
                      borderRadius={theme.radius.xs}
                    />
                    <Text
                      modifiers={[
                        font({ size: bookTitleStyle.fontSize }),
                        foregroundStyle(theme.colors.label),
                        lineLimit(1),
                        frame({ width: coverWidth, height: bookTitleStyle.lineHeight }),
                      ]}
                    >
                      {entry.bookTitle}
                    </Text>
                  </VStack>
                </Button>
              ))}
            </HStack>
          </ScrollView>
        </Host>
      )}

      <View
        style={{
          flexDirection: 'row',
          marginTop: theme.spacing.xxl,
          paddingVertical: theme.spacing.sm,
          borderTopWidth: theme.layout.hairline,
          borderTopColor: theme.colors.separator,
        }}
      >
        {quickItems.map((item) => (
          <Pressable
            key={item.label}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            onPress={item.onPress}
            style={({ pressed }) => [
              styles.quickItem,
              stackQuickItems && styles.quickStack,
              pressed && styles.pressed,
            ]}
          >
            <SymbolView name={item.symbol} size={22} tintColor={item.color} />
            <AppText variant="callout" style={styles.quickLabel}>
              {item.label}
            </AppText>
          </Pressable>
        ))}
      </View>
      <FeatureSection title="更多功能" icon="square.grid.2x2" items={toolItems} />
      <FeatureSection title="系统设置" icon="gearshape" items={systemItems} />
    </Screen>
  );
}

interface FeatureSectionProps {
  title: string;
  icon: SymbolName;
  items: readonly FeatureItem[];
}

function FeatureSection({ title, icon, items }: FeatureSectionProps) {
  const { colors, layout, spacing } = useAppTheme();
  const [expanded, setExpanded] = useState(true);

  return (
    <View style={{ borderTopWidth: layout.hairline, borderTopColor: colors.separator }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((open) => !open)}
        style={({ pressed }) => [styles.section, { gap: spacing.md }, pressed && styles.pressed]}
      >
        <SymbolView name={icon} size={22} tintColor={colors.label} />
        <AppText variant="headline" style={styles.heading}>
          {title}
        </AppText>
        <SymbolView
          name={expanded ? 'chevron.down' : 'chevron.right'}
          size={15}
          weight="semibold"
          tintColor={colors.secondaryLabel}
        />
      </Pressable>
      {expanded ? (
        <View style={[styles.grid, { paddingBottom: spacing.md }]}>
          {items.map((item) => (
            <Pressable
              key={item.label}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              accessibilityHint={item.hint}
              onPress={item.onPress}
              style={({ pressed }) => [styles.feature, pressed && styles.pressed]}
            >
              {item.symbol === 'github' ? (
                <GithubMark color={colors.label} size={FEATURE_ICON_SIZE} />
              ) : (
                <SymbolView name={item.symbol} size={FEATURE_ICON_SIZE} tintColor={colors.label} />
              )}
              <AppText variant="footnote" style={styles.featureLabel}>
                {item.label}
              </AppText>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

interface GithubMarkProps {
  color: string;
  size: number;
}

function GithubMark({ color, size }: GithubMarkProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" pointerEvents="none" accessible={false}>
      <Path
        fill={color}
        d="M12 0C5.374 0 0 5.373 0 12c0 5.302 3.438 9.8 8.207 11.385.599.111.793-.261.793-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.084-.729.084-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.809 1.304 3.495.997.108-.775.418-1.305.762-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.469-2.381 1.236-3.221-.124-.303-.536-1.523.117-3.176 0 0 1.008-.322 3.301 1.23A11.52 11.52 0 0 1 12 5.8c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.655 1.653.243 2.873.12 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.805 5.625-5.475 5.921.43.372.823 1.103.823 2.222 0 1.606-.015 2.896-.015 3.286 0 .319.192.694.801.576C20.565 21.796 24 17.3 24 12 24 5.373 18.627 0 12 0z"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { flexShrink: 1, fontFamily: 'Songti SC', letterSpacing: 1 },
  byline: { flexDirection: 'row', alignItems: 'center' },
  source: { flexShrink: 1, fontFamily: 'Songti SC', letterSpacing: 0.5 },
  seal: { width: 17, height: 17 },
  heading: { flex: 1, fontFamily: 'Songti SC', fontWeight: '700', letterSpacing: 0.6 },
  history: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 },
  empty: { alignItems: 'center', justifyContent: 'center' },
  quickItem: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  quickStack: { flexDirection: 'column', paddingVertical: 8 },
  quickLabel: { flexShrink: 1, fontWeight: '500', textAlign: 'center' },
  section: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  feature: { width: '33.33%', alignItems: 'center', paddingVertical: 12, gap: 8 },
  featureLabel: { textAlign: 'center' },
  pressed: { opacity: 0.55 },
});
