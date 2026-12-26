import { Button, HStack, Host, Image, Picker, Text } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityLabel,
  buttonStyle,
  contentShape,
  disabled,
  font,
  frame,
  pickerStyle,
  shapes,
  tag,
} from '@expo/ui/swift-ui/modifiers';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { FormField } from '@/components/ui/FormField';
import { TextButton } from '@/components/ui/TextButton';
import type { HighlightColor, HighlightStyle } from '@/domain';
import {
  HIGHLIGHT_COLOR_OPTIONS,
  HIGHLIGHT_STYLE_OPTIONS,
  getHighlightColorValue,
} from '@/features/highlights/highlightStyles';
import { useAppTheme } from '@/theme';
import { getErrorMessage } from '@/utils/errors';

export interface HighlightEditInput {
  color: HighlightColor;
  style: HighlightStyle;
  note: string | null;
}

interface HighlightEditPanelProps {
  title: string;
  chapterTitle: string;
  excerpt: string;
  initialColor: HighlightColor;
  initialStyle: HighlightStyle;
  initialNote: string | null;
  onClose: () => void;
  onSave: (input: HighlightEditInput) => Promise<void>;
  /** 编辑已有划线时提供，用于删除该划线 */
  onDelete?: () => Promise<void>;
}

/**
 * 划线编辑面板：选择颜色与样式、填写备注，或删除已有划线。
 *
 * 面板本身可以嵌入阅读器目录，跨书划线列表由系统 Modal 承载。
 * 颜色、样式、输入框与操作按钮使用 @expo/ui 的原生控件。
 */
export function HighlightEditPanel({
  title,
  chapterTitle,
  excerpt,
  initialColor,
  initialStyle,
  initialNote,
  onClose,
  onSave,
  onDelete,
}: HighlightEditPanelProps) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const [draftColor, setDraftColor] = useState<HighlightColor>(initialColor);
  const [draftStyle, setDraftStyle] = useState<HighlightStyle>(initialStyle);
  const [draftNote, setDraftNote] = useState(initialNote ?? '');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (saving) {
      return;
    }

    setSaving(true);

    try {
      const trimmed = draftNote.trim();
      await onSave({
        color: draftColor,
        style: draftStyle,
        note: trimmed.length > 0 ? trimmed : null,
      });
    } catch (saveError) {
      Alert.alert('保存划线失败', getErrorMessage(saveError));
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (saving || !onDelete) {
      return;
    }

    Alert.alert('删除划线', '确定删除这条划线吗？', [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          setSaving(true);

          void onDelete().catch((deleteError: unknown) => {
            Alert.alert('删除划线失败', getErrorMessage(deleteError));
            setSaving(false);
          });
        },
      },
    ]);
  };

  return (
    <KeyboardAvoidingView
      accessibilityViewIsModal
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[StyleSheet.absoluteFill, styles.root, { backgroundColor: theme.colors.background }]}
    >
      <View
        style={[
          styles.header,
          {
            paddingTop: Math.max(insets.top, 12),
            paddingHorizontal: theme.spacing.xl,
            borderBottomColor: theme.colors.separator,
          },
        ]}
      >
        <View style={{ width: theme.layout.minTouchTarget * 2 }}>
          <TextButton
            label="取消"
            onPress={onClose}
            disabled={saving}
            accessibilityLabel="取消编辑划线"
            size="body"
            fullWidth
          />
        </View>

        <AppText variant="headline" numberOfLines={1} style={styles.headerTitle}>
          {title}
        </AppText>

        <View style={{ width: theme.layout.minTouchTarget * 2 }}>
          <TextButton
            label="保存"
            onPress={() => void handleSave()}
            busy={saving}
            accessibilityLabel={saving ? '正在保存划线' : '保存划线'}
            size="body"
            weight="semibold"
            fullWidth
          />
        </View>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: theme.spacing.xl,
          paddingBottom: insets.bottom + 32,
          gap: theme.spacing.lg,
        }}
      >
        <View>
          <AppText variant="footnote" color="secondaryLabel">
            章节
          </AppText>
          <AppText variant="body" numberOfLines={2} style={{ marginTop: theme.spacing.xs }}>
            {chapterTitle}
          </AppText>
        </View>

        <View>
          <AppText variant="footnote" color="secondaryLabel">
            划线原文
          </AppText>
          <View
            style={{
              backgroundColor: theme.colors.fill,
              borderLeftColor: getHighlightColorValue(draftColor),
              borderLeftWidth: 3,
              borderRadius: theme.radius.sm,
              padding: theme.spacing.md,
              marginTop: theme.spacing.xs,
            }}
          >
            <AppText variant="subheadline" color="secondaryLabel" numberOfLines={6}>
              {excerpt}
            </AppText>
          </View>
        </View>

        <View>
          <AppText variant="footnote" color="secondaryLabel">
            颜色
          </AppText>

          <Host
            matchContents={{ vertical: true }}
            ignoreSafeArea="container"
            colorScheme={theme.scheme}
            seedColor={theme.colors.accent}
            style={{ marginTop: theme.spacing.sm }}
          >
            <HStack spacing={0} modifiers={[disabled(saving)]}>
              {HIGHLIGHT_COLOR_OPTIONS.map((option) => {
                const selected = draftColor === option.value;

                return (
                  <Button
                    key={option.value}
                    onPress={() => setDraftColor(option.value)}
                    modifiers={[
                      buttonStyle('plain'),
                      accessibilityLabel(`${option.label}划线颜色`),
                      ...(selected ? [accessibilityAddTraits(['isSelected'])] : []),
                    ]}
                  >
                    <Image
                      systemName={selected ? 'checkmark.circle.fill' : 'circle.fill'}
                      color={option.color}
                      modifiers={[
                        font({ size: theme.typography.largeTitle.fontSize }),
                        frame({
                          width: theme.layout.minTouchTarget,
                          height: theme.layout.minTouchTarget,
                        }),
                        contentShape(shapes.rectangle()),
                      ]}
                    />
                  </Button>
                );
              })}
            </HStack>
          </Host>
        </View>

        <View>
          <AppText variant="footnote" color="secondaryLabel">
            样式
          </AppText>

          <Host
            matchContents={{ vertical: true }}
            ignoreSafeArea="container"
            colorScheme={theme.scheme}
            seedColor={theme.colors.accent}
            style={{ marginTop: theme.spacing.sm, width: '100%' }}
          >
            <Picker
              selection={draftStyle}
              onSelectionChange={(selection) => {
                if (typeof selection === 'string') {
                  setDraftStyle(selection as HighlightStyle);
                }
              }}
              modifiers={[pickerStyle('segmented')]}
            >
              {HIGHLIGHT_STYLE_OPTIONS.map((option) => (
                <Text key={option.value} modifiers={[tag(option.value)]}>
                  {option.label}
                </Text>
              ))}
            </Picker>
          </Host>

          <AppText variant="caption1" color="tertiaryLabel" style={{ marginTop: theme.spacing.xs }}>
            颜色与样式作用于正文划线显示，备注会出现在目录划线与跨书汇总列表
          </AppText>
        </View>

        <FormField
          label="备注"
          value={draftNote}
          onChangeText={setDraftNote}
          placeholder="写下这一处的想法"
          hint="留空则不保存备注"
          multiline
        />

        {onDelete ? (
          <View style={{ marginTop: theme.spacing.sm }}>
            <TextButton
              label="删除划线"
              color="danger"
              symbol="trash"
              size="body"
              onPress={handleDelete}
              disabled={saving}
              fullWidth
            />
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    zIndex: 30,
    elevation: 30,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
  },
});
