import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { BookCover } from '@/features/bookshelf/components/BookCover';
import { coverToneIndex } from '@/features/bookshelf/utils/coverTone';
import { useAppTheme } from '@/theme';

export interface BookDetailTag {
  label: string;
  onPress?: () => void;
  onLongPress?: () => void;
}

function formatWordCountLabel(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  const text = String(value).trim();

  if (text.length === 0) {
    return null;
  }

  return text.endsWith('字') ? text : `${text} 字`;
}

interface BookDetailHeroProps {
  title: string;
  author?: string | null;
  coverUrl?: string | null;
  /** 用于没有封面时稳定选择占位配色。 */
  toneKey: string;
  tags?: readonly BookDetailTag[];
  kind?: string | null;
  chapterCount?: number | null;
  wordCount?: string | number | null;
  latestChapter?: string | null;
  updateTime?: string | null;
  notice?: string | null;
  onTitlePress?: () => void;
  onTitleLongPress?: () => void;
  onAuthorPress?: () => void;
  onAuthorLongPress?: () => void;
}

/**
 * 搜索预览与书架详情共用的书籍头部。
 * 封面、标题、作者、标签和目录摘要始终按同一层级呈现，避免两个入口进入后需要重新找重点。
 */
export function BookDetailHero({
  title,
  author,
  coverUrl,
  toneKey,
  tags = [],
  kind,
  chapterCount,
  wordCount,
  latestChapter,
  updateTime,
  notice,
  onTitlePress,
  onTitleLongPress,
  onAuthorPress,
  onAuthorLongPress,
}: BookDetailHeroProps) {
  const theme = useAppTheme();
  const hasTitleAction = Boolean(onTitlePress || onTitleLongPress);
  const hasAuthorAction = Boolean(onAuthorPress || onAuthorLongPress);
  const wordCountLabel = formatWordCountLabel(wordCount);
  const summary = [typeof chapterCount === 'number' ? `${chapterCount} 章` : null, wordCountLabel]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={[styles.hero, { marginTop: theme.spacing.lg }]}>
      <View
        style={[
          styles.coverWrap,
          {
            borderRadius: theme.radius.xs,
            backgroundColor: theme.colors.surface,
            shadowColor: theme.colors.shadow,
          },
        ]}
      >
        <BookCover
          title={title}
          author={author ?? undefined}
          coverUrl={coverUrl}
          toneIndex={coverToneIndex(toneKey, theme.coverTones.length)}
          width={104}
          height={148}
          borderRadius={theme.radius.xs}
        />
      </View>

      <View style={styles.heroInfo}>
        {hasTitleAction ? (
          <Pressable
            onPress={onTitlePress}
            onLongPress={onTitleLongPress}
            accessibilityRole="button"
            accessibilityLabel={`书名 ${title}`}
          >
            <AppText variant="title2" numberOfLines={3}>
              {title}
            </AppText>
          </Pressable>
        ) : (
          <AppText variant="title2" numberOfLines={3}>
            {title}
          </AppText>
        )}

        {hasAuthorAction ? (
          <Pressable
            onPress={onAuthorPress}
            onLongPress={onAuthorLongPress}
            accessibilityRole="button"
            accessibilityLabel={`作者 ${author ?? '未知作者'}`}
          >
            <AppText variant="subheadline" color="secondaryLabel" numberOfLines={1}>
              {author ?? '未知作者'}
            </AppText>
          </Pressable>
        ) : (
          <AppText variant="subheadline" color="secondaryLabel" numberOfLines={1}>
            {author ?? '未知作者'}
          </AppText>
        )}

        {tags.length > 0 ? (
          <View style={styles.tagRow}>
            {tags.map((tag) => (
              <Chip
                key={tag.label}
                label={tag.label}
                onPress={tag.onPress}
                onLongPress={tag.onLongPress}
              />
            ))}
          </View>
        ) : null}

        {kind && !tags.some((tag) => tag.label === kind) ? (
          <View style={styles.tagRow}>
            <Chip label={kind} />
          </View>
        ) : null}

        {summary ? (
          <AppText variant="footnote" color="tertiaryLabel">
            {summary}
          </AppText>
        ) : null}

        {latestChapter ? (
          <AppText variant="caption1" color="tertiaryLabel" numberOfLines={1}>
            最新：{latestChapter}
          </AppText>
        ) : null}

        {updateTime ? (
          <AppText variant="caption1" color="tertiaryLabel" numberOfLines={1}>
            更新：{updateTime}
          </AppText>
        ) : null}

        {notice ? (
          <AppText variant="caption1" color="accent" numberOfLines={1}>
            {notice}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
  },
  coverWrap: {
    width: 104,
    height: 148,
    shadowOpacity: 1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  heroInfo: {
    flex: 1,
    gap: 6,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
});
