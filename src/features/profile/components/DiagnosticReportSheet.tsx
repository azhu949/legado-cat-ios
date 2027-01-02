import { useMemo, useRef, useState } from 'react';
import { Alert, Modal, SectionList, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Spinner } from '@/components/ui/Spinner';
import { TextButton } from '@/components/ui/TextButton';
import { useAsyncResource } from '@/hooks/useAsyncResource';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { exportDiagnosticReport, loadDiagnosticDetails } from '@/services/diagnostics';
import { useAppTheme } from '@/theme';
import { getErrorMessage } from '@/utils/errors';
import { buildDiagnosticReport, reportFields, type ReportFields } from '../diagnosticReport';
import { logFilters, logLabels, type LogFilter, type RuntimeLogList } from '../runtimeLogs';

interface ReportSheetProps {
  logs: RuntimeLogList | null;
  filter: LogFilter;
  onClose: () => void;
}

interface Selection {
  fields: ReportFields;
  includeLogs: boolean;
  level: LogFilter;
}

const levelOptions = logFilters.map((value) => ({ value, label: logLabels[value] }));

interface ReportToggleProps {
  label: string;
  value: boolean;
  disabled: boolean;
  onChange: (next: boolean) => void;
}

function ReportToggle({ label, value, disabled, onChange }: ReportToggleProps) {
  const { colors, layout, spacing } = useAppTheme();
  return (
    <View style={[styles.row, { minHeight: layout.minTouchTarget, gap: spacing.md }]}>
      <AppText style={styles.label}>{label}</AppText>
      <Switch
        accessibilityLabel={label}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ true: colors.accent }}
      />
    </View>
  );
}

export function DiagnosticReportSheet({ logs, filter, onClose }: ReportSheetProps) {
  const { colors, layout, spacing } = useAppTheme();
  const reduceMotion = useReduceMotion();
  const { data, error, retry } = useAsyncResource(loadDiagnosticDetails);
  const [selection, setSelection] = useState<Selection>({
    fields: { app: true, device: true, storage: true, settings: true },
    includeLogs: !!logs?.entries.length,
    level: filter,
  });
  const latestSelection = useRef(selection);
  const [sharing, setSharing] = useState(false);
  const locked = useRef(false);
  const { fields, includeLogs, level } = selection;
  const report = useMemo(
    () => (data ? buildDiagnosticReport(data, fields, logs, includeLogs ? level : null) : null),
    [data, fields, logs, includeLogs, level],
  );

  function update(patch: Partial<Selection>) {
    if (locked.current) return;
    latestSelection.current = { ...latestSelection.current, ...patch };
    setSelection(latestSelection.current);
  }

  function close() {
    if (!locked.current) onClose();
  }

  async function share(text: string) {
    setSharing(true);
    try {
      if ((await exportDiagnosticReport(text)) === 'unavailable') {
        Alert.alert('无法分享', '当前设备不支持系统分享。');
      }
    } catch (cause) {
      Alert.alert('分享失败', getErrorMessage(cause));
    } finally {
      locked.current = false;
      setSharing(false);
    }
  }

  function confirmShare() {
    // 刚取消勾选时，上一帧的分享按钮不能把未更新的内容带出去。
    if (!report || locked.current || selection !== latestSelection.current) return;
    locked.current = true;
    Alert.alert(
      '分享这份诊断报告？',
      `包含${report.summary}。请确认预览中没有不想分享的个人信息。`,
      [
        {
          text: '取消',
          style: 'cancel',
          onPress: () => {
            locked.current = false;
          },
        },
        { text: '继续分享', onPress: () => void share(report.text) },
      ],
      { cancelable: false },
    );
  }

  let logNote = '';
  if (!logs) {
    logNote = '日志读取失败，报告不含日志。可返回运行日志页重试。';
  } else if (!logs.entries.length) {
    logNote = '暂无运行日志，可单独分享下方信息。';
  } else if (includeLogs) {
    logNote = logs.warning ?? '';
    if (!logs.counts[level]) {
      logNote += `当前记录中没有${logLabels[level]}日志，报告不含日志。`;
    }
  }

  return (
    <Modal
      visible
      presentationStyle="pageSheet"
      animationType={reduceMotion ? 'none' : 'slide'}
      allowSwipeDismissal={!sharing}
      onRequestClose={close}
    >
      <SafeAreaProvider style={{ backgroundColor: colors.surface }}>
        <SafeAreaView
          style={{
            flex: 1,
            alignSelf: 'center',
            width: '100%',
            maxWidth: layout.maxContentWidth,
            paddingHorizontal: layout.screenPadding,
          }}
        >
          <View style={[styles.row, { paddingVertical: spacing.sm, gap: spacing.sm }]}>
            <TextButton label="关闭" onPress={close} disabled={sharing} />
            <AppText variant="headline" accessibilityRole="header" style={styles.title}>
              诊断报告预览
            </AppText>
            <TextButton
              label="分享"
              busy={sharing}
              disabled={!report}
              weight="semibold"
              onPress={confirmShare}
            />
          </View>
          <SectionList
            sections={report?.sections ?? []}
            keyExtractor={(_, index) => String(index)}
            showsVerticalScrollIndicator={false}
            stickySectionHeadersEnabled={false}
            contentContainerStyle={{ paddingBottom: spacing.huge }}
            ListHeaderComponent={
              <View style={{ gap: spacing.sm }}>
                <View style={[styles.row, { flexWrap: 'wrap', gap: spacing.sm }]}>
                  <AppText variant="title3" accessibilityRole="header">
                    分享内容
                  </AppText>
                  {logs?.counts.ERROR ? (
                    <TextButton
                      label="仅选异常日志"
                      disabled={sharing}
                      onPress={() =>
                        update({
                          fields: { app: false, device: false, storage: false, settings: false },
                          includeLogs: true,
                          level: 'ERROR',
                        })
                      }
                    />
                  ) : null}
                </View>
                {logs?.entries.length ? (
                  <ReportToggle
                    label="运行日志"
                    value={includeLogs}
                    disabled={sharing}
                    onChange={(next) => update({ includeLogs: next })}
                  />
                ) : null}
                {includeLogs ? (
                  <SegmentedControl
                    label="分享的日志级别"
                    options={levelOptions}
                    value={level}
                    disabled={sharing}
                    onChange={(next) => update({ level: next })}
                  />
                ) : null}
                {logNote ? (
                  <AppText variant="footnote" color="secondaryLabel">
                    {logNote}
                  </AppText>
                ) : null}
                <View>
                  {reportFields.map(({ key, label }) => (
                    <ReportToggle
                      key={key}
                      label={label}
                      value={fields[key]}
                      disabled={sharing}
                      onChange={(next) =>
                        update({ fields: { ...latestSelection.current.fields, [key]: next } })
                      }
                    />
                  ))}
                </View>
                {report ? (
                  <AppText variant="footnote" color="secondaryLabel">
                    {includeLogs && logs?.counts[level]
                      ? '分享前请检查下方全文，日志可能包含书名、网址等个人信息。'
                      : '分享前请检查下方全文。'}
                  </AppText>
                ) : null}
                {error ? (
                  <TextButton label="预览生成失败，点此重试" onPress={retry} fullWidth />
                ) : !data ? (
                  <View style={[styles.loading, { gap: spacing.sm }]}>
                    <Spinner size="small" />
                    <AppText variant="callout">正在生成预览</AppText>
                  </View>
                ) : !report ? (
                  <AppText variant="callout" color="secondaryLabel">
                    请选择至少一项有内容的信息。
                  </AppText>
                ) : null}
              </View>
            }
            renderSectionHeader={({ section }) => (
              <AppText
                accessibilityRole="header"
                variant="headline"
                style={{
                  marginTop: spacing.lg,
                  borderTopWidth: layout.hairline,
                  borderTopColor: colors.separator,
                  paddingVertical: spacing.md,
                }}
              >
                {section.title}
              </AppText>
            )}
            renderItem={({ item }) => (
              <AppText selectable variant="callout" style={{ paddingVertical: spacing.xs }}>
                {item}
              </AppText>
            )}
          />
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { flex: 1 },
  title: { flex: 1, textAlign: 'center' },
  loading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
