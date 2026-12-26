import { Button, Grid, HStack, Host, Image, ScrollView, Text, VStack } from '@expo/ui/swift-ui';
import {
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
import { StyleSheet, View } from 'react-native';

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
import { loadReadingHistory, type ReadingHistoryEntry } from '@/services/readingHistory';
import { useAppStore } from '@/stores/appStore';
import { useThemeStore } from '@/stores/themeStore';
import { useAppTheme } from '@/theme';

/** SF Symbols 名称（iOS 原生图标） */
type SymbolName = NonNullable<ComponentProps<typeof Image>['systemName']>;

interface FeatureItem {
  label: string;
  symbol: SymbolName;
  onPress: () => void;
}

/** 最近阅读最多展示的书本数 */
const RECENT_BOOK_LIMIT = 10;
const RECENT_COVER_WIDTH = 76;
const RECENT_COVER_HEIGHT = 106;
const GRID_COLUMNS = 4;
const GRID_ICON_SIZE = 24;

/**
 * 我的。
 *
 * 只放内容与功能入口：每日问候、常用宫格、最近阅读、更多功能；
 * 带取值的设置项都在右上角齿轮进入的「设置」页。
 */
export default function ProfileScreen() {
  const theme = useAppTheme();
  const router = useRouter();

  const setThemeMode = useThemeStore((state) => state.setMode);
  const bootstrapStatus = useAppStore((state) => state.bootstrapStatus);

  const [recentBooks, setRecentBooks] = useState<ReadingHistoryEntry[] | null>(null);
  const [visit, setVisit] = useState<{ focusedAt: number; quote: ReadingQuote } | null>(null);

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

  const isDark = theme.scheme === 'dark';
  const greeting = getGreeting(visit?.focusedAt ?? null);
  const quote = visit?.quote ?? pickDailyQuote(null);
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
    {
      label: '离线管理',
      symbol: 'arrow.down.circle.fill',
      onPress: () => router.push('/offline-books'),
    },
    { label: '存储管理', symbol: 'internaldrive.fill', onPress: () => router.push('/storage') },
    { label: '备份恢复', symbol: 'archivebox.fill', onPress: () => router.push('/backup') },
  ];

  return (
    <Screen scroll automaticInsets topInset={false}>
      <View style={{ paddingVertical: theme.spacing.xxxl, gap: theme.spacing.sm }}>
        <ProfileBackdrop />
        <View style={styles.header}>
          <AppText variant="largeTitle" accessibilityRole="header" style={styles.title}>
            我的
          </AppText>

          <BookshelfGlass style={[styles.capsule, { borderRadius: theme.radius.pill }]}>
            <SourceIconButton
              symbol={isDark ? 'moon.fill' : 'sun.max.fill'}
              size={theme.typography.title3.fontSize}
              label={isDark ? '切换到浅色外观' : '切换到深色外观'}
              onPress={() => setThemeMode(isDark ? 'light' : 'dark')}
            />
            <SourceIconButton
              symbol="gearshape.fill"
              size={theme.typography.title3.fontSize}
              label="设置"
              onPress={() => router.push('/settings')}
            />
          </BookshelfGlass>
        </View>
        <AppText variant="subheadline" style={styles.greeting}>
          {`${greeting}，今天想读点什么？`}
        </AppText>
      </View>

      <Card>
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

      <Card
        padded={false}
        style={{ marginTop: theme.spacing.lg, paddingVertical: theme.spacing.sm }}
      >
        <FeatureGrid items={quickItems} />
      </Card>

      <Card padded={false} style={{ marginTop: theme.spacing.lg }}>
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

      <Card padded={false} style={{ marginTop: theme.spacing.lg, paddingBottom: theme.spacing.sm }}>
        <CardTitle title="更多功能" />
        <FeatureGrid items={toolItems} />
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

/** 四列图标宫格：单色 SF Symbols 图标加名称 */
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
                  modifiers={[buttonStyle('plain'), accessibilityLabel(item.label)]}
                >
                  <VStack
                    spacing={theme.spacing.sm}
                    modifiers={[
                      frame({ minWidth: 0, maxWidth: theme.layout.maxContentWidth }),
                      padding({ vertical: theme.spacing.md }),
                      contentShape(shapes.rectangle()),
                    ]}
                  >
                    <Image
                      systemName={item.symbol}
                      color={theme.colors.label}
                      modifiers={[
                        font({ size: GRID_ICON_SIZE, weight: 'medium' }),
                        frame({ height: GRID_ICON_SIZE }),
                      ]}
                    />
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

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    flexShrink: 1,
  },
  capsule: {
    flexDirection: 'row',
  },
  greeting: {
    maxWidth: '66%',
    opacity: 0.75,
  },
  quoteSource: {
    textAlign: 'right',
  },
});
