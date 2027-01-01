import { SymbolView } from 'expo-symbols';
import { useEffect, useRef } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type {
  BookSearchResult,
  ChapterSearchHit,
  ChapterSearchSnippet,
} from '@/services/readerSearch';
import { layout, radius, spacing, useAppTheme } from '@/theme';

import type { ReaderSearchInfo, ReaderSearchMatch } from './WebReaderView';

type Result = ReaderSearchMatch | ChapterSearchHit;

interface ReaderSearchResultsProps {
  chapter: ReaderSearchInfo | null;
  book: BookSearchResult | null;
  query: string;
  onSelectChapterHit: (index: number) => void;
  onSelectBookHit: (hit: ChapterSearchHit, query: string) => void;
}

export function ReaderSearchResults({
  chapter,
  book,
  query,
  onSelectChapterHit,
  onSelectBookHit,
}: ReaderSearchResultsProps) {
  const { colors } = useAppTheme();
  const list = useRef<FlatList<Result>>(null);
  const data = chapter?.items ?? book?.chapters ?? [];
  const current = chapter?.index ?? -1;

  // 正文允许逐处定位的数量多于 WebView 返回的摘要数。
  useEffect(() => {
    if (current < 0) return;
    const frame = requestAnimationFrame(() => {
      if (current >= data.length) {
        list.current?.scrollToEnd({ animated: false });
      } else {
        list.current?.scrollToIndex({ index: current, viewPosition: 0.2, animated: false });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [current, data.length]);

  return (
    <FlatList<Result>
      ref={list}
      data={data}
      keyExtractor={(item) =>
        'chapterId' in item ? item.chapterId : `${item.block}-${item.offset}`
      }
      style={styles.grow}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={styles.cards}
      onScrollToIndexFailed={({ index, averageItemLength }) => {
        list.current?.scrollToOffset({ offset: averageItemLength * index, animated: false });
      }}
      ListFooterComponent={
        chapter && chapter.total > data.length ? (
          <View style={styles.footer}>
            <AppText variant="footnote" color="secondaryLabel">
              仅显示前 {data.length} 处摘要，可用上下箭头继续定位
            </AppText>
            {current >= data.length ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => onSelectChapterHit(current)}
                style={({ pressed }) => [styles.jump, pressed && styles.pressed]}
              >
                <AppText variant="callout" color="accent">
                  前往第 {current + 1} 处
                </AppText>
              </Pressable>
            ) : null}
          </View>
        ) : undefined
      }
      renderItem={({ item, index }) => {
        const hit = 'chapterId' in item ? item : null;
        const active = index === current;
        const title = hit ? hit.title || `第 ${hit.chapterIndex + 1} 章` : `第 ${index + 1} 处`;
        const snippets = 'chapterId' in item ? item.snippets : [item];

        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={
              hit
                ? `${title}，${hit.total} 处，${snippets[0]?.excerpt ?? ''}`
                : `${title}，${snippets[0].excerpt}`
            }
            accessibilityHint={hit ? '前往本章第一处匹配' : '在正文中定位'}
            onPress={() => (hit ? onSelectBookHit(hit, query) : onSelectChapterHit(index))}
            style={({ pressed }) => [
              styles.card,
              { backgroundColor: active ? colors.accentSoft : colors.fill },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.heading}>
              <SymbolView name="quote.opening" size={16} tintColor={colors.accent} />
              <AppText
                variant={hit ? 'subheadline' : 'footnote'}
                color={hit ? 'label' : active ? 'accent' : 'secondaryLabel'}
                numberOfLines={1}
                style={[styles.grow, styles.bold]}
              >
                {title}
                {active ? ' · 当前' : ''}
              </AppText>
              {hit ? (
                <AppText variant="footnote" color="secondaryLabel">
                  {hit.total} 处
                </AppText>
              ) : null}
              <SymbolView
                name="chevron.right"
                size={12}
                weight="semibold"
                tintColor={colors.secondaryLabel}
              />
            </View>
            {snippets.map((snippet) => (
              <Excerpt key={snippet.offset} snippet={snippet} query={query} />
            ))}
          </Pressable>
        );
      }}
    />
  );
}

interface ExcerptProps {
  snippet: ChapterSearchSnippet;
  query: string;
}

/** 同一句中可能多次出现关键词，每行只标出本次定位的那一处。 */
function Excerpt({ snippet, query }: ExcerptProps) {
  const { colors } = useAppTheme();
  const { excerpt, matchStart } = snippet;
  const end = matchStart + query.length;

  return (
    <AppText>
      {excerpt.slice(0, matchStart)}
      <AppText color="accent" style={[styles.bold, { backgroundColor: colors.accentSoft }]}>
        {excerpt.slice(matchStart, end)}
      </AppText>
      {excerpt.slice(end)}
    </AppText>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  cards: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  card: {
    minHeight: layout.minTouchTarget,
    gap: spacing.sm,
    padding: layout.cardPadding,
    borderRadius: radius.card,
  },
  bold: { fontWeight: '600' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pressed: { opacity: 0.55 },
  footer: { alignItems: 'center', padding: spacing.lg },
  jump: { minHeight: layout.minTouchTarget, justifyContent: 'center' },
});
