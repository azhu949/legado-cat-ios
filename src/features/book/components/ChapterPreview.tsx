import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import type { SourceChapter } from '@/engine/source/legadoBook';
import { SourceIconButton } from '@/features/source/components/SourceIconButton';
import {
  loadSourceContent,
  type PartialCatalog,
  type SourceCatalogPreview,
} from '@/services/sourcePreview';
import { useAppTheme } from '@/theme';
import { getErrorMessage } from '@/utils/errors';

interface Props {
  sourceId: string;
  bookUrl: string;
  bookType: number | null;
  catalog: SourceCatalogPreview | PartialCatalog;
  parsing?: boolean;
  inline?: boolean;
  onAdd?: () => void;
  onShow?: () => void;
  chapters: SourceChapter[];
  index: number;
  onSelect: (index: number) => void;
  onClose: () => void;
}

/** 去重可能替换条目。多个章节回落到同一目录页时，不能只凭地址跳到第一条。 */
export function findPreviewChapterIndex(
  chapters: readonly SourceChapter[],
  selected: SourceChapter,
) {
  const index = chapters.indexOf(selected);
  if (index >= 0) return index;
  if (selected.index !== undefined) {
    const exact = chapters.findIndex(
      (item) => item.url === selected.url && item.index === selected.index,
    );
    if (exact >= 0) return exact;
  }
  const named = chapters.findIndex(
    (item) => item.url === selected.url && item.name === selected.name,
  );
  if (named >= 0) return named;
  return chapters.findIndex((item) => item.url === selected.url);
}

/** 预览不创建书架记录或覆盖阅读进度。 */
export function ChapterPreview(props: Props) {
  const { chapters, index, onClose, onSelect } = props;
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [attempt, setAttempt] = useState(0);
  const chapter = chapters[index];
  if (!chapter) return null;
  const partial = 'reverse' in props.catalog ? props.catalog : null;
  const step = partial?.reverse ? -1 : 1;
  const previous = index - step;
  const next = index + step;
  const nextChapterUrl = chapters[next]?.url;
  const ordinal = partial?.reverse ? chapters.length - index : index + 1;

  const page = (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[styles.header, { borderColor: colors.separator }]}>
        <AppText variant="headline" numberOfLines={1} style={{ flex: 1 }}>
          {chapter.name}
        </AppText>
        {props.onAdd ? (
          <Pressable accessibilityRole="button" onPress={props.onAdd} style={styles.link}>
            <AppText variant="subheadline" color="accent">
              加入书架
            </AppText>
          </Pressable>
        ) : null}
        <SourceIconButton symbol="xmark" label="关闭正文" size={15} onPress={onClose} />
      </View>
      {partial?.needsNextChapter && !nextChapterUrl ? (
        <ChapterLoading message="正在等待下一章地址" />
      ) : (
        <ChapterBody
          key={JSON.stringify([chapter.url, chapter.name, chapter.index ?? index, attempt])}
          {...props}
          nextUrl={nextChapterUrl}
          retry={() => setAttempt((value) => value + 1)}
        />
      )}
      <View
        style={[styles.footer, { borderColor: colors.separator, paddingBottom: insets.bottom }]}
      >
        <Pressable
          accessibilityRole="button"
          disabled={!chapters[previous]}
          onPress={() => onSelect(previous)}
          style={({ pressed }) => [
            styles.link,
            { opacity: !chapters[previous] || pressed ? 0.45 : 1 },
          ]}
        >
          <AppText color="accent" variant="callout">
            上一章
          </AppText>
        </Pressable>
        <AppText variant="footnote" color="secondaryLabel">
          {props.parsing
            ? `第 ${ordinal} 章 · 已解析 ${chapters.length} 章`
            : `${ordinal} / ${chapters.length}`}
        </AppText>
        <Pressable
          accessibilityRole="button"
          disabled={!chapters[next]}
          onPress={() => onSelect(next)}
          style={({ pressed }) => [styles.link, { opacity: !chapters[next] || pressed ? 0.45 : 1 }]}
        >
          <AppText color="accent" variant="callout">
            下一章
          </AppText>
        </Pressable>
      </View>
    </View>
  );
  if (props.inline)
    return (
      <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
        {page}
      </View>
    );
  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
      onShow={props.onShow}
    >
      {page}
    </Modal>
  );
}

function ChapterLoading({ message }: { message: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.body, { flex: 1, alignItems: 'center' }]}>
      <ActivityIndicator color={colors.accent} />
      <AppText variant="footnote" color="secondaryLabel">
        {message}
      </AppText>
    </View>
  );
}

function ChapterBody({
  sourceId,
  bookUrl,
  bookType,
  catalog,
  chapters,
  index,
  nextUrl,
  retry,
}: Props & { nextUrl?: string; retry: () => void }) {
  const [content, setContent] = useState<{ text: string; contentFallback?: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 分页边界就绪后才挂载。普通目录追加时保留已发出的请求，切章或重试时重新取上下文。
  const [chapter] = useState(() => ({ ...chapters[index], index: chapters[index].index ?? index }));
  const [nextChapterUrl] = useState(nextUrl);
  const type = catalog.detail.type ?? bookType;
  const tocUrl = catalog.detail.tocUrl;

  useEffect(() => {
    const controller = new AbortController();
    void loadSourceContent(sourceId, chapter.url, {
      signal: controller.signal,
      book: { bookUrl, type, tocUrl },
      chapter: { ...chapter, title: chapter.name, bookUrl },
      nextChapterUrl,
    }).then(
      (result) => {
        if (!controller.signal.aborted) setContent(result);
      },
      (reason) => {
        if (!controller.signal.aborted) setError(getErrorMessage(reason));
      },
    );
    return () => controller.abort();
  }, [bookUrl, chapter, nextChapterUrl, sourceId, tocUrl, type]);

  if (error)
    return (
      <ScrollView contentContainerStyle={styles.body}>
        <AppText variant="subheadline" color="danger">
          正文解析失败
        </AppText>
        <AppText variant="footnote" color="secondaryLabel">
          {error}
        </AppText>
        <Pressable accessibilityRole="button" onPress={retry} style={styles.link}>
          <AppText color="accent">重试</AppText>
        </Pressable>
      </ScrollView>
    );
  if (!content) return <ChapterLoading message="正在请求正文" />;
  return (
    <ScrollView contentContainerStyle={styles.body}>
      {content.contentFallback ? (
        <AppText variant="footnote" color="warning">
          书源未配置正文规则，以下为章节地址
        </AppText>
      ) : null}
      <AppText style={{ lineHeight: 30 }}>{content.text}</AppText>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 24,
    paddingRight: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  body: { padding: 24, gap: 12 },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  link: { minHeight: 48, justifyContent: 'center' },
});
