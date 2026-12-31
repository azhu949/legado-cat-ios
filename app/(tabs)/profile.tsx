import {
  Button,
  Grid,
  HStack,
  Host,
  Image,
  RNHostView,
  ScrollView,
  Text,
  VStack,
} from '@expo/ui/swift-ui';
import {
  accessibilityHint,
  accessibilityLabel,
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  padding,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { useFocusEffect, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState, type ComponentProps } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { BookshelfGlass } from '@/features/bookshelf/components/BookshelfGlass';
import { ProfileBackdrop } from '@/features/profile/components/ProfileBackdrop';
import { ReadingHistoryCover } from '@/features/profile/components/ReadingHistoryCover';
import {
  getGreeting,
  nextReadingQuote,
  pickDailyQuote,
  type ReadingQuote,
} from '@/features/profile/dailyGreeting';
import { SourceIconButton } from '@/features/source/components/SourceIconButton';
import { useStartupTabReady } from '@/hooks/useStartupSplash';
import { GITHUB_URL } from '@/services/appUpdate';
import { loadReadingHistory, type ReadingHistoryEntry } from '@/services/readingHistory';
import { useAppStore } from '@/stores/appStore';
import { THEME_MODE_LABELS, useThemeStore, type ThemeMode } from '@/stores/themeStore';
import { useAppTheme } from '@/theme';

/** SF Symbols 名称（iOS 原生图标） */
type SymbolName = NonNullable<ComponentProps<typeof Image>['systemName']>;

interface FeatureItem {
  label: string;
  symbol: SymbolName | 'github';
  hint?: string;
  onPress: () => void;
}

/** 最近阅读最多展示的书本数 */
const RECENT_BOOK_LIMIT = 10;
const RECENT_COVER_WIDTH = 76;
const RECENT_COVER_HEIGHT = 106;
const GRID_COLUMNS = 4;
const GRID_ICON_SIZE = 24;

const THEME_ICONS: Record<ThemeMode, SymbolName> = {
  system: 'circle.lefthalf.filled',
  light: 'sun.max.fill',
  dark: 'moon.fill',
};

/** 我的。右上角依次切换跟随系统、浅色和深色。 */
export default function ProfileScreen() {
  const theme = useAppTheme();
  const router = useRouter();

  const themeMode = useThemeStore((state) => state.mode);
  const cycleThemeMode = useThemeStore((state) => state.cycleMode);
  const bootstrapStatus = useAppStore((state) => state.bootstrapStatus);

  const [recentBooks, setRecentBooks] = useState<ReadingHistoryEntry[] | null>(null);
  const [visit, setVisit] = useState<{ focusedAt: number; quote: ReadingQuote } | null>(null);
  useStartupTabReady(visit !== null && recentBooks !== null);

  // 仅在进入页面时换一句，数据库就绪或阅读记录更新时保留当前语录。
  useFocusEffect(
    useCallback(() => {
      const focusedAt = Date.now();
      setVisit((previous) => ({
        focusedAt,
        quote: previous ? nextReadingQuote(previous.quote) : pickDailyQuote(focusedAt),
      }));
    }, []),
  );

  const loadRecentBooks = useCallback(async () => {
    try {
      setRecentBooks(await loadReadingHistory(RECENT_BOOK_LIMIT));
    } catch {
      setRecentBooks([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      // 数据库就绪前不读，避免把读取失败当成没有记录。
      if (bootstrapStatus !== 'ready') {
        return;
      }

      void loadRecentBooks();
    }, [bootstrapStatus, loadRecentBooks]),
  );

  const greeting = getGreeting(visit?.focusedAt ?? null);
  const quote = visit?.quote ?? pickDailyQuote(null);
  const sectionStyle = { backgroundColor: theme.colors.fill, marginTop: theme.spacing.lg };
  const openGithub = useCallback(() => {
    void Linking.openURL(GITHUB_URL).catch(() => {
      Alert.alert('无法打开 GitHub', '请检查网络或稍后重试。');
    });
  }, []);
  // 加载中先占住与书封列表相同的高度，避免下方卡片跳动
  const recentListHeight =
    theme.spacing.md +
    RECENT_COVER_HEIGHT +
    theme.spacing.sm +
    theme.typography.footnote.lineHeight +
    theme.layout.cardPadding;

  const quickItems: readonly FeatureItem[] = [
    { label: '书签', symbol: 'bookmark.fill', onPress: () => router.push('/bookmarks') },
    { label: '划线', symbol: 'highlighter', onPress: () => router.push('/highlights') },
    {
      label: '阅读历史',
      symbol: 'clock.arrow.circlepath',
      onPress: () => router.push('/reading-history'),
    },
    { label: '本地书籍', symbol: 'folder.fill', onPress: () => router.push('/local-books') },
  ];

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
      label: '书架设置',
      symbol: 'books.vertical.fill',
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

  return (
    <Screen scroll automaticInsets topInset={false}>
      <View style={{ paddingVertical: theme.spacing.xxxl, gap: theme.spacing.sm }}>
        <ProfileBackdrop />
        <View style={styles.header}>
          <AppText variant="largeTitle" accessibilityRole="header" style={styles.title}>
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
        <AppText variant="subheadline" style={styles.greeting}>
          {`${greeting}，今天想读点什么？`}
        </AppText>
      </View>

      <Card style={{ backgroundColor: theme.colors.fill }}>
        <SymbolView name="quote.opening" size={18} tintColor={theme.colors.accent} />
        <AppText variant="callout" style={{ marginTop: theme.spacing.sm }}>
          {quote.text}
        </AppText>
        <AppText
          variant="footnote"
          color="secondaryLabel"
          style={[styles.quoteSource, { marginTop: theme.spacing.sm }]}
        >
          {`—— ${quote.source}`}
        </AppText>
      </Card>

      <Card padded={false} style={[sectionStyle, { paddingVertical: theme.spacing.sm }]}>
        <FeatureGrid items={quickItems} />
      </Card>

      <Card padded={false} style={sectionStyle}>
        <CardTitle title="最近阅读" />

        {recentBooks === null ? (
          <View style={{ height: recentListHeight }} />
        ) : recentBooks.length === 0 ? (
          <AppText
            variant="subheadline"
            color="secondaryLabel"
            style={{
              paddingHorizontal: theme.layout.cardPadding,
              paddingTop: theme.spacing.sm,
              paddingBottom: theme.layout.cardPadding,
            }}
          >
            开始阅读后，读过的书会出现在这里
          </AppText>
        ) : (
          <Host
            ignoreSafeArea="container"
            colorScheme={theme.scheme}
            style={{ height: recentListHeight }}
          >
            <ScrollView axes="horizontal" showsIndicators={false}>
              <HStack
                spacing={theme.spacing.md}
                modifiers={[
                  padding({
                    horizontal: theme.layout.cardPadding,
                    top: theme.spacing.md,
                    bottom: theme.layout.cardPadding,
                  }),
                ]}
              >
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
                    <VStack
                      spacing={theme.spacing.sm}
                      modifiers={[
                        frame({ width: RECENT_COVER_WIDTH }),
                        contentShape(shapes.rectangle()),
                      ]}
                    >
                      <ReadingHistoryCover
                        entry={entry}
                        width={RECENT_COVER_WIDTH}
                        height={RECENT_COVER_HEIGHT}
                        borderRadius={theme.radius.xs}
                      />
                      <Text
                        modifiers={[
                          font({ size: theme.typography.footnote.fontSize }),
                          foregroundStyle(theme.colors.label),
                          lineLimit(1),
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
      </Card>

      <Card padded={false} style={[sectionStyle, { paddingBottom: theme.spacing.sm }]}>
        <CardTitle title="更多功能" />
        <FeatureGrid items={toolItems} />
      </Card>

      <Card padded={false} style={[sectionStyle, { paddingBottom: theme.spacing.sm }]}>
        <CardTitle title="系统设置" />
        <FeatureGrid items={systemItems} />
      </Card>
    </Screen>
  );
}

interface CardTitleProps {
  title: string;
}

/** 卡片内的粗体标题 */
function CardTitle({ title }: CardTitleProps) {
  const theme = useAppTheme();

  return (
    <AppText
      variant="headline"
      style={{ paddingHorizontal: theme.layout.cardPadding, paddingTop: theme.layout.cardPadding }}
    >
      {title}
    </AppText>
  );
}

interface FeatureGridProps {
  items: readonly FeatureItem[];
}

/** 四列图标宫格：单色图标加名称 */
function FeatureGrid({ items }: FeatureGridProps) {
  const theme = useAppTheme();

  return (
    <Host matchContents={{ vertical: true }} ignoreSafeArea="container" colorScheme={theme.scheme}>
      <Grid horizontalSpacing={0} verticalSpacing={0}>
        {Array.from({ length: Math.ceil(items.length / GRID_COLUMNS) }, (_, row) => {
          const start = row * GRID_COLUMNS;
          return (
            <Grid.Row key={row}>
              {items.slice(start, start + GRID_COLUMNS).map((item) => (
                <Button
                  key={item.label}
                  onPress={item.onPress}
                  modifiers={[
                    buttonStyle('plain'),
                    accessibilityLabel(item.label),
                    ...(item.hint ? [accessibilityHint(item.hint)] : []),
                  ]}
                >
                  <VStack
                    spacing={theme.spacing.sm}
                    modifiers={[
                      frame({ minWidth: 0, maxWidth: theme.layout.maxContentWidth }),
                      padding({ vertical: theme.spacing.md }),
                      contentShape(shapes.rectangle()),
                    ]}
                  >
                    {item.symbol === 'github' ? (
                      <RNHostView matchContents>
                        <View collapsable={false} pointerEvents="none" accessibilityElementsHidden>
                          <GithubMark color={theme.colors.label} size={GRID_ICON_SIZE} />
                        </View>
                      </RNHostView>
                    ) : (
                      <Image
                        systemName={item.symbol}
                        color={theme.colors.label}
                        modifiers={[
                          font({ size: GRID_ICON_SIZE, weight: 'medium' }),
                          frame({ height: GRID_ICON_SIZE }),
                        ]}
                      />
                    )}
                    <Text
                      modifiers={[
                        font({ textStyle: 'footnote' }),
                        foregroundStyle(theme.colors.label),
                        lineLimit(1),
                        minimumScaleFactor(0.8),
                      ]}
                    >
                      {item.label}
                    </Text>
                  </VStack>
                </Button>
              ))}
            </Grid.Row>
          );
        })}
      </Grid>
    </Host>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    flexShrink: 1,
  },
  greeting: {
    maxWidth: '66%',
    opacity: 0.75,
  },
  quoteSource: {
    textAlign: 'right',
  },
});
