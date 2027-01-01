import { BottomSheet, Group, Host, RNHostView } from '@expo/ui/swift-ui';
import {
  preferredColorScheme,
  presentationBackground,
  presentationDetents,
  presentationDragIndicator,
} from '@expo/ui/swift-ui/modifiers';
import { SymbolView } from 'expo-symbols';
import { BookOpen, BookSearch, Library, SearchX, TriangleAlert } from 'lucide-react-native';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  searchCachedChapterContents,
  type BookSearchResult,
  type ChapterSearchHit,
} from '@/services/readerSearch';
import { layout, radius, spacing, typography } from '@/theme';
import { useReaderPageTheme } from '@/theme/ReaderPageTheme';
import { AppThemeScope } from '@/theme/ThemeProvider';
import { getErrorMessage } from '@/utils/errors';

import { ReaderSearchResults } from './ReaderSearchResults';
import type { ReaderSearchInfo } from './WebReaderView';

const scopes = { chapter: '本章', book: '全书' } as const;
const compactDetent = { fraction: 0.73 };
type Scope = keyof typeof scopes;

interface ReaderSearchSheetProps {
  visible: boolean;
  bookId: string;
  bookTitle: string;
  chapterTitle: string;
  hasText: boolean;
  chapterReady: boolean;
  chapterSearch: ReaderSearchInfo | null;
  onSearchChapter: (query: string) => void;
  onStep: (direction: 1 | -1) => void;
  onSelectChapterHit: (index: number) => void;
  onSelectBookHit: (hit: ChapterSearchHit, query: string) => void;
  onClose: () => void;
}

export function ReaderSearchSheet({
  visible,
  bookId,
  bookTitle,
  chapterTitle,
  hasText,
  chapterReady,
  chapterSearch,
  onSearchChapter,
  onStep,
  onSelectChapterHit,
  onSelectBookHit,
  onClose,
}: ReaderSearchSheetProps) {
  const theme = useReaderPageTheme(undefined, true);
  const { colors } = theme;
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [keyword, setKeyword] = useState('');
  const [scope, setScope] = useState<Scope>('chapter');
  const [expanded, setExpanded] = useState(false);
  const [bookResult, setBookResult] = useState<BookSearchResult | null>(null);
  const [failure, setFailure] = useState<{ keyword: string; message: string } | null>(null);

  const query = keyword.trim();
  const inChapter = scope === 'chapter';
  // 防抖期间只能展示与当前输入匹配的结果，避免用新关键词打开旧章节。
  const chapter =
    inChapter && chapterReady && chapterSearch?.query === query ? chapterSearch : null;
  const book = !inChapter && bookResult?.keyword === query ? bookResult : null;
  const error = !inChapter && failure?.keyword === query ? failure.message : null;

  useEffect(() => {
    // 重新打开时保留本章定位，不重复调用会跳回第一处的 Web 搜索。
    if (!visible || !inChapter || !chapterReady || chapterSearch?.query === query) return;
    const timer = setTimeout(() => onSearchChapter(query), 250);
    return () => clearTimeout(timer);
  }, [visible, inChapter, chapterReady, chapterSearch?.query, query, onSearchChapter]);

  useEffect(() => {
    if (!visible || inChapter || !query || book || error) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const result = await searchCachedChapterContents(bookId, query);
        if (!cancelled) setBookResult(result);
      } catch (reason) {
        if (!cancelled) setFailure({ keyword: query, message: getErrorMessage(reason) });
      }
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [visible, inChapter, query, bookId, book, error]);

  function changeKeyword(value: string) {
    setFailure(null);
    if (!value.trim()) setBookResult(null);
    setKeyword(value);
  }

  function emptyContent() {
    if (inChapter && !hasText) {
      return (
        <EmptyState
          icon={BookOpen}
          title="本章暂无可搜索的正文"
          actionLabel="搜索全书"
          onActionPress={() => setScope('book')}
        />
      );
    }
    if (!query) {
      return (
        <EmptyState
          icon={inChapter ? BookSearch : Library}
          title={inChapter ? chapterTitle : bookTitle}
          description={
            inChapter ? '输入关键词，查找本章中的段落' : '输入关键词，按章节查看匹配的段落'
          }
        />
      );
    }
    if (error) {
      return (
        <EmptyState
          icon={TriangleAlert}
          title="全书搜索失败"
          description={error}
          actionLabel="重试"
          onActionPress={() => setFailure(null)}
        />
      );
    }
    if (book?.searchedChapters === 0) {
      return <EmptyState icon={Library} title="暂无缓存正文" description="可先在目录里缓存章节" />;
    }
    if (chapter || book) {
      return (
        <EmptyState
          icon={SearchX}
          title={inChapter ? '本章未找到匹配内容' : '已缓存章节中未找到匹配内容'}
          description={inChapter ? undefined : '试试更短的关键词'}
          actionLabel={inChapter ? '在全书中查找' : undefined}
          onActionPress={() => setScope('book')}
        />
      );
    }
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="small" color={colors.accent} />
        <AppText variant="subheadline" color="secondaryLabel">
          {inChapter ? '正在搜索本章' : '正在搜索已缓存章节'}
        </AppText>
      </View>
    );
  }

  const content = (
    <View style={styles.content}>
      <View style={styles.header}>
        <AppText variant="title3" accessibilityRole="header" numberOfLines={1} style={styles.grow}>
          搜索正文
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="关闭搜索"
          onPress={onClose}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        >
          <View style={[styles.close, { backgroundColor: colors.fill }]}>
            <SymbolView name="xmark" size={14} weight="bold" tintColor={colors.label} />
          </View>
        </Pressable>
      </View>
      <View style={[styles.field, { backgroundColor: colors.fill }]}>
        <SymbolView name="magnifyingglass" size={18} tintColor={colors.secondaryLabel} />
        <TextInput
          ref={input}
          value={keyword}
          onChangeText={changeKeyword}
          placeholder={inChapter ? '搜索本章正文' : '搜索已缓存的章节'}
          accessibilityLabel={inChapter ? '搜索本章正文' : '搜索全书已缓存的章节'}
          placeholderTextColor={colors.secondaryLabel}
          selectionColor={colors.accent}
          keyboardAppearance={theme.scheme}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          style={[styles.input, { color: colors.label }]}
        />
        {keyword.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="清空关键词"
            onPress={() => {
              changeKeyword('');
              input.current?.focus();
            }}
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          >
            <SymbolView name="xmark.circle.fill" size={18} tintColor={colors.secondaryLabel} />
          </Pressable>
        ) : null}
      </View>
      <View style={[styles.bar, { borderBottomColor: colors.separator }]}>
        <View accessibilityRole="tablist" style={styles.tabs}>
          {(['chapter', 'book'] as const).map((key) => {
            const active = scope === key;
            return (
              <Pressable
                key={key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setScope(key)}
                style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
              >
                <AppText
                  variant="callout"
                  color={active ? 'label' : 'secondaryLabel'}
                  style={active && styles.selected}
                >
                  {scopes[key]}
                </AppText>
                {active ? <View style={[styles.line, { backgroundColor: colors.accent }]} /> : null}
              </Pressable>
            );
          })}
        </View>
        {chapter && chapter.total > 0 ? (
          <View style={styles.steps}>
            <AppText
              variant="footnote"
              color="secondaryLabel"
              accessibilityLiveRegion="polite"
              accessibilityLabel={`第 ${chapter.index + 1} 处，共 ${chapter.total} 处`}
              numberOfLines={1}
              style={styles.count}
            >
              {chapter.index + 1} / {chapter.total}
            </AppText>
            {chapter.total > 1 &&
              ([-1, 1] as const).map((direction) => (
                <Pressable
                  key={direction}
                  accessibilityRole="button"
                  accessibilityLabel={direction < 0 ? '上一处命中' : '下一处命中'}
                  onPress={() => onStep(direction)}
                  style={({ pressed }) => [styles.button, pressed && styles.pressed]}
                >
                  <SymbolView
                    name={direction < 0 ? 'chevron.up' : 'chevron.down'}
                    size={16}
                    weight="semibold"
                    tintColor={colors.label}
                  />
                </Pressable>
              ))}
          </View>
        ) : !inChapter ? (
          <AppText variant="footnote" color="secondaryLabel" style={styles.total}>
            {book
              ? `已搜 ${book.searchedChapters} 个缓存章节 · ${book.totalHits} 处`
              : '仅搜索已缓存章节'}
          </AppText>
        ) : null}
      </View>
      {query && (chapter?.total ?? book?.totalHits ?? 0) > 0 ? (
        <ReaderSearchResults
          key={scope}
          chapter={chapter}
          book={book}
          query={query}
          onSelectChapterHit={onSelectChapterHit}
          onSelectBookHit={onSelectBookHit}
        />
      ) : (
        <ScrollView
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.empty}
        >
          {emptyContent()}
        </ScrollView>
      )}
    </View>
  );

  return (
    <AppThemeScope value={theme}>
      <Host
        style={styles.host}
        pointerEvents="none"
        colorScheme={theme.scheme}
        seedColor={colors.accent}
      >
        <BottomSheet
          isPresented={visible}
          onIsPresentedChange={(open) => {
            // 选中书摘后由阅读页收起面板，保留正文中的定位高亮。
            if (!open && visible) onClose();
          }}
          onDismiss={() => {
            setExpanded(false);
            setFailure(null);
            setBookResult(null);
          }}
        >
          <Group
            modifiers={[
              preferredColorScheme(theme.scheme),
              presentationBackground(colors.background),
              presentationDetents([compactDetent, 'large'], {
                selection: expanded ? 'large' : compactDetent,
                onSelectionChange: (detent) => setExpanded(detent === 'large'),
              }),
              presentationDragIndicator('visible'),
            ]}
          >
            <RNHostView>{content}</RNHostView>
          </Group>
        </BottomSheet>
      </Host>
    </AppThemeScope>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute' },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    paddingTop: spacing.xl,
  },
  empty: { paddingBottom: spacing.xxl },
  grow: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: layout.screenPadding,
    paddingRight: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.md,
  },
  close: {
    width: spacing.xxxl,
    height: spacing.xxxl,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  button: {
    width: layout.minTouchTarget,
    minHeight: layout.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: layout.screenPadding,
    paddingLeft: spacing.md,
    borderRadius: radius.md,
  },
  input: {
    flex: 1,
    minHeight: layout.minTouchTarget,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    fontSize: typography.body.fontSize,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: layout.screenPadding,
    paddingRight: spacing.sm,
    paddingTop: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
  },
  tabs: { flexDirection: 'row', gap: spacing.md, marginLeft: -spacing.xs },
  tab: {
    minWidth: layout.minTouchTarget,
    minHeight: layout.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
  },
  selected: { fontWeight: '600' },
  line: {
    position: 'absolute',
    bottom: 0,
    width: spacing.xxl,
    height: spacing.xxs,
    borderRadius: radius.pill,
  },
  steps: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  count: { fontVariant: ['tabular-nums'], marginRight: spacing.sm, flexShrink: 1 },
  total: { flexShrink: 1, textAlign: 'right', paddingRight: spacing.md },
  loading: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.huge,
  },
  pressed: { opacity: 0.5 },
});
