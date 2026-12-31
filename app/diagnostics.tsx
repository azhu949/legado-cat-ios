import { Stack, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useMemo, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppText, type TextColorRole } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { exportDiagnosticReport } from '@/services/diagnostics';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';
import { getErrorMessage } from '@/utils/errors';
import { formatFileSize } from '@/utils/format';
import {
  RUNTIME_LOG_MAX_BYTES,
  RUNTIME_LOG_MAX_LINES,
  clearRuntimeLogs,
  readRuntimeLogs,
  type RuntimeLogLevel,
} from '@/utils/logger';

const DISPLAY_ENTRY_LIMIT = 200;
type SymbolName = ComponentProps<typeof SymbolView>['name'];

interface RuntimeLogEntry {
  timestamp: string;
  level: RuntimeLogLevel | null;
  message: string;
  detail: string;
}

const LOG_LINE_PATTERN = /^\[([^\]]+)\]\s+\[(INFO|WARN|ERROR)\]\s?(.*)$/;

function parseRuntimeLogEntries(lines: string[]): RuntimeLogEntry[] {
  const entries: RuntimeLogEntry[] = [];

  for (const line of lines) {
    const match = line.match(LOG_LINE_PATTERN);

    if (match) {
      entries.push({
        timestamp: match[1],
        level: match[2] as RuntimeLogLevel,
        message: match[3],
        detail: '',
      });
      continue;
    }

    const current = entries[entries.length - 1];
    if (current) {
      current.detail = current.detail ? `${current.detail}\n${line}` : line;
    } else {
      // 文件按行或字节裁剪，开头可能只剩上一条日志的堆栈。
      entries.push({ timestamp: '', level: null, message: line, detail: '' });
    }
  }

  return entries;
}

function getLevelTextColor(level: RuntimeLogEntry['level']): TextColorRole {
  if (level === null) return 'secondaryLabel';
  if (level === 'ERROR') return 'danger';
  if (level === 'WARN') return 'warning';
  return 'accent';
}

/** 运行日志与诊断导出。 */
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
  const [lines, setLines] = useState<string[]>([]);
  const [bytes, setBytes] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);

    try {
      const snapshot = await readRuntimeLogs();
      setLines(snapshot.entries);
      setBytes(snapshot.bytes);
      setLoadError(null);
    } catch (error) {
      setLoadError(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const handleExport = async () => {
    if (exporting || clearing) return;

    setExporting(true);
    try {
      const result = await exportDiagnosticReport();
      if (result === 'unavailable') {
        Alert.alert('无法导出', '当前设备不支持系统分享');
      }
    } catch (error) {
      Alert.alert('导出失败', getErrorMessage(error));
    } finally {
      setExporting(false);
    }
  };

  const clear = async () => {
    setClearing(true);
    try {
      await clearRuntimeLogs();
      setLines([]);
      setBytes(0);
    } catch (error) {
      Alert.alert('清空失败', getErrorMessage(error));
    } finally {
      setClearing(false);
    }
  };

  const handleClear = () => {
    if (clearing || exporting || lines.length === 0) return;

    Alert.alert('清空运行日志', '将删除全部运行日志，已导出的文件不受影响，操作无法撤销。', [
      { text: '取消', style: 'cancel' },
      { text: '清空', style: 'destructive', onPress: () => void clear() },
    ]);
  };

  const allEntries = useMemo(() => parseRuntimeLogEntries(lines), [lines]);
  const displayedEntries = useMemo(
    () => allEntries.slice(-DISPLAY_ENTRY_LIMIT).reverse(),
    [allEntries],
  );
  const errorCount = allEntries.filter((entry) => entry.level === 'ERROR').length;
  const warningCount = allEntries.filter((entry) => entry.level === 'WARN').length;
  const isClearDisabled = clearing || exporting || lines.length === 0 || !!loadError;

  return (
    <>
      <Stack.Screen options={{ ...mainPageStackOptions(theme), title: '运行日志' }} />
      <Screen
        scroll
        topInset={false}
        contentStyle={{ gap: theme.layout.sectionGap, paddingTop: spacing.lg }}
      >
        <Card style={[styles.hero, { backgroundColor: colors.accentSoft }]}>
          <View style={styles.heroHeader}>
            <View
              style={[
                styles.heroIcon,
                { backgroundColor: colors.surface, borderRadius: theme.radius.md },
              ]}
            >
              <SymbolView name="doc.text.fill" size={24} tintColor={colors.accent} />
            </View>
            <View style={{ flex: 1, gap: spacing.xxs }}>
              <AppText variant="title2" accessibilityRole="header">
                运行日志
              </AppText>
              <AppText variant="subheadline" color="secondaryLabel">
                记录应用运行状态，便于定位问题
              </AppText>
            </View>
          </View>
          <AppText variant="footnote" color="secondaryLabel">
            最多保留 {RUNTIME_LOG_MAX_LINES} 行日志，超出后会自动移除较早内容。
          </AppText>
        </Card>

        <View style={{ gap: spacing.sm }}>
          <SectionHeading title="诊断工具" subtitle="导出报告或清理本机记录" />
          <Card padded={false} style={{ backgroundColor: colors.surfaceElevated }}>
            <ActionRow
              icon="square.and.arrow.up"
              title={exporting ? '正在导出诊断报告' : '导出诊断报告'}
              subtitle="包含近期日志、系统信息和存储概览"
              busy={exporting}
              disabled={exporting || clearing}
              onPress={() => void handleExport()}
            />
            <Divider />
            <ActionRow
              icon="trash"
              title={clearing ? '正在清空日志' : '清空运行日志'}
              subtitle={
                lines.length > 0 ? '删除全部记录，已导出的文件不受影响' : '当前没有可清除的记录'
              }
              destructive
              busy={clearing}
              disabled={isClearDisabled}
              onPress={handleClear}
            />
          </Card>
        </View>

        <View style={{ gap: spacing.sm }}>
          <SectionHeading title="运行概览" subtitle="当前日志文件的基本信息" />
          <Card style={{ backgroundColor: colors.surfaceElevated, gap: spacing.lg }}>
            <View style={styles.statsRow}>
              <Stat label="记录条数" value={`${allEntries.length}`} />
              <Stat label="占用空间" value={formatFileSize(bytes)} />
            </View>
            <Divider />
            <View style={styles.statsRow}>
              <Stat label="异常" value={`${errorCount}`} color="danger" />
              <Stat label="警告" value={`${warningCount}`} color="warning" />
            </View>
            {allEntries.length > DISPLAY_ENTRY_LIMIT ? (
              <AppText variant="footnote" color="secondaryLabel">
                当前仅显示最近 {DISPLAY_ENTRY_LIMIT} 条，诊断报告仍包含完整日志。
              </AppText>
            ) : null}
          </Card>
        </View>

        <View style={{ gap: spacing.sm }}>
          <SectionHeading
            title="最近记录"
            subtitle={
              lines.length > 0
                ? '点击并选择文本可以复制日志内容'
                : '应用产生运行信息后，会在这里显示'
            }
          />
          {loading ? (
            <Card style={[styles.stateCard, { backgroundColor: colors.surfaceElevated }]}>
              <ActivityIndicator color={colors.accent} />
              <AppText variant="subheadline" color="secondaryLabel">
                正在读取日志
              </AppText>
            </Card>
          ) : loadError ? (
            <Card style={[styles.stateCard, { backgroundColor: colors.surfaceElevated }]}>
              <SymbolView
                name="exclamationmark.triangle.fill"
                size={24}
                tintColor={colors.danger}
              />
              <AppText variant="subheadline" color="danger" style={{ textAlign: 'center' }}>
                {`日志读取失败\n${loadError}`}
              </AppText>
              <AppButton label="重试" variant="secondary" onPress={() => void load()} />
            </Card>
          ) : lines.length === 0 ? (
            <Card style={[styles.stateCard, { backgroundColor: colors.surfaceElevated }]}>
              <SymbolView name="doc.text" size={24} tintColor={colors.tertiaryLabel} />
              <AppText variant="headline">暂无运行日志</AppText>
              <AppText variant="footnote" color="secondaryLabel" style={{ textAlign: 'center' }}>
                日志会在应用发生运行事件后自动记录。
              </AppText>
            </Card>
          ) : (
            <Card padded={false} style={{ backgroundColor: colors.surfaceElevated }}>
              {displayedEntries.map((entry, index) => (
                <LogRow
                  key={`${entry.timestamp}-${index}`}
                  entry={entry}
                  last={index === displayedEntries.length - 1}
                />
              ))}
            </Card>
          )}
        </View>

        <AppText variant="footnote" color="secondaryLabel" style={styles.footerNote}>
          {`日志文件位于文档目录 logs/readflow.log，大小上限为 ${formatFileSize(RUNTIME_LOG_MAX_BYTES)}。`}
        </AppText>
      </Screen>
    </>
  );
}

function SectionHeading({ title, subtitle }: { title: string; subtitle: string }) {
  const theme = useAppTheme();

  return (
    <View style={{ gap: theme.spacing.xxs, paddingHorizontal: theme.spacing.xs }}>
      <AppText variant="title3" accessibilityRole="header">
        {title}
      </AppText>
      <AppText variant="footnote" color="secondaryLabel">
        {subtitle}
      </AppText>
    </View>
  );
}

function ActionRow({
  icon,
  title,
  subtitle,
  destructive = false,
  busy = false,
  disabled = false,
  onPress,
}: {
  icon: SymbolName;
  title: string;
  subtitle: string;
  destructive?: boolean;
  busy?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useAppTheme();
  const color = destructive ? theme.colors.danger : theme.colors.accent;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionRow,
        { paddingHorizontal: theme.layout.cardPadding, paddingVertical: theme.spacing.md },
        disabled ? styles.disabled : null,
        pressed ? styles.pressed : null,
      ]}
    >
      <View
        style={[
          styles.actionIcon,
          { backgroundColor: destructive ? theme.colors.fill : theme.colors.accentSoft },
        ]}
      >
        {busy ? (
          <ActivityIndicator color={color} />
        ) : (
          <SymbolView name={icon} size={19} tintColor={color} />
        )}
      </View>
      <View style={{ flex: 1, gap: theme.spacing.xxs }}>
        <AppText variant="body" color={destructive ? 'danger' : 'label'}>
          {title}
        </AppText>
        <AppText variant="footnote" color="secondaryLabel">
          {subtitle}
        </AppText>
      </View>
    </Pressable>
  );
}

function Stat({
  label,
  value,
  color = 'label',
}: {
  label: string;
  value: string;
  color?: TextColorRole;
}) {
  const theme = useAppTheme();

  return (
    <View style={{ flex: 1, gap: theme.spacing.xxs }}>
      <AppText variant="footnote" color="secondaryLabel">
        {label}
      </AppText>
      <AppText variant="title2" color={color} style={styles.statValue}>
        {value}
      </AppText>
    </View>
  );
}

function LogRow({ entry, last }: { entry: RuntimeLogEntry; last: boolean }) {
  const theme = useAppTheme();
  const levelColor = getLevelTextColor(entry.level);
  const detail = entry.detail.trim();

  return (
    <View
      style={{
        paddingHorizontal: theme.layout.cardPadding,
        paddingVertical: theme.spacing.md,
        gap: theme.spacing.xs,
        borderBottomWidth: last ? 0 : theme.layout.hairline,
        borderBottomColor: theme.colors.separator,
      }}
    >
      <View style={styles.logMeta}>
        <View
          style={[
            styles.levelChip,
            { borderColor: theme.colors[levelColor], backgroundColor: theme.colors.fill },
          ]}
        >
          <AppText variant="caption2" color={levelColor} style={styles.levelLabel}>
            {entry.level ?? '日志片段'}
          </AppText>
        </View>
        <AppText variant="caption2" color="tertiaryLabel" selectable style={styles.timestamp}>
          {entry.timestamp || '未标记时间'}
        </AppText>
      </View>
      <AppText variant="callout" selectable>
        {entry.message}
      </AppText>
      {detail ? (
        <AppText variant="caption1" color="secondaryLabel" selectable style={styles.detail}>
          {detail}
        </AppText>
      ) : null}
    </View>
  );
}

function Divider() {
  const theme = useAppTheme();
  return (
    <View style={{ height: theme.layout.hairline, backgroundColor: theme.colors.separator }} />
  );
}

const styles = StyleSheet.create({
  hero: {
    gap: 16,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  heroIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionRow: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  actionIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 16,
  },
  statValue: {
    fontVariant: ['tabular-nums'],
  },
  stateCard: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 28,
  },
  logMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  levelChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  levelLabel: {
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  timestamp: {
    fontVariant: ['tabular-nums'],
    fontFamily: 'Menlo',
  },
  detail: {
    fontFamily: 'Menlo',
  },
  footerNote: {
    paddingHorizontal: 4,
    paddingBottom: 4,
  },
  disabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.65,
  },
});
