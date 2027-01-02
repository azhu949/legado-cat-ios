import { SymbolView } from 'expo-symbols';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useAppTheme } from '@/theme';
import { logLabels, type RuntimeLogEntry } from '../runtimeLogs';
import { DocumentText, type DocumentCopy } from './DocumentCopy';

const levelIcons = {
  ERROR: 'xmark.octagon',
  WARN: 'exclamationmark.triangle',
  INFO: 'info.circle',
} as const;

interface LogRowProps {
  entry: RuntimeLogEntry;
  expanded: boolean;
  onToggle: (id: number) => void;
  onCopy: DocumentCopy['copyText'];
}

export const RuntimeLogRow = memo(function RuntimeLogRow({
  entry,
  expanded,
  onToggle,
  onCopy,
}: LogRowProps) {
  const { colors, layout, radius, spacing } = useAppTheme();
  const { level, timestamp, message, detail } = entry;
  const color = level === 'ERROR' ? 'danger' : level === 'WARN' ? 'warning' : 'secondaryLabel';
  const label = level ? logLabels[level] : '日志片段';
  const hasDetail = !!detail.trim();
  const longMessage = message.length > 160;
  const toggleLabel = longMessage ? '全文' : '详情';
  const textProps = { onCopy, selectionReset: 0, variant: 'callout' } as const;

  return (
    <View
      style={{
        paddingTop: spacing.xs,
        paddingBottom: spacing.lg,
        borderTopColor: colors.separator,
        borderTopWidth: layout.hairline,
      }}
    >
      <View style={[styles.row, { gap: spacing.sm }]}>
        <SymbolView
          name={level ? levelIcons[level] : 'doc.text'}
          size={16}
          tintColor={colors[color]}
        />
        <AppText variant="footnote" color={color} style={styles.level}>
          {label}
        </AppText>
        <AppText variant="caption1" color="secondaryLabel" selectable style={styles.time}>
          {timestamp || '未标记时间'}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={timestamp ? `复制整条日志，${label}，${timestamp}` : '复制日志片段'}
          onPress={() => onCopy(entry.raw)}
          style={({ pressed }) => [styles.copy, pressed && styles.pressed]}
        >
          <SymbolView name="doc.on.doc" size={17} tintColor={colors.accent} />
        </Pressable>
      </View>

      {longMessage && !expanded ? (
        <AppText
          variant="callout"
          numberOfLines={3}
          style={styles.preview}
          accessibilityRole="button"
          accessibilityHint="展开后可长按选取文字"
          onPress={() => onToggle(entry.id)}
        >
          {message}
        </AppText>
      ) : message.trim() ? (
        <DocumentText {...textProps}>{message}</DocumentText>
      ) : (
        <AppText variant="callout" color="secondaryLabel">
          {hasDetail ? '查看下方详情' : '空白记录'}
        </AppText>
      )}

      {hasDetail || longMessage ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={() => onToggle(entry.id)}
          style={({ pressed }) => [
            styles.row,
            { gap: spacing.xs, minHeight: layout.minTouchTarget, marginBottom: -spacing.sm },
            pressed && styles.pressed,
          ]}
        >
          <AppText variant="subheadline" color="accent">
            {`${expanded ? '收起' : '展开'}${toggleLabel}`}
          </AppText>
          <SymbolView
            name={expanded ? 'chevron.up' : 'chevron.down'}
            size={12}
            tintColor={colors.accent}
          />
        </Pressable>
      ) : null}

      {expanded && hasDetail ? (
        <View
          style={{
            marginTop: spacing.md,
            padding: spacing.md,
            backgroundColor: colors.fill,
            borderRadius: radius.sm,
          }}
        >
          <DocumentText {...textProps}>{detail}</DocumentText>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  level: { fontWeight: '600' },
  time: { flex: 1, fontVariant: ['tabular-nums'] },
  copy: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  preview: { lineHeight: 24 },
  pressed: { opacity: 0.5 },
});
