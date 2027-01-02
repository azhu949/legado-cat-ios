import { ArrowDownAZ, ArrowDownZA, CircleCheck, LocateFixed, Search, X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  Keyboard,
  Pressable,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { CatalogDisclosure } from '@/features/reader/components/CatalogDisclosure';
import type { ReaderPanelColors } from '@/features/reader/components/ReaderSettingsControls';
import {
  buildCatalogItems,
  buildCatalogLayout,
  filterCatalogItems,
  revealCatalogChapter,
  toggleCatalogBranch,
  type CatalogListItem,
} from '@/features/reader/utils/chapterCatalog';
import { computeTocScrollRuler } from '@/features/reader/utils/tocScrollRuler';

interface ReaderCatalogListProps {
  colors: ReaderPanelColors;
  chapters: Parameters<typeof buildCatalogItems>[0];
  showOnlineVolumes?: boolean;
  /** 听书缓存的是播放地址，不能表示音频已离线。 */
  showCached?: boolean;
  loading?: boolean;
  chapterIndex: number;
  keyword: string;
  collapsed: ReadonlySet<string>;
  onChangeKeyword: (keyword: string) => void;
  onChangeCollapsed: (collapsed: Set<string>) => void;
  onSelect?: (index: number) => void;
}

export function ReaderCatalogList({
  colors,
  chapters,
  showOnlineVolumes = true,
  showCached = true,
  loading = false,
  chapterIndex,
  keyword,
  collapsed,
  onChangeKeyword,
  onChangeCollapsed,
  onSelect,
}: ReaderCatalogListProps) {
  const { fontScale } = useWindowDimensions();
  const list = useRef<FlatList<CatalogListItem>>(null);
  const positioned = useRef<number | null>(null);
  const browsing = useRef(false);
  const [viewport, setViewport] = useState(0);
  const [scrollY] = useState(() => new Animated.Value(0));
  const [descending, setDescending] = useState(false);
  const offset = useRef(0);
  const dragStart = useRef({ offset: 0, pageY: 0 });
  const query = keyword.trim().toLowerCase();
  const items = useMemo(
    () => buildCatalogItems(chapters, showOnlineVolumes),
    [chapters, showOnlineVolumes],
  );
  const visible = useMemo(
    () => filterCatalogItems(items, collapsed, query, descending),
    [items, collapsed, query, descending],
  );
  const layout = useMemo(() => buildCatalogLayout(visible, fontScale), [visible, fontScale]);
  const last = layout[layout.length - 1];
  const ruler = computeTocScrollRuler(last ? last.offset + last.length : 0, viewport);

  // 仅在改变搜索词或排序时回到顶部，后台追加章节时保留用户正在浏览的位置。
  useEffect(() => {
    browsing.current = false;
    if (!query) return;
    positioned.current = null;
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [query, descending]);

  // 打开目录、切回目录或清空搜索时定位。手动折叠分卷时不抢走滚动位置。
  useEffect(() => {
    if (query || !viewport || browsing.current || positioned.current === chapterIndex) return;
    const index = visible.findIndex((item) => item.chapterIndex === chapterIndex);
    if (index < 0) return;
    const frame = requestAnimationFrame(() => {
      // 拖动可能发生在排队定位之后，手动滚动优先，不能把列表拉回首章。
      if (browsing.current) return;
      positioned.current = chapterIndex;
      list.current?.scrollToIndex({ index, animated: false, viewPosition: 0.25 });
    });
    return () => cancelAnimationFrame(frame);
  }, [chapterIndex, query, viewport, visible]);

  useEffect(() => {
    const id = scrollY.addListener(({ value }) => {
      offset.current = value;
    });
    return () => scrollY.removeListener(id);
  }, [scrollY]);

  const locateCurrent = () => {
    Keyboard.dismiss();
    browsing.current = false;
    const index = visible.findIndex((item) => item.chapterIndex === chapterIndex);
    if (!query && index >= 0) {
      list.current?.scrollToIndex({ index, animated: false, viewPosition: 0.25 });
      return;
    }
    positioned.current = null;
    onChangeKeyword('');
    onChangeCollapsed(revealCatalogChapter(items, collapsed, chapterIndex));
  };

  const renderRow = ({ item, index }: { item: CatalogListItem; index: number }) => {
    const flatCatalog = Boolean(query) || descending;
    const indent = flatCatalog ? 0 : Math.min(5, item.level) * 12;
    const height = layout[index].length;
    const disclosure =
      item.hasChildren && !flatCatalog ? (
        <CatalogDisclosure
          item={item}
          trailing
          color={colors.text}
          collapsed={collapsed.has(item.key)}
          onToggle={() => onChangeCollapsed(toggleCatalogBranch(collapsed, item.key))}
        />
      ) : null;
    const target = item.chapterIndex;
    if (target === null) {
      return (
        <View
          style={[
            styles.volume,
            { height, paddingLeft: 12 + indent, backgroundColor: colors.group },
          ]}
        >
          {disclosure ?? (
            <AppText
              variant="subheadline"
              accessibilityRole="header"
              numberOfLines={1}
              style={{ color: colors.text, fontWeight: '600' }}
            >
              {item.title}
            </AppText>
          )}
        </View>
      );
    }

    const active = target === chapterIndex;
    const cached = showCached && item.cached;
    return (
      <View style={[styles.row, { height }, active && { backgroundColor: colors.highlight }]}>
        {active ? <View style={[styles.marker, { backgroundColor: colors.accent }]} /> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: active, disabled: !onSelect }}
          disabled={!onSelect}
          accessibilityLabel={`${item.title}${active ? '，当前章节' : ''}${cached ? '，已缓存' : ''}`}
          onPress={() => onSelect?.(target)}
          style={({ pressed }) => [
            styles.chapter,
            { paddingLeft: 12 + indent, paddingRight: disclosure ? 0 : 14 },
            pressed && { backgroundColor: colors.control },
          ]}
        >
          <View style={styles.title}>
            <AppText
              variant="callout"
              numberOfLines={1}
              style={{ color: colors.text, fontWeight: active ? '600' : '400' }}
            >
              {item.title}
            </AppText>
            {item.subtitle ? (
              <AppText variant="caption1" numberOfLines={1} style={{ color: colors.secondary }}>
                {item.subtitle}
              </AppText>
            ) : null}
          </View>
          {cached ? <CircleCheck size={15} color={colors.secondary} /> : null}
        </Pressable>
        {disclosure}
      </View>
    );
  };

  return (
    <>
      <View style={styles.tools}>
        <View style={[styles.search, { backgroundColor: colors.control }]}>
          <Search size={16} color={colors.secondary} />
          <TextInput
            value={keyword}
            onChangeText={onChangeKeyword}
            accessibilityLabel="搜索章节名"
            placeholder="搜索章节名"
            keyboardAppearance={colors.dark ? 'dark' : 'light'}
            placeholderTextColor={colors.secondary}
            style={[styles.input, { color: colors.text }]}
          />
          {query ? (
            <AppText variant="caption1" numberOfLines={1} style={{ color: colors.secondary }}>
              {visible.length} 章
            </AppText>
          ) : null}
          {keyword ? (
            <Pressable
              onPress={() => onChangeKeyword('')}
              accessibilityRole="button"
              accessibilityLabel="清空关键词"
              style={styles.clear}
            >
              <X size={16} color={colors.secondary} />
            </Pressable>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`目录${descending ? '倒序' : '正序'}，点击切换`}
          accessibilityHint="切换章节排列顺序"
          onPress={() => {
            positioned.current = null;
            setDescending((current) => !current);
          }}
          style={({ pressed }) => [styles.sort, pressed && { opacity: 0.55 }]}
        >
          {descending ? (
            <ArrowDownZA size={17} color={colors.text} />
          ) : (
            <ArrowDownAZ size={17} color={colors.text} />
          )}
          <AppText variant="footnote" style={{ color: colors.text }}>
            {descending ? '倒序' : '正序'}
          </AppText>
        </Pressable>
        {chapters[chapterIndex] ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="定位当前章节"
            onPress={locateCurrent}
            style={({ pressed }) => [styles.locate, pressed && { opacity: 0.55 }]}
          >
            <LocateFixed size={17} color={colors.text} />
            <AppText variant="footnote" style={{ color: colors.text }}>
              当前
            </AppText>
          </Pressable>
        ) : null}
      </View>
      <View style={styles.list}>
        <FlatList
          ref={list}
          style={styles.list}
          data={visible}
          keyExtractor={(item) => item.key}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="never"
          onScrollBeginDrag={() => {
            browsing.current = true;
          }}
          showsVerticalScrollIndicator={false}
          getItemLayout={(_, index) => layout[index]}
          onLayout={(event) => setViewport(event.nativeEvent.layout.height)}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
            useNativeDriver: false,
          })}
          scrollEventThrottle={16}
          renderItem={renderRow}
          contentContainerStyle={!visible.length && styles.empty}
          ListEmptyComponent={
            <AppText variant="subheadline" style={{ color: colors.secondary }}>
              {query
                ? '没有匹配的章节，换个关键词试试'
                : loading
                  ? '正在获取章节…'
                  : '这本书还没有可用章节'}
            </AppText>
          }
        />
        {ruler.range > 2 && ruler.maxTop > 0 ? (
          <Animated.View
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={(event) => {
              browsing.current = true;
              dragStart.current = { offset: offset.current, pageY: event.nativeEvent.pageY };
            }}
            onResponderMove={(event) => {
              const dy = event.nativeEvent.pageY - dragStart.current.pageY;
              const next = dragStart.current.offset + (dy / ruler.maxTop) * ruler.range;
              list.current?.scrollToOffset({
                offset: Math.min(Math.max(0, next), ruler.range),
                animated: false,
              });
            }}
            hitSlop={{ top: 10, bottom: 10, left: 14, right: 4 }}
            style={[
              styles.thumb,
              {
                height: ruler.thumb,
                backgroundColor: colors.secondary,
                transform: [
                  {
                    translateY: scrollY.interpolate({
                      inputRange: [0, ruler.range],
                      outputRange: [0, ruler.maxTop],
                      extrapolate: 'clamp',
                    }),
                  },
                ],
              },
            ]}
          />
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  tools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
  },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 38,
    paddingLeft: 12,
    borderRadius: 12,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    paddingVertical: 6,
  },
  clear: {
    width: 36,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locate: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    gap: 5,
  },
  sort: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    gap: 5,
  },
  list: { flex: 1 },
  empty: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  volume: {
    justifyContent: 'center',
    marginHorizontal: 8,
    paddingRight: 14,
    borderRadius: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 8,
    borderRadius: 10,
    overflow: 'hidden',
  },
  marker: {
    position: 'absolute',
    left: 0,
    width: 3,
    height: 20,
    borderRadius: 2,
  },
  chapter: {
    flex: 1,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: { flex: 1, gap: 2 },
  thumb: {
    position: 'absolute',
    top: 4,
    right: 3,
    width: 4,
    borderRadius: 2,
  },
});
