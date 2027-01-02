import * as Clipboard from 'expo-clipboard';
import { requireNativeViewManager, requireOptionalNativeModule } from 'expo-modules-core';
import { memo, useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo,
  TextInput,
  useWindowDimensions,
  View,
  type ViewProps,
} from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useAppTheme } from '@/theme';
import { CONTACT_EMAIL } from '../aboutDocuments';

const copyMessages = {
  email: '邮箱地址已复制',
  text: '已复制到剪贴板',
  failed: '复制失败，请重试',
};

interface NativeParagraphProps extends ViewProps {
  paragraph: string;
  fontSize: number;
  lineHeight: number;
  foreground: string;
  selectionTint: string;
  fullCopyTitle: string;
  selectionReset: number;
  onCopyRequest: (event: { nativeEvent: { text: string } }) => void;
}

const moduleName = 'ReadFlowDocumentText';
const NativeParagraph = requireOptionalNativeModule(moduleName)
  ? requireNativeViewManager<NativeParagraphProps>(moduleName)
  : null;

export function useDocumentCopy() {
  const [selectionReset, setSelectionReset] = useState(0);
  const [status, setStatus] = useState<keyof typeof copyMessages | null>(null);
  const copyRequest = useRef<Promise<boolean> | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    return () => {
      copyRequest.current = null;
      clearTimeout(copyTimer.current);
    };
  }, []);

  const copyText = useCallback(async (text: string) => {
    if (!text) return;
    clearTimeout(copyTimer.current);
    setStatus(null);
    const request = Clipboard.setStringAsync(text).catch(() => false);
    copyRequest.current = request;
    const success = await request;
    if (request !== copyRequest.current) return;

    const result = !success ? 'failed' : text === CONTACT_EMAIL ? 'email' : 'text';
    setStatus(result);
    AccessibilityInfo.announceForAccessibility(copyMessages[result]);
    copyTimer.current = setTimeout(() => setStatus(null), 2400);
  }, []);

  return {
    status,
    textProps: { selectionReset, onCopy: copyText },
    clearSelection: () => setSelectionReset((value) => value + 1),
    copyText,
  };
}

export type DocumentCopy = ReturnType<typeof useDocumentCopy>;

interface DocumentTextProps {
  children: string;
  selectionReset: number;
  onCopy: (text: string) => void;
  variant?: 'body' | 'callout';
}

export const DocumentText = memo(function DocumentText({
  children,
  selectionReset,
  onCopy,
  variant = 'body',
}: DocumentTextProps) {
  const { colors, typography } = useAppTheme();
  const { fontScale } = useWindowDimensions();
  const { fontSize } = typography[variant];
  const lineHeight = variant === 'body' ? typography.title2.lineHeight : typography.body.lineHeight;
  const fallback = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (selectionReset) fallback.current?.setSelection(0, 0);
  }, [selectionReset]);

  if (NativeParagraph) {
    return (
      <NativeParagraph
        paragraph={children}
        fontSize={fontSize * fontScale}
        lineHeight={lineHeight * fontScale}
        foreground={colors.label}
        selectionTint={colors.accent}
        fullCopyTitle={children === CONTACT_EMAIL ? '复制邮箱' : '复制整段'}
        selectionReset={selectionReset}
        onCopyRequest={({ nativeEvent }) => onCopy(nativeEvent.text)}
        style={{ minHeight: lineHeight * fontScale }}
      />
    );
  }

  // Expo Go 和旧安装包继续使用 iOS 自带的选区与编辑菜单。
  return (
    <TextInput
      ref={fallback}
      value={children}
      multiline
      readOnly
      scrollEnabled={false}
      rejectResponderTermination={false}
      selectionColor={colors.accent}
      accessibilityRole="text"
      style={{ fontSize, lineHeight, color: colors.label, padding: 0 }}
    />
  );
});

export function DocumentCopyNotice({ status }: { status: DocumentCopy['status'] }) {
  const { colors, spacing, radius } = useAppTheme();
  if (!status) return null;

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: spacing.md,
        alignSelf: 'center',
        maxWidth: '90%',
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
        borderRadius: radius.md,
        backgroundColor: colors.label,
      }}
    >
      <AppText variant="callout" style={{ color: colors.background }}>
        {copyMessages[status]}
      </AppText>
    </View>
  );
}
