import { ChevronLeft, LogIn, Play, RefreshCw, Rss, Settings2, Star } from 'lucide-react-native';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RssArticleRow } from '@/components/ui/RssArticleRow';
import { RssWebView } from '@/components/ui/RssWebView';
import { AppText } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { SearchInput } from '@/components/ui/SearchInput';
import { useRssScreen } from '@/features/rss/useRssScreen';
import { useAppTheme } from '@/theme';

export default function RssScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const {
    goBack,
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
  } = useRssScreen();

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 6,
            backgroundColor: theme.colors.surface,
            borderBottomColor: theme.colors.separator,
          },
        ]}
      >
        <IconButton icon={ChevronLeft} label="返回" onPress={goBack} />

        <AppText variant="headline" style={styles.headerTitle}>
          RSS 订阅
        </AppText>

        <View style={styles.headerActions}>
          {openLogin ? (
            <IconButton icon={LogIn} label="登录当前订阅源" onPress={openLogin} />
          ) : null}
          <IconButton icon={Star} label="收藏文章" onPress={openFavorites} />
          <IconButton icon={Settings2} label="管理订阅源" onPress={openSources} />
        </View>
      </View>

      {!activeSource ? (
        sourceEmpty ? (
          <EmptyState
            icon={Rss}
            title={sourceEmpty.title}
            description={sourceEmpty.description}
            actionLabel={sourceEmpty.actionLabel}
            onActionPress={sourceEmpty.onAction}
          />
        ) : (
          <View style={styles.emptyLoading}>
            <ActivityIndicator color={theme.colors.accent} />
          </View>
        )
      ) : (
        <>
          <View
            style={{
              borderBottomWidth: theme.layout.hairline,
              borderBottomColor: theme.colors.separator,
            }}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 10 }}
            >
              {enabledSources.map((source) => (
                <Chip
                  key={source.id}
                  label={source.sourceName || source.sourceUrl}
                  selected={activeSource.id === source.id}
                  onPress={() => selectSource(source.id)}
                />
              ))}
            </ScrollView>

            {activeSource.searchUrl.trim() ? (
              <View style={styles.searchBarWrap}>
                <SearchInput
                  value={searchQuery}
                  placeholder="搜索订阅内容"
                  onChangeText={updateSearchQuery}
                  onSubmit={submitSearch}
                />
              </View>
            ) : null}

            {sorts.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.sortBar}
              >
                {sorts.map((sort, index) => (
                  <Chip
                    key={`${sort.name}-${sort.url}-${index}`}
                    label={sort.name.trim() || '默认'}
                    selected={selectedSort === sort}
                    onPress={() => selectSort(sort)}
                  />
                ))}
              </ScrollView>
            ) : null}
          </View>

          {startPage?.kind === 'video' ? (
            <EmptyState
              icon={Play}
              title={activeSource.sourceName}
              actionLabel="播放视频"
              onActionPress={() =>
                openArticle({ link: startPage.url, title: activeSource.sourceName, pubDate: null })
              }
            />
          ) : startPage ? (
            <RssWebView key={activeSource.id + reload} source={activeSource} page={startPage} />
          ) : (
            <FlatList
              key={activeSource.id}
              data={rows}
              keyExtractor={(item) => item[0].link}
              onScrollBeginDrag={beginScroll}
              onEndReachedThreshold={0.8}
              onEndReached={preloadMore}
              contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={refresh}
                  tintColor={theme.colors.accent}
                  colors={[theme.colors.accent]}
                />
              }
              ListHeaderComponent={
                <View>
                  <View style={styles.sourceBar}>
                    <AppText
                      variant="caption1"
                      color="secondaryLabel"
                      numberOfLines={1}
                      style={styles.sourceBarText}
                    >
                      {activeSource.sourceName}
                    </AppText>

                    <Pressable
                      onPress={handleConvert}
                      disabled={convertBusy}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={convertLabel}
                      style={styles.convertButton}
                    >
                      {convertBusy ? (
                        <ActivityIndicator size="small" color={theme.colors.accent} />
                      ) : (
                        <AppText variant="caption1" color="accent">
                          {convertLabel}
                        </AppText>
                      )}
                    </Pressable>
                  </View>

                  {visibleError ? (
                    <View style={styles.errorRow}>
                      <AppText variant="caption1" style={{ color: theme.colors.danger }}>
                        {visibleError}
                      </AppText>
                      <Pressable
                        onPress={refresh}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel="重试"
                      >
                        <RefreshCw size={16} color={theme.colors.secondaryLabel} />
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              }
              renderItem={({ item }) => (
                <RssArticleRow
                  items={item}
                  source={activeSource}
                  readLinks={readLinks}
                  onOpen={openArticle}
                />
              )}
              ListEmptyComponent={
                articleLoading ? (
                  <View style={styles.footer}>
                    <ActivityIndicator color={theme.colors.accent} />
                  </View>
                ) : (
                  <EmptyState
                    icon={Rss}
                    title={visibleError ? '加载失败' : '这个订阅源暂时没有文章'}
                    description={
                      visibleError ? '下拉刷新或点上方重试' : '稍后再来看看，或换一个订阅源'
                    }
                  />
                )
              }
              ListFooterComponent={
                loadingMore ? (
                  <View style={styles.footer}>
                    <ActivityIndicator color={theme.colors.accent} />
                  </View>
                ) : refreshing ? undefined : hasMore && rows.length > 0 ? (
                  <Pressable
                    onPress={loadMore}
                    accessibilityRole="button"
                    accessibilityLabel="加载更多文章"
                    style={styles.footer}
                  >
                    <AppText variant="caption1" color="accent">
                      加载更多
                    </AppText>
                  </Pressable>
                ) : rows.length > 0 ? (
                  <View style={styles.footer}>
                    <AppText variant="caption2" color="tertiaryLabel">
                      没有更多文章了
                    </AppText>
                  </View>
                ) : undefined
              }
            />
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: {
    flex: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sortBar: {
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 2,
    paddingBottom: 10,
  },
  searchBarWrap: {
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  sourceBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  sourceBarText: {
    flex: 1,
  },
  convertButton: {
    minWidth: 64,
    alignItems: 'flex-end',
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  footer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
  },
  emptyLoading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
