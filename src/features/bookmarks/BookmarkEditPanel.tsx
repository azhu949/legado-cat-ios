import { Button, HStack, Host, Image } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityLabel,
  buttonStyle,
  contentShape,
  disabled,
  font,
  frame,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { FormField } from '@/components/ui/FormField';
import { TextButton } from '@/components/ui/TextButton';
import type { Bookmark, BookmarkStyle } from '@/domain';
import { BOOKMARK_STYLE_OPTIONS } from '@/features/bookmarks/bookmarkStyles';
import { removeBookmark, updateBookmark } from '@/services/bookmarks';
import { useAppTheme } from '@/theme';
import { getErrorMessage } from '@/utils/errors';

/**
 * 书签编辑面板：修改备注与颜色样式，或删除书签。
 *
 * 阅读器在目录内直接嵌入，跨书书签列表则在系统 Modal 内展示。
 * 调用方按 bookmark.id 设置 key，切换书签时重置草稿。
 */

interface BookmarkEditPanelProps {
  bookmark: Bookmark;
  chapterTitle: string;
  onClose: () => void;
  /** 保存成功后回调，由调用方同步列表状态 */
  onSaved: (bookmark: Bookmark) => void;
  /** 删除成功后回调，由调用方同步列表状态 */
  onDeleted: (bookmark: Bookmark) => void;
}

export function BookmarkEditPanel({
  bookmark,
  chapterTitle,
  onClose,
  onSaved,
  onDeleted,
}: BookmarkEditPanelProps) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const [draftNote, setDraftNote] = useState(bookmark.note ?? '');
  const [draftStyle, setDraftStyle] = useState<BookmarkStyle>(bookmark.style);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (saving) {
      return;
    }

    setSaving(true);

    try {
      const updated = await updateBookmark(bookmark, { note: draftNote, style: draftStyle });
      onSaved(updated);
    } catch (saveError) {
      Alert.alert('保存书签失败', getErrorMessage(saveError));
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (saving) {
      return;
    }

    Alert.alert('删除书签', `确定删除「${chapterTitle}」的书签吗？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          setSaving(true);

          void removeBookmark(bookmark.id)
            .then(() => {
              onDeleted(bookmark);
            })
            .catch((deleteError: unknown) => {
              Alert.alert('删除书签失败', getErrorMessage(deleteError));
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
            accessibilityLabel="取消编辑书签"
            size="body"
            fullWidth
          />
        </View>

        <AppText variant="headline" numberOfLines={1} style={styles.headerTitle}>
          编辑书签
        </AppText>

        <View style={{ width: theme.layout.minTouchTarget * 2 }}>
          <TextButton
            label="保存"
            onPress={() => void handleSave()}
            busy={saving}
            accessibilityLabel={saving ? '正在保存书签' : '保存书签'}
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

        {bookmark.excerpt ? (
          <View>
            <AppText variant="footnote" color="secondaryLabel">
              原文摘录
            </AppText>
            <View
              style={{
                backgroundColor: theme.colors.fill,
                borderRadius: theme.radius.sm,
                padding: theme.spacing.md,
                marginTop: theme.spacing.xs,
              }}
            >
              <AppText variant="subheadline" color="secondaryLabel">
                {bookmark.excerpt}
              </AppText>
            </View>
          </View>
        ) : null}

        <FormField
          label="备注"
          value={draftNote}
          onChangeText={setDraftNote}
          placeholder="写下这一处的想法"
          hint="留空则不保存备注"
          multiline
        />

        <View>
          <AppText variant="footnote" color="secondaryLabel">
            样式
          </AppText>

          <Host
            matchContents={{ vertical: true }}
            ignoreSafeArea="container"
            colorScheme={theme.scheme}
            style={{ marginTop: theme.spacing.sm }}
          >
            <HStack spacing={0} modifiers={[disabled(saving)]}>
              {BOOKMARK_STYLE_OPTIONS.map((option) => {
                const selected = draftStyle === option.value;

                return (
                  <Button
                    key={option.value}
                    onPress={() => setDraftStyle(option.value)}
                    modifiers={[
                      buttonStyle('plain'),
                      accessibilityLabel(`${option.label}书签样式`),
                      ...(selected ? [accessibilityAddTraits(['isSelected'])] : []),
                    ]}
                  >
                    <Image
                      systemName={selected ? 'checkmark.circle.fill' : 'circle.fill'}
                      color={option.color}
                      modifiers={[
                        font({ size: theme.typography.largeTitle.fontSize }),
                        frame({
                          minWidth: theme.layout.minTouchTarget,
                          maxWidth: theme.layout.maxContentWidth,
                          minHeight: theme.layout.minTouchTarget,
                        }),
                        contentShape(shapes.rectangle()),
                      ]}
                    />
                  </Button>
                );
              })}
            </HStack>
          </Host>

          <AppText variant="caption1" color="tertiaryLabel" style={{ marginTop: theme.spacing.xs }}>
            颜色用于书签列表标记与分页阅读时的书签角标
          </AppText>
        </View>

        <View style={{ marginTop: theme.spacing.sm }}>
          <TextButton
            label="删除书签"
            color="danger"
            symbol="trash"
            size="body"
            onPress={handleDelete}
            disabled={saving}
            fullWidth
          />
        </View>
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
