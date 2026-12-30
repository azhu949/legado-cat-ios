import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { parseBookIntro, type IntroBook } from '@/features/book/utils/bookIntro';
import { resolveIntroBook } from '@/services/sourceIntro';
import { useAppTheme } from '@/theme';
import { getErrorMessage } from '@/utils/errors';

import { BookStrip } from './BookStrip';

interface Props {
  sourceId: string | null;
  intro: string | null;
  sourceSummary?: string | null;
  localIntro?: boolean;
  children?: ReactNode;
}

export function BookIntroduction({
  sourceId,
  intro,
  sourceSummary,
  localIntro = false,
  children,
}: Props) {
  const theme = useAppTheme();
  const router = useRouter();
  const model = useMemo(() => parseBookIntro(intro ?? ''), [intro]);
  const [expanded, setExpanded] = useState(false);
  const [alternate, setAlternate] = useState(false);
  const hasOriginal = !!sourceSummary && !!model.text && model.text !== sourceSummary;
  const showSummary = !!sourceSummary && (!model.text || (hasOriginal && alternate === localIntro));
  const text = (showSummary ? sourceSummary : model.text).trim();
  const extra = showSummary ? '' : model.extra;
  const switchLabel = localIntro
    ? alternate
      ? '本地简介'
      : '书源简介'
    : alternate
      ? '返回简介'
      : '书源原文';
  // 短段落按换行收起，长段落按码点截取，避免拆开生僻字。
  const excerpt = useMemo(() => {
    const lines = text.slice(0, 160).split('\n', 4);
    return Array.from(lines.join('\n')).slice(0, 76).join('').trimEnd();
  }, [text]);
  const truncated = excerpt.length < text.length;
  const canExpand = truncated || !!extra;
  const [opening, setOpening] = useState<IntroBook | null>(null);
  const pending = useRef<AbortController | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!sourceId || !model.groups.length) return;
      return () => {
        pending.current?.abort();
        pending.current = null;
        setOpening(null);
      };
    }, [sourceId, model]),
  );

  const open = async (item: IntroBook) => {
    if (!sourceId || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setOpening(item);
    try {
      const target = await resolveIntroBook(sourceId, item.id, controller.signal);
      if (!controller.signal.aborted) {
        router.push({
          pathname: '/source/preview',
          params: { sourceId, title: item.name, ...target },
        });
      }
    } catch (error) {
      if (!controller.signal.aborted) Alert.alert('无法打开书籍', getErrorMessage(error));
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setOpening(null);
      }
    }
  };
  return (
    <>
      <View style={styles.section}>
        <View style={styles.heading}>
          <AppText variant="title3" accessibilityRole="header" style={styles.title}>
            内容简介
          </AppText>
          <View accessible={false} style={[styles.seal, { borderColor: theme.colors.accent }]}>
            <View style={[styles.mark, { borderColor: theme.colors.accent }]} />
          </View>
          {hasOriginal ? (
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              style={styles.original}
              onPress={() => {
                setAlternate(!alternate);
                setExpanded(!alternate);
              }}
            >
              <AppText variant="footnote" color="accent">
                {switchLabel}
              </AppText>
            </Pressable>
          ) : null}
        </View>
        <Pressable
          disabled={!canExpand}
          accessibilityRole={canExpand ? 'button' : 'text'}
          accessibilityState={canExpand ? { expanded } : undefined}
          onPress={() => setExpanded((value) => !value)}
          style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
        >
          <AppText color={text ? 'label' : 'secondaryLabel'} style={styles.intro}>
            {(expanded ? text : excerpt) || '这本书还没有简介。'}
            {expanded && extra ? '\n\n' + extra : null}
            {canExpand ? (
              <AppText color="accent" variant="subheadline">
                {expanded ? '  收起 ⌃' : (truncated ? '…' : '') + '  展开 ⌄'}
              </AppText>
            ) : null}
          </AppText>
        </Pressable>
      </View>
      {children}
      {sourceId
        ? model.groups.map((group, index) => (
            <BookStrip
              key={`${index}:${group.title}`}
              title={group.title}
              books={group.books}
              opening={opening}
              onOpen={open}
            />
          ))
        : null}
    </>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 21, gap: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  original: { marginLeft: 'auto', minHeight: 28, justifyContent: 'center' },
  title: { fontFamily: 'Songti SC', fontWeight: '700', letterSpacing: 1 },
  seal: {
    width: 12,
    height: 14,
    borderRadius: 3,
    borderWidth: 1.3,
    padding: 1.5,
    transform: [{ rotate: '5deg' }],
  },
  mark: { flex: 1, borderWidth: 1.5, borderBottomWidth: 0, borderRightWidth: 2.5 },
  intro: { fontSize: 16, lineHeight: 27, letterSpacing: 0.3 },
});
