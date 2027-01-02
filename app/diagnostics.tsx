import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Screen } from '@/components/ui/Screen';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { TextButton } from '@/components/ui/TextButton';
import { DiagnosticReportSheet } from '@/features/profile/components/DiagnosticReportSheet';
import { DocumentCopyNotice, useDocumentCopy } from '@/features/profile/components/DocumentCopy';
import { RuntimeLogRow } from '@/features/profile/components/RuntimeLogRow';
import {
  filterRuntimeLogs,
  logFilters,
  logLabels,
  parseRuntimeLogs,
  type LogFilter,
  type RuntimeLogList,
} from '@/features/profile/runtimeLogs';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';
import { getErrorMessage } from '@/utils/errors';
import { formatFileSize } from '@/utils/format';
import {
  RUNTIME_LOG_MAX_BYTES,
  RUNTIME_LOG_MAX_LINES,
  clearRuntimeLogs,
  readRuntimeLogs,
} from '@/utils/logger';

export default function DiagnosticsScreen() {
  return (
    <MainPageTheme accentOnFill>
      <DiagnosticsContent />
    </MainPageTheme>
  );
}

function DiagnosticsContent() {
  const theme = useAppTheme();
  const { colors, spacing } = theme;
  const { width, fontScale } = useWindowDimensions();
  const { copyText, status } = useDocumentCopy();
  const [logs, setLogs] = useState<RuntimeLogList>(() => ({
    ...parseRuntimeLogs([]),
    bytes: 0,
    warning: null,
  }));
  const [filter, setFilter] = useState<LogFilter>('ALL');
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [preview, setPreview] = useState<{ logs: RuntimeLogList | null; filter: LogFilter } | null>(
    null,
  );
  const request = useRef(0);

  const load = useCallback(async () => {
    const current = ++request.current;
    setLoading(true);
    try {
      const { entries, bytes, warning } = await readRuntimeLogs();
      if (current !== request.current) return;
      setLogs({ ...parseRuntimeLogs(entries), bytes, warning });
      setExpanded(new Set());
      setError(null);
    } catch (cause) {
      if (current === request.current) setError(getErrorMessage(cause));
    } finally {
      if (current === request.current) setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        request.current++;
      };
    }, [load]),
  );

  const busy = clearing || loading || !!preview;
  const canClear = !busy && !error && !logs.warning && logs.entries.length > 0;

  const clear = async () => {
    if (!canClear) return;
    setClearing(true);
    try {
      await clearRuntimeLogs();
      setFilter('ALL');
      await load();
    } catch (cause) {
      Alert.alert('清空失败', getErrorMessage(cause));
    } finally {
      setClearing(false);
    }
  };

  const confirmClear = () => {
    if (!canClear) return;
    Alert.alert('清空全部运行日志？', '所有级别的记录都将删除，无法撤销。已导出的文件不受影响。', [
      { text: '取消', style: 'cancel' },
      { text: '清空全部', style: 'destructive', onPress: () => void clear() },
    ]);
  };

  const toggle = useCallback((id: number) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const entries = useMemo(() => filterRuntimeLogs(logs.entries, filter), [filter, logs.entries]);
  const initialLoad = loading && !logs.entries.length;
  const showCounts =
    (Math.min(width, theme.layout.maxContentWidth) - theme.layout.screenPadding * 2) / fontScale >=
    300;
  const options = logFilters.map((value) => ({
    value,
    label:
      showCounts && !initialLoad && !error
        ? `${logLabels[value]} ${logs.counts[value]}`
        : logLabels[value],
  }));
  const emptyFilter = logs.entries.length > 0 && !entries.length;

  return (
    <>
      <Stack.Screen
        options={{ ...mainPageStackOptions(theme), title: '运行日志', headerShadowVisible: false }}
      />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu icon="ellipsis.circle" accessibilityLabel="日志操作" disabled={busy}>
          <Stack.Toolbar.MenuAction
            icon="doc.text.magnifyingglass"
            subtitle="选择内容，确认后分享"
            onPress={() => setPreview({ logs: error ? null : logs, filter })}
          >
            预览与导出诊断报告
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="trash"
            destructive
            disabled={!canClear}
            onPress={confirmClear}
          >
            清空全部日志
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>

      <Screen topInset={false}>
        <SegmentedControl<LogFilter>
          label="日志级别"
          options={options}
          value={filter}
          onChange={setFilter}
          disabled={initialLoad || !!error || clearing}
          style={{ marginVertical: spacing.md }}
        />
        {clearing ? (
          <View style={[styles.progress, { gap: spacing.sm, paddingBottom: spacing.md }]}>
            <ActivityIndicator color={colors.accent} />
            <AppText variant="footnote" color="secondaryLabel">
              正在清空日志
            </AppText>
          </View>
        ) : null}

        {initialLoad || error ? (
          <View style={[styles.state, { gap: spacing.md }]}>
            {loading ? (
              <ActivityIndicator color={colors.accent} accessibilityLabel="正在读取日志" />
            ) : (
              <>
                <AppText variant="headline">日志读取失败</AppText>
                <AppText variant="callout" color="secondaryLabel">
                  {error}
                </AppText>
                <TextButton label="重试" onPress={load} fullWidth />
              </>
            )}
          </View>
        ) : (
          <FlatList
            key={filter}
            data={entries}
            extraData={expanded}
            keyExtractor={(entry) => `${entry.id}-${entry.timestamp}`}
            initialNumToRender={8}
            maxToRenderPerBatch={6}
            windowSize={7}
            showsVerticalScrollIndicator={false}
            contentInsetAdjustmentBehavior="never"
            contentContainerStyle={{ paddingBottom: spacing.huge }}
            refreshing={loading && !clearing}
            onRefresh={() => {
              if (!busy) void load();
            }}
            ListHeaderComponent={
              <View style={{ gap: spacing.sm, paddingVertical: spacing.lg }}>
                {logs.warning ? (
                  <View>
                    <AppText variant="callout" color="warning" accessibilityRole="alert">
                      {`${logs.warning}暂时无法清空日志。`}
                    </AppText>
                    <TextButton label="重试" onPress={load} disabled={busy} fullWidth />
                  </View>
                ) : null}
                <View style={[styles.summary, { gap: spacing.sm }]}>
                  <AppText variant="title3" accessibilityRole="header" style={styles.heading}>
                    {filter === 'ALL' ? '最近记录' : `${logLabels[filter]}记录`}
                  </AppText>
                  <AppText variant="footnote" color="secondaryLabel">
                    {filter === 'ALL'
                      ? `共 ${entries.length} 条 · ${formatFileSize(logs.bytes)}`
                      : `${entries.length} 条匹配 · 共 ${logs.counts.ALL} 条`}
                  </AppText>
                </View>
                {!showCounts ? (
                  <AppText variant="footnote" color="secondaryLabel">
                    {`异常 ${logs.counts.ERROR} · 警告 ${logs.counts.WARN} · 信息 ${logs.counts.INFO}`}
                  </AppText>
                ) : null}
                {entries.length ? (
                  <AppText variant="footnote" color="secondaryLabel">
                    长按正文选取文字，长文请先展开。点右侧图标可复制整条记录和详情。
                  </AppText>
                ) : null}
              </View>
            }
            renderItem={({ item }) => (
              <RuntimeLogRow
                entry={item}
                expanded={expanded.has(item.id)}
                onToggle={toggle}
                onCopy={copyText}
              />
            )}
            ListEmptyComponent={
              <View style={[styles.state, { gap: spacing.md }]}>
                <AppText variant="headline">
                  {emptyFilter ? `当前没有匹配的${logLabels[filter]}记录` : '暂无运行日志'}
                </AppText>
                {emptyFilter ? (
                  <TextButton label="查看全部" onPress={() => setFilter('ALL')} fullWidth />
                ) : (
                  <AppText variant="callout" color="secondaryLabel">
                    有新记录后，下拉即可刷新。
                  </AppText>
                )}
              </View>
            }
            ListFooterComponent={
              <View
                style={{
                  borderTopWidth: theme.layout.hairline,
                  borderTopColor: colors.separator,
                  paddingTop: spacing.lg,
                  gap: spacing.sm,
                }}
              >
                <AppText variant="footnote" color="secondaryLabel">
                  {`logs/readflow.log 最多保留 ${RUNTIME_LOG_MAX_LINES} 行或 ${formatFileSize(RUNTIME_LOG_MAX_BYTES)}，超出后移除较早的记录。`}
                </AppText>
                <AppText variant="footnote" color="secondaryLabel">
                  从右上角菜单预览诊断报告，可选择日志级别和附带信息。
                </AppText>
              </View>
            }
          />
        )}
        <DocumentCopyNotice status={status} />
      </Screen>
      {preview ? <DiagnosticReportSheet {...preview} onClose={() => setPreview(null)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  progress: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  summary: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  heading: { fontFamily: 'Songti SC', fontWeight: '700', letterSpacing: 0.6 },
  state: { alignItems: 'center', paddingVertical: 32 },
});
