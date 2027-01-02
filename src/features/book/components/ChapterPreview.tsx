import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import type { SourceChapter } from '@/engine/source/legadoBook';
import { resolveDetailBookType } from '@/engine/source/legadoConfig';
import { isCatalogAudioUrl } from '@/engine/source/legadoMediaSource';
import { sourceBookKind } from '@/features/book/bookKind';
import { ChapterAudioBar, useChapterAudio } from '@/features/reader/components/ChapterAudioBar';
import { usePlaybackHeaders } from '@/features/reader/usePlaybackHeaders';
import { chapterAudioSource } from '@/features/reader/utils/videoSource';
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
  onReloadCatalog?: () => void;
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
  const type = resolveDetailBookType(
    props.catalog.detail.type,
    props.bookType,
    props.catalog.bookKind,
  );
  const audio = sourceBookKind(type, props.catalog.bookKind) === 'audio';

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
        <SourceIconButton symbol="xmark" label="关闭预览" size={15} onPress={onClose} />
      </View>
      {partial?.needsNextChapter && !nextChapterUrl ? (
        <ChapterLoading message="正在等待下一章地址" />
      ) : (
        <ChapterBody
          key={JSON.stringify([
            props.sourceId,
            props.bookUrl,
            props.catalog.detail.tocUrl,
            type,
            audio,
            chapter.url,
            chapter.resourceUrl,
            chapter.name,
            chapter.index ?? index,
            attempt,
          ])}
          sourceId={props.sourceId}
          bookUrl={props.bookUrl}
          type={type}
          tocUrl={props.catalog.detail.tocUrl}
          audio={audio}
          chapter={chapter}
          index={index}
          nextUrl={nextChapterUrl}
          retry={
            isCatalogAudioUrl(chapter.url) && props.onReloadCatalog
              ? props.onReloadCatalog
              : () => setAttempt((value) => value + 1)
          }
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
  type,
  tocUrl,
  audio,
  chapter: selected,
  index,
  nextUrl,
  retry,
}: {
  sourceId: string;
  bookUrl: string;
  type: number | null;
  tocUrl?: string | null;
  audio: boolean;
  chapter: SourceChapter;
  index: number;
  nextUrl?: string;
  retry: () => void;
}) {
  const [content, setContent] = useState<{ text: string; contentFallback?: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 分页边界就绪后才挂载。普通目录追加时保留已发出的请求，切章或重试时重新取上下文。
  const [chapter] = useState(() => ({ ...selected, index: selected.index ?? index }));
  const [nextChapterUrl] = useState(nextUrl);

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

  if (!content && error === null) {
    return <ChapterLoading message={audio ? '正在获取音频地址' : '正在请求正文'} />;
  }
  if (audio) {
    const src = chapterAudioSource(chapter, content?.text);
    if (src) {
      return <AudioPreview sourceId={sourceId} chapter={chapter} src={src} retry={retry} />;
    }
    return (
      <PreviewError
        message={error !== null ? '获取音频地址失败' : '本章没有可播放的音频地址'}
        retry={retry}
      />
    );
  }
  if (!content) return <PreviewError message="正文解析失败" detail={error} retry={retry} />;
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

function AudioPreview({
  sourceId,
  chapter,
  src,
  retry,
}: {
  sourceId: string;
  chapter: SourceChapter;
  src: string;
  retry: () => void;
}) {
  const { colors } = useAppTheme();
  const playback = usePlaybackHeaders(sourceId, src, chapter.index?.toString());
  const audio = useChapterAudio(src, {
    title: chapter.name,
    headers: playback.headers,
    ready: !playback.pending && !playback.error && !!playback.url,
  });
  const error = playback.error ?? audio.error;
  if (error) return <PreviewError message={error} retry={retry} />;
  if (!playback.url) return <PreviewError message="本章没有可播放的音频地址" retry={retry} />;
  if (playback.pending || !audio.player) return <ChapterLoading message="正在加载音频" />;
  return (
    <ScrollView contentContainerStyle={styles.body}>
      <ChapterAudioBar
        chapterTitle={chapter.name}
        src={src}
        palette={{
          toolbar: colors.surface,
          separator: colors.separator,
          text: colors.label,
          mutedText: colors.secondaryLabel,
        }}
        accent={colors.accent}
        playing={audio.playing}
        error={null}
        onToggle={audio.toggle}
        player={audio.player}
        rate={audio.rate}
        onSeek={audio.seek}
        onCycleRate={audio.cycleRate}
      />
    </ScrollView>
  );
}

function PreviewError({
  message,
  detail,
  retry,
}: {
  message: string;
  detail?: string | null;
  retry: () => void;
}) {
  return (
    <ScrollView contentContainerStyle={styles.body}>
      <AppText variant="subheadline" color="danger">
        {message}
      </AppText>
      {detail ? (
        <AppText variant="footnote" color="secondaryLabel">
          {detail}
        </AppText>
      ) : null}
      <Pressable accessibilityRole="button" onPress={retry} style={styles.link}>
        <AppText color="accent">重试</AppText>
      </Pressable>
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
