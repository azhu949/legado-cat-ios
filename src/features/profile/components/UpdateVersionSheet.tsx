import { Check, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Modal, Pressable, SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { IconButton } from '@/components/ui/IconButton';
import { SearchInput } from '@/components/ui/SearchInput';
import { TextButton } from '@/components/ui/TextButton';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { APP_VERSION, type AppUpdateVersion } from '@/services/appUpdate';
import { useAppTheme } from '@/theme';

interface UpdateVersionSheetProps {
  visible: boolean;
  versions: readonly AppUpdateVersion[];
  selectedVersion: string;
  onSelect: (version: string) => void;
  onClose: () => void;
}

function groupVersions(versions: readonly AppUpdateVersion[], query: string) {
  const keyword = query.trim().toLowerCase();
  // 时间线用 MM.DD，只转换完整日期，避免 0.1 等版本前缀误匹配日期。
  const dateKeyword = /^(?:\d{4}\.)?\d{2}\.\d{2}$/.test(keyword)
    ? keyword.replaceAll('.', '-')
    : keyword;
  const groups = new Map<string, AppUpdateVersion[]>();
  for (const entry of versions) {
    if (!`v${entry.version}`.includes(keyword) && !entry.date?.includes(dateKeyword)) continue;
    const year = entry.date?.match(/^(\d{4})\b/)?.[1];
    const key = year ? `${year} 年` : '日期未知';
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }
  return Array.from(groups, ([key, data]) => ({ key, data }));
}

export function UpdateVersionSheet({
  visible,
  versions,
  selectedVersion,
  onSelect,
  onClose,
}: UpdateVersionSheetProps) {
  const { colors, spacing, layout } = useAppTheme();
  const reduceMotion = useReduceMotion();
  const [query, setQuery] = useState('');
  const sections = useMemo(() => groupVersions(versions, query), [versions, query]);
  // 日志按发布顺序倒序排列，筛选结果的首项不一定是最新版本。
  const latestVersion = versions[0]?.version;

  return (
    <Modal
      visible={visible}
      animationType={reduceMotion ? 'none' : 'slide'}
      presentationStyle="pageSheet"
      allowSwipeDismissal
      onRequestClose={onClose}
      onDismiss={() => setQuery('')}
    >
      <SafeAreaProvider style={{ backgroundColor: colors.surface }}>
        <SafeAreaView
          style={{
            flex: 1,
            width: '100%',
            maxWidth: layout.maxContentWidth,
            alignSelf: 'center',
            paddingHorizontal: layout.screenPadding,
          }}
        >
          <View style={[styles.row, { paddingVertical: spacing.lg }]}>
            <AppText variant="title2" accessibilityRole="header" style={styles.title}>
              版本目录
            </AppText>
            <IconButton icon={X} label="关闭版本目录" onPress={onClose} size={32} />
          </View>
          <SearchInput value={query} onChangeText={setQuery} placeholder="搜索版本号或发布日期" />
          <SectionList
            key={query.trim()}
            sections={sections}
            keyExtractor={(item) => item.version}
            automaticallyAdjustKeyboardInsets
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            stickySectionHeadersEnabled
            style={{ marginTop: spacing.sm }}
            contentContainerStyle={{ paddingBottom: spacing.huge }}
            ListHeaderComponent={
              !query.trim() && selectedVersion !== APP_VERSION ? (
                <TextButton
                  label={`查看已安装版本 v${APP_VERSION}`}
                  symbol="arrow.uturn.backward"
                  onPress={() => onSelect(APP_VERSION)}
                  fullWidth
                />
              ) : undefined
            }
            ListEmptyComponent={
              <View style={{ alignItems: 'center', marginTop: spacing.xxxl }}>
                <AppText color="secondaryLabel">没有匹配的版本</AppText>
                <TextButton label="清空搜索" onPress={() => setQuery('')} fullWidth />
              </View>
            }
            renderSectionHeader={({ section }) => (
              <View
                style={[
                  styles.row,
                  { gap: spacing.md, backgroundColor: colors.surface, paddingVertical: spacing.md },
                ]}
              >
                <AppText variant="headline" accessibilityRole="header" style={styles.year}>
                  {section.key}
                </AppText>
                <View
                  style={{ flex: 1, height: layout.hairline, backgroundColor: colors.separator }}
                />
              </View>
            )}
            renderItem={({ item, index, section }) => (
              <VersionRow
                item={item}
                first={index === 0}
                last={index === section.data.length - 1}
                latest={item.version === latestVersion}
                selected={item.version === selectedVersion}
                onSelect={onSelect}
              />
            )}
          />
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

interface VersionRowProps {
  item: AppUpdateVersion;
  first: boolean;
  last: boolean;
  latest: boolean;
  selected: boolean;
  onSelect: (version: string) => void;
}

function VersionRow({ item, first, last, latest, selected, onSelect }: VersionRowProps) {
  const { colors, spacing, layout } = useAppTheme();
  const date = item.date?.replace(/^\d{4}-(\d{2})-(\d{2})$/, '$1.$2');
  const status = [item.version === APP_VERSION && '已安装', latest && '最新']
    .filter(Boolean)
    .join(' · ');
  const line = { backgroundColor: colors.separator, width: layout.hairline, flex: 1 };
  const tone = selected ? 'accent' : 'secondaryLabel';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[`v${item.version}`, item.date, status].filter(Boolean).join('，')}
      accessibilityState={{ selected }}
      onPress={() => onSelect(item.version)}
      style={({ pressed }) => [
        styles.row,
        { minHeight: layout.minTouchTarget, gap: spacing.sm, opacity: pressed ? 0.55 : 1 },
      ]}
    >
      <AppText variant="subheadline" color={tone} style={styles.date} maxFontSizeMultiplier={1.3}>
        {date || '—'}
      </AppText>
      <View style={styles.timeline}>
        <View style={[line, first && styles.hidden]} />
        <View
          style={[
            styles.dot,
            { backgroundColor: selected ? colors.accent : colors.separator },
            selected && styles.activeDot,
          ]}
        />
        <View style={[line, last && styles.hidden]} />
      </View>
      <View style={[styles.release, { columnGap: spacing.md, paddingVertical: spacing.md }]}>
        <AppText variant={selected ? 'headline' : 'body'} color={selected ? 'accent' : 'label'}>
          {`v${item.version}`}
        </AppText>
        {status ? (
          <AppText variant="footnote" color={tone}>
            {status}
          </AppText>
        ) : null}
      </View>
      {selected ? <Check color={colors.accent} size={18} strokeWidth={2.4} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, fontFamily: 'Songti SC', fontWeight: '700', letterSpacing: 0.6 },
  year: { fontFamily: 'Songti SC', fontWeight: '700' },
  date: { width: 54, fontVariant: ['tabular-nums'] },
  timeline: { alignSelf: 'stretch', width: 18, alignItems: 'center', gap: 3 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  activeDot: { width: 10, height: 10, borderRadius: 5 },
  hidden: { opacity: 0 },
  release: { flex: 1, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
});
