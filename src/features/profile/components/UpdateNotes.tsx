import {
  BookOpenText,
  ChevronDown,
  ChevronRight,
  SlidersHorizontal,
  Sparkles,
  Wrench,
} from 'lucide-react-native';
import { useState } from 'react';
import { LayoutAnimation, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { TextButton } from '@/components/ui/TextButton';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import type { AppUpdateNotes, AppUpdateNotesSection } from '@/services/appUpdate';
import { useAppTheme } from '@/theme';

interface UpdateNotesProps {
  notes: AppUpdateNotes;
  onOpenRelease: () => void;
}

export function UpdateNotes({ notes, onOpenRelease }: UpdateNotesProps) {
  const { colors, layout, spacing } = useAppTheme();
  const reduceMotion = useReduceMotion(true);
  // 旧版日志会用单独一行“无”占位，不将它算作更新内容。
  const sections = notes.sections
    .map(({ title, items }) => ({
      title,
      items: items.filter((item) => item.trim() && !/^无[。.]?$/.test(item.trim())),
    }))
    .filter(({ items }) => items.length > 0);

  return (
    <>
      {sections.length ? (
        sections.map(({ title, items }, index) => (
          <UpdateSection
            key={`${index}-${title}`}
            title={title}
            items={items}
            reduceMotion={reduceMotion}
          />
        ))
      ) : (
        <AppText color="secondaryLabel" style={{ paddingVertical: spacing.xxxl }}>
          此版本没有提供更新日志。
        </AppText>
      )}
      <View
        style={{
          paddingTop: spacing.md,
          borderTopWidth: layout.hairline,
          borderTopColor: colors.separator,
          alignItems: 'center',
        }}
      >
        <TextButton
          label="查看 GitHub 发布页"
          symbol="arrow.up.right"
          color="secondary"
          onPress={onOpenRelease}
          fullWidth
        />
        {notes.source === 'fallback' ? (
          <AppText variant="footnote" color="secondaryLabel">
            本页内容通过备用地址获取
          </AppText>
        ) : null}
      </View>
    </>
  );
}

function UpdateSection({
  title,
  items,
  reduceMotion,
}: AppUpdateNotesSection & { reduceMotion: boolean }) {
  const { colors, spacing, layout, typography } = useAppTheme();
  const [expanded, setExpanded] = useState(true);
  const Icon =
    title === '新增功能'
      ? Sparkles
      : title === '改进'
        ? SlidersHorizontal
        : title === '问题修复'
          ? Wrench
          : BookOpenText;
  const Chevron = expanded ? ChevronDown : ChevronRight;

  const toggle = () => {
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded((value) => !value);
  };

  return (
    <View
      style={{
        borderTopWidth: layout.hairline,
        borderTopColor: colors.separator,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}，${items.length} 项`}
        accessibilityState={{ expanded }}
        onPress={toggle}
        style={({ pressed }) => [
          styles.heading,
          { gap: spacing.sm, paddingVertical: spacing.lg, opacity: pressed ? 0.55 : 1 },
        ]}
      >
        <Icon size={22} color={colors.accent} strokeWidth={1.8} />
        <AppText variant="title3" style={styles.title}>
          {title}
        </AppText>
        <AppText variant="footnote" color="secondaryLabel">
          {`${items.length} 项`}
        </AppText>
        <Chevron size={16} color={colors.secondaryLabel} />
      </Pressable>
      {expanded ? (
        <View style={{ gap: spacing.md, paddingBottom: spacing.xxl }}>
          {items.map((item, index) => (
            <View key={index} style={{ flexDirection: 'row', gap: spacing.sm }}>
              <AppText
                accessible={false}
                color="accent"
                style={[styles.bullet, { lineHeight: typography.title2.lineHeight }]}
              >
                •
              </AppText>
              <AppText
                selectable
                style={[styles.item, { lineHeight: typography.title2.lineHeight }]}
              >
                {item}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, fontFamily: 'Songti SC', fontWeight: '700', letterSpacing: 0.6 },
  bullet: { width: 22, textAlign: 'center' },
  item: { flex: 1, letterSpacing: 0 },
});
