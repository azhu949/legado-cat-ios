import { Button, Host, List, ProgressView, Section, Text } from '@expo/ui/swift-ui';
import { disabled, font, listStyle, textSelection } from '@expo/ui/swift-ui/modifiers';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import { exportDiagnosticReport } from '@/services/diagnostics';
import { useAppTheme } from '@/theme';
import { getErrorMessage } from '@/utils/errors';
import { formatFileSize } from '@/utils/format';
import {
  RUNTIME_LOG_MAX_BYTES,
  RUNTIME_LOG_MAX_LINES,
  clearRuntimeLogs,
  readRuntimeLogs,
} from '@/utils/logger';

const DISPLAY_LINE_LIMIT = 200;

/**
 * 运行日志与诊断导出。
 *
 * 展示应用级运行日志（最近 200 条，完整内容最多约 500 条 / 512KB），
 * 支持清空日志与导出包含系统信息、存储概览、设置摘要的诊断报告。
 */
export default function DiagnosticsScreen() {
  const theme = useAppTheme();

  const [lines, setLines] = useState<string[]>([]);
  const [bytes, setBytes] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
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
    if (exporting || clearing) {
      return;
    }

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

  const displayedLines = lines.slice(-DISPLAY_LINE_LIMIT);

  return (
    <Host style={{ flex: 1 }} colorScheme={theme.scheme} seedColor={theme.colors.accent}>
      <List modifiers={[listStyle('insetGrouped')]}>
        <Section
          footer={
            <Text>
              导出的诊断报告包含最近日志、应用与系统信息、存储概览和设置摘要，不含
              Cookie、密码或书源规则正文。书源请求明细可在对应的书源日志中查看。
            </Text>
          }
        >
          {exporting ? (
            <ProgressView>
              <Text>正在导出诊断报告</Text>
            </ProgressView>
          ) : (
            <Button
              label="导出诊断报告"
              systemImage="square.and.arrow.up"
              onPress={() => void handleExport()}
              modifiers={[disabled(clearing)]}
            />
          )}
          {lines.length > 0 && !loadError ? (
            <Button
              label={clearing ? '正在清空日志' : '清空运行日志'}
              systemImage="trash"
              role="destructive"
              onPress={handleClear}
              modifiers={[disabled(exporting || clearing)]}
            />
          ) : null}
        </Section>
        <Section
          title="运行记录"
          footer={
            <Text>{`日志保存在文档目录 logs/readflow.log，最多保留约 ${RUNTIME_LOG_MAX_LINES} 条、${formatFileSize(RUNTIME_LOG_MAX_BYTES)}。`}</Text>
          }
        >
          {loading ? (
            <ProgressView>
              <Text>正在读取日志</Text>
            </ProgressView>
          ) : loadError ? (
            <>
              <Text>{`日志读取失败\n${loadError}`}</Text>
              <Button label="重试" systemImage="arrow.clockwise" onPress={() => void load()} />
            </>
          ) : lines.length === 0 ? (
            <Text>暂无运行日志</Text>
          ) : (
            <>
              <Text>
                {`共 ${lines.length} 条 · ${formatFileSize(bytes)}${lines.length > DISPLAY_LINE_LIMIT ? `，仅显示最近 ${DISPLAY_LINE_LIMIT} 条，导出包含完整日志` : ''}`}
              </Text>
              <Text
                modifiers={[
                  font({ textStyle: 'caption2', design: 'monospaced' }),
                  textSelection(true),
                ]}
              >
                {displayedLines.join('\n')}
              </Text>
            </>
          )}
        </Section>
      </List>
    </Host>
  );
}
