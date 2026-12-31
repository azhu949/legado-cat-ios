import {
  Button,
  ContentUnavailableView,
  Host,
  HStack,
  List,
  ProgressView,
  Section,
  Text,
  VStack,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  listRowBackground,
  listRowSeparatorTint,
  listStyle,
  multilineTextAlignment,
  onAppear,
  onScrollPhaseChange,
  refreshable,
  scrollContentBackground,
  scrollDismissesKeyboard,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';

import { RssArticleRow } from '@/components/ui/RssArticleRow';
import { RssWebView } from '@/components/ui/RssWebView';
import { Screen } from '@/components/ui/Screen';
import { BookstoreSearchField } from '@/features/bookstore/components/BookstoreSearchField';
import { PillTabs } from '@/features/bookstore/components/PillTabs';
import { useRssScreen } from '@/features/rss/useRssScreen';
import { SourceEmptyState } from '@/features/source/components/SourceEmptyState';
import type { RssArticle } from '@/services/rss';
import type { RssSource } from '@/services/rssSources';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';
import { IOS_MAJOR_VERSION } from '@/utils/iosVersion';

function rowKey(items: RssArticle[]) {
  return items[0].link;
}

export default function RssScreen() {
  return (
    <MainPageTheme accentOnFill>
      <RssContent />
    </MainPageTheme>
  );
}

function RssContent() {
  const theme = useAppTheme();
  const { colors } = theme;
  const screen = useRssScreen();
  const {
    openLogin,
    openFavorites,
    openSources,
    sourceEmpty,
    enabledSources,
    activeSource,
    selectSource,
    searchQuery,
    updateSearchQuery,
    submitSearch,
    sorts,
    selectedSort,
    selectSort,
    startPage,
    reload,
    openArticle,
  } = screen;
  const video = startPage?.kind === 'video' ? startPage : null;
  const status = !activeSource
    ? sourceEmpty
    : video
      ? {
          title: activeSource.sourceName || activeSource.sourceUrl,
          description: undefined,
          actionLabel: '播放视频',
          onAction: () =>
            openArticle({ link: video.url, title: activeSource.sourceName, pubDate: null }),
        }
      : null;
  const symbol = video ? 'play.circle' : 'dot.radiowaves.up.forward';

  return (
    <>
      <Stack.Screen options={mainPageStackOptions(theme)} />
      <Stack.Toolbar placement="right">
        {openLogin ? (
          <Stack.Toolbar.Button
            icon="person.crop.circle"
            tintColor={colors.accent}
            onPress={openLogin}
          >
            登录当前订阅源
          </Stack.Toolbar.Button>
        ) : null}
        <Stack.Toolbar.Button icon="star" tintColor={colors.accent} onPress={openFavorites}>
          收藏文章
        </Stack.Toolbar.Button>
        <Stack.Toolbar.Button
          icon="slider.horizontal.3"
          tintColor={colors.accent}
          onPress={openSources}
        >
          管理订阅源
        </Stack.Toolbar.Button>
      </Stack.Toolbar>

      <Screen topInset={false} contentStyle={{ paddingHorizontal: 0 }}>
        {activeSource ? (
          <View
            style={{
              paddingHorizontal: theme.layout.screenPadding,
              paddingVertical: theme.spacing.sm,
              gap: theme.spacing.md,
            }}
          >
            <PillTabs
              bleed
              tabs={enabledSources.map((source) => ({
                key: source.id,
                label: source.sourceName || source.sourceUrl,
                selected: activeSource.id === source.id,
              }))}
              onSelect={selectSource}
            />
            {activeSource.searchUrl.trim() ? (
              <BookstoreSearchField
                value={searchQuery}
                placeholder="搜索订阅内容"
                onChangeText={updateSearchQuery}
                onSubmit={submitSearch}
              />
            ) : null}
            {sorts.length ? (
              <PillTabs
                key={activeSource.id}
                bleed
                tabs={sorts.map((sort, index) => ({
                  key: String(index),
                  label: sort.name.trim() || '默认',
                  selected: selectedSort === sort,
                }))}
                onSelect={(key) => selectSort(sorts[Number(key)])}
              />
            ) : null}
          </View>
        ) : null}

        {!activeSource || status ? (
          status && IOS_MAJOR_VERSION < 17 ? (
            <View style={{ flex: 1, justifyContent: 'center' }}>
              <SourceEmptyState symbol={symbol} {...status} />
            </View>
          ) : (
            <Host
              style={{ flex: 1 }}
              alignment="center"
              colorScheme={theme.scheme}
              seedColor={colors.accent}
            >
              {status ? (
                <ContentUnavailableView
                  systemImage={symbol}
                  title={status.title}
                  description={status.description}
                  actions={<Button label={status.actionLabel} onPress={status.onAction} />}
                  modifiers={[foregroundStyle(colors.label), tint(colors.accent)]}
                />
              ) : (
                <ProgressView modifiers={[tint(colors.accent)]}>
                  <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>正在读取订阅源</Text>
                </ProgressView>
              )}
            </Host>
          )
        ) : startPage && startPage.kind !== 'video' ? (
          <RssWebView key={activeSource.id + reload} source={activeSource} page={startPage} />
        ) : (
          <ArticleList key={activeSource.id} source={activeSource} screen={screen} />
        )}
      </Screen>
    </>
  );
}

function ArticleList({
  source,
  screen,
}: {
  source: RssSource;
  screen: ReturnType<typeof useRssScreen>;
}) {
  const { colors, spacing, scheme, layout } = useAppTheme();
  const {
    rows,
    readLinks,
    openArticle,
    refreshing,
    loadingMore,
    hasMore,
    visibleError,
    articleLoading,
    refresh,
    beginScroll,
    preloadMore,
    loadMore,
    convertBusy,
    convertLabel,
    handleConvert,
  } = screen;
  const renderRow = useCallback(
    ({ item }: { item: RssArticle[] }) => (
      <RssArticleRow items={item} source={source} readLinks={readLinks} onOpen={openArticle} />
    ),
    [source, readLinks, openArticle],
  );
  const hasArticles = rows.length > 0;
  const centered = frame({ maxWidth: Infinity, minHeight: layout.minTouchTarget });
  const row = [listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)];

  return (
    // iOS 18 以前没有滚动阶段回调，滑动后由分页按钮出现时触发预加载。
    <View
      style={{ flex: 1 }}
      onTouchMove={source.preload && IOS_MAJOR_VERSION < 18 ? beginScroll : undefined}
    >
      <Host style={{ flex: 1 }} colorScheme={scheme} seedColor={colors.accent}>
        <List
          modifiers={[
            listStyle('insetGrouped'),
            scrollContentBackground('hidden'),
            tint(colors.accent),
            scrollDismissesKeyboard('immediately'),
            refreshable(refresh),
            onScrollPhaseChange((phase, geometry) => {
              if (!source.preload) return;
              if (phase === 'interacting') beginScroll();
              const { contentOffsetY, contentHeight, containerHeight } = geometry;
              if (
                (phase === 'decelerating' || phase === 'idle') &&
                contentOffsetY > 0 &&
                contentHeight - contentOffsetY - containerHeight <= containerHeight * 0.8
              ) {
                preloadMore();
              }
            }),
          ]}
        >
          <Section
            header={
              <HStack spacing={spacing.md}>
                <Text
                  modifiers={[
                    foregroundStyle(colors.secondaryLabel),
                    lineLimit(1),
                    frame({ maxWidth: Infinity, alignment: 'leading' }),
                  ]}
                >
                  {source.sourceName || source.sourceUrl}
                </Text>
                {convertBusy ? (
                  <ProgressView modifiers={[accessibilityLabel(convertLabel)]} />
                ) : hasArticles ? (
                  <Button
                    label={convertLabel}
                    systemImage="book"
                    onPress={handleConvert}
                    modifiers={[buttonStyle('borderless')]}
                  />
                ) : null}
              </HStack>
            }
          >
            {visibleError ? (
              <VStack
                spacing={spacing.sm}
                modifiers={[...row, centered, multilineTextAlignment('center')]}
              >
                <Text modifiers={[font({ textStyle: 'footnote' }), foregroundStyle(colors.danger)]}>
                  {visibleError}
                </Text>
                <Button
                  label="重试"
                  systemImage="arrow.clockwise"
                  onPress={refresh}
                  modifiers={[buttonStyle('borderless')]}
                />
              </VStack>
            ) : null}
            {hasArticles ? (
              <List.ForEach
                data={rows}
                keyExtractor={rowKey}
                overscanCount={source.articleStyle === 3 ? 1 : 5}
              >
                {renderRow}
              </List.ForEach>
            ) : articleLoading ? (
              <ProgressView modifiers={[...row, centered]}>
                <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>正在加载文章</Text>
              </ProgressView>
            ) : !visibleError ? (
              <VStack
                spacing={spacing.xs}
                modifiers={[...row, centered, multilineTextAlignment('center')]}
              >
                <Text modifiers={[foregroundStyle(colors.label)]}>这个订阅源暂时没有文章</Text>
                <Text
                  modifiers={[
                    font({ textStyle: 'footnote' }),
                    foregroundStyle(colors.secondaryLabel),
                  ]}
                >
                  稍后再来看看，或换一个订阅源
                </Text>
              </VStack>
            ) : null}
            {loadingMore ? (
              <ProgressView
                modifiers={[...row, centered, accessibilityLabel('正在加载更多文章')]}
              />
            ) : hasArticles && !refreshing ? (
              hasMore ? (
                <Button
                  onPress={loadMore}
                  modifiers={[
                    ...row,
                    buttonStyle('borderless'),
                    accessibilityLabel('加载更多文章'),
                    onAppear(preloadMore),
                  ]}
                >
                  <Text modifiers={[centered]}>加载更多</Text>
                </Button>
              ) : (
                <Text
                  modifiers={[
                    ...row,
                    centered,
                    font({ textStyle: 'footnote' }),
                    foregroundStyle(colors.secondaryLabel),
                  ]}
                >
                  没有更多文章了
                </Text>
              )
            ) : null}
          </Section>
        </List>
      </Host>
    </View>
  );
}
