import {
  Button,
  Form,
  Grid,
  Host,
  Image,
  NavigationStack,
  ProgressView,
  Section,
  Text,
  TextField,
  Toolbar,
  ToolbarItem,
  VStack,
  useNativeState,
} from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityLabel,
  background,
  buttonStyle,
  contentShape,
  disabled,
  fixedSize,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  listRowBackground,
  listRowSeparatorTint,
  navigationBarTitleDisplayMode,
  navigationTitle,
  scrollContentBackground,
  scrollDismissesKeyboard,
  shapes,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { type Ref, useImperativeHandle, useRef, useState } from 'react';
import { Alert, StyleSheet, View, useWindowDimensions } from 'react-native';

import type { Bookmark, BookmarkStyle } from '@/domain';
import { BOOKMARK_STYLE_OPTIONS, getBookmarkStyle } from '@/features/bookmarks/bookmarkStyles';
import { removeBookmark, updateBookmark } from '@/services/bookmarks';
import { useAppTheme } from '@/theme';
import { getErrorMessage } from '@/utils/errors';

export interface BookmarkEditHandle {
  requestClose: () => void;
}

interface BookmarkEditPanelProps {
  ref: Ref<BookmarkEditHandle>;
  bookmark: Bookmark;
  bookTitle: string;
  bookAuthor: string | null;
  chapterTitle: string;
  onClose: () => void;
  onSaved: (bookmark: Bookmark) => void;
  onDeleted: (bookmark: Bookmark) => void;
}

function BookmarkColors({
  style,
  onSelect,
}: {
  style: BookmarkStyle;
  onSelect: (style: BookmarkStyle) => void;
}) {
  const { colors, layout, typography } = useAppTheme();
  const { width } = useWindowDimensions();
  const available =
    Math.min(width, layout.maxContentWidth) - 2 * (layout.screenPadding + layout.cardPadding);
  const count = BOOKMARK_STYLE_OPTIONS.length;
  const columns = available >= layout.minTouchTarget * count ? count : Math.ceil(count / 2);

  return (
    <Grid horizontalSpacing={0} verticalSpacing={0} modifiers={[listRowBackground(colors.fill)]}>
      {Array.from({ length: Math.ceil(BOOKMARK_STYLE_OPTIONS.length / columns) }, (_, index) => {
        const start = index * columns;
        return (
          <Grid.Row key={start}>
            {BOOKMARK_STYLE_OPTIONS.slice(start, start + columns).map((option) => {
              const selected = style === option.value;
              return (
                <Button
                  key={option.value}
                  onPress={() => onSelect(option.value)}
                  modifiers={[
                    buttonStyle('plain'),
                    accessibilityLabel(`${option.label}书签`),
                    ...(selected ? [accessibilityAddTraits(['isSelected'])] : []),
                  ]}
                >
                  <Image
                    systemName={selected ? 'checkmark.circle.fill' : 'circle.fill'}
                    color={option.color}
                    size={typography.title1.fontSize}
                    modifiers={[
                      frame({
                        minWidth: layout.minTouchTarget,
                        maxWidth: layout.maxContentWidth,
                        minHeight: layout.minTouchTarget,
                      }),
                      contentShape(shapes.rectangle()),
                    ]}
                  />
                </Button>
              );
            })}
          </Grid.Row>
        );
      })}
    </Grid>
  );
}

/** 列表和阅读器均按书签 ID 挂载，所有关闭请求共用同一份草稿。 */
export function BookmarkEditPanel({
  ref,
  bookmark,
  bookTitle,
  bookAuthor,
  chapterTitle,
  onClose,
  onSaved,
  onDeleted,
}: BookmarkEditPanelProps) {
  const { colors, scheme, layout, spacing } = useAppTheme();
  const note = useNativeState(bookmark.note ?? '');
  const originalNote = bookmark.note?.trim() ?? '';
  const [noteChanged, setNoteChanged] = useState(false);
  const [style, setStyle] = useState(bookmark.style);
  const latestStyle = useRef(bookmark.style);
  const [operation, setOperation] = useState<'save' | 'delete' | null>(null);
  // 系统确认框和原生按钮事件可能在同一帧内连续到达。
  const locked = useRef(false);
  const busy = operation !== null;
  const changed = noteChanged || style !== bookmark.style;
  const title = bookTitle.trim() || '未命名书籍';
  const chapter = chapterTitle.trim() || `第 ${bookmark.chapterIndex + 1} 章`;

  function selectStyle(value: BookmarkStyle) {
    if (locked.current) return;
    latestStyle.current = value;
    setStyle(value);
  }

  // 原生输入和选色后可能马上收到关闭或保存请求，不能依赖上一帧的渲染值。
  function readChanges() {
    const value = note.get().trim();
    if (value === originalNote && latestStyle.current === bookmark.style) return null;
    return { note: value || null, style: latestStyle.current };
  }

  function unlock() {
    locked.current = false;
    setOperation(null);
  }

  function requestClose() {
    if (locked.current) return;
    locked.current = true;
    if (!readChanges()) {
      onClose();
      return;
    }
    Alert.alert('放弃书签修改？', '对备注和书签颜色的修改将不会保存。', [
      { text: '继续编辑', style: 'cancel', onPress: unlock },
      { text: '放弃修改', style: 'destructive', onPress: onClose },
    ]);
  }

  useImperativeHandle(ref, () => ({ requestClose }));

  async function save() {
    if (locked.current) return;
    const changes = readChanges();
    if (!changes) return;

    locked.current = true;
    setOperation('save');
    try {
      const updated = await updateBookmark(bookmark, changes);
      onSaved(updated);
    } catch (error) {
      unlock();
      Alert.alert('保存书签失败', getErrorMessage(error));
    }
  }

  function confirmDelete() {
    if (locked.current) return;
    locked.current = true;
    Alert.alert('删除书签？', `将删除《${title}》中「${chapter}」的书签及备注，删除后无法恢复。`, [
      { text: '取消', style: 'cancel', onPress: unlock },
      {
        text: '删除',
        style: 'destructive',
        onPress: async () => {
          setOperation('delete');
          try {
            await removeBookmark(bookmark.id);
            onDeleted(bookmark);
          } catch (error) {
            unlock();
            Alert.alert('删除书签失败', getErrorMessage(error));
          }
        },
      },
    ]);
  }

  const row = [listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)];
  const wrap = fixedSize({ horizontal: false, vertical: true });
  const caption = (text: string) => (
    <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>{text}</Text>
  );

  return (
    <View
      accessibilityViewIsModal
      onAccessibilityEscape={requestClose}
      style={[StyleSheet.absoluteFill, { zIndex: 30, backgroundColor: colors.background }]}
    >
      <Host
        style={{ flex: 1, alignSelf: 'center', width: '100%', maxWidth: layout.maxContentWidth }}
        colorScheme={scheme}
        seedColor={colors.accent}
      >
        <NavigationStack>
          <Toolbar>
            <Form
              modifiers={[
                navigationTitle('编辑书签'),
                navigationBarTitleDisplayMode('inline'),
                scrollContentBackground('hidden'),
                background(colors.background),
                scrollDismissesKeyboard('interactively'),
                disabled(busy),
              ]}
            >
              <Section>
                <VStack alignment="leading" spacing={spacing.xs} modifiers={row}>
                  <Text
                    modifiers={[
                      font({ textStyle: 'headline' }),
                      foregroundStyle(colors.label),
                      wrap,
                    ]}
                  >
                    {title}
                  </Text>
                  {bookAuthor?.trim() ? (
                    <Text
                      modifiers={[
                        font({ textStyle: 'footnote' }),
                        foregroundStyle(colors.secondaryLabel),
                        wrap,
                      ]}
                    >
                      {bookAuthor.trim()}
                    </Text>
                  ) : null}
                </VStack>
                <Text modifiers={[...row, foregroundStyle(colors.label), wrap]}>{chapter}</Text>
              </Section>
              {bookmark.excerpt?.trim() ? (
                <Section header={caption('原文摘录')}>
                  <Text
                    modifiers={[
                      ...row,
                      font({ textStyle: 'subheadline' }),
                      foregroundStyle(colors.secondaryLabel),
                      wrap,
                    ]}
                  >
                    {bookmark.excerpt}
                  </Text>
                </Section>
              ) : null}
              <Section
                header={caption('备注')}
                footer={originalNote ? caption('清空后保存会移除原备注。') : undefined}
              >
                <TextField
                  text={note}
                  axis="vertical"
                  onTextChange={(value) => setNoteChanged(value.trim() !== originalNote)}
                  modifiers={[
                    ...row,
                    foregroundStyle(colors.label),
                    accessibilityLabel('书签备注'),
                    lineLimit({ min: 3, max: 8 }),
                  ]}
                >
                  <TextField.Placeholder>
                    <Text modifiers={[foregroundStyle(colors.tertiaryLabel)]}>
                      写下这一处的想法
                    </Text>
                  </TextField.Placeholder>
                </TextField>
              </Section>
              <Section header={caption(`书签颜色 · ${getBookmarkStyle(style).label}`)}>
                <BookmarkColors style={style} onSelect={selectStyle} />
              </Section>
              <Section>
                {operation === 'delete' ? (
                  <ProgressView modifiers={[...row, tint(colors.danger)]}>
                    <Text modifiers={[foregroundStyle(colors.label)]}>正在删除书签</Text>
                  </ProgressView>
                ) : (
                  <Button
                    label="删除书签"
                    role="destructive"
                    systemImage="trash"
                    modifiers={row}
                    onPress={confirmDelete}
                  />
                )}
              </Section>
            </Form>
            <Toolbar.Content>
              <ToolbarItem placement="cancellationAction">
                <Button
                  label="取消"
                  role="cancel"
                  onPress={requestClose}
                  modifiers={[disabled(busy)]}
                />
              </ToolbarItem>
              <ToolbarItem placement="confirmationAction">
                {operation === 'save' ? (
                  <ProgressView
                    modifiers={[tint(colors.accent), accessibilityLabel('正在保存书签')]}
                  />
                ) : (
                  <Button label="保存" onPress={save} modifiers={[disabled(busy || !changed)]} />
                )}
              </ToolbarItem>
            </Toolbar.Content>
          </Toolbar>
        </NavigationStack>
      </Host>
    </View>
  );
}
