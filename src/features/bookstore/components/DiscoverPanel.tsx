import { BottomSheet, Group, Host, RNHostView } from '@expo/ui/swift-ui';
import {
  preferredColorScheme,
  presentationBackground,
  presentationDetents,
  presentationDragIndicator,
  type PresentationDetent,
} from '@expo/ui/swift-ui/modifiers';
import { SymbolView } from 'expo-symbols';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { useAppTheme } from '@/theme';

type Panel = 'source' | 'category' | 'filters' | 'sort' | 'more';
type SymbolName = Extract<ComponentProps<typeof SymbolView>['name'], string>;

const DISMISS_FALLBACK_MS = 800;

interface PanelSession {
  id: number;
  closing?: { afterDismiss?: () => void; reopen?: Panel };
}

/** 收起期间保留原内容，按本次展示的 id 忽略迟到或重复的原生关闭事件。 */
export function useDiscoverPanel(initial: Panel | null = null, onClosed?: () => void) {
  const [sheet, setSheet] = useState({ id: 0, panel: initial, visible: initial !== null });
  const { id, panel, visible } = sheet;
  const session = useRef<PanelSession>({ id: 0 });

  const open = (next: Panel) => {
    const { closing } = session.current;
    if (closing) {
      // 普通关闭期间再点一次，等动画结束再打开。已选中的菜单操作优先。
      if (!closing.afterDismiss) closing.reopen = next;
      return;
    }
    Keyboard.dismiss();
    setSheet({ id: session.current.id, panel: next, visible: true });
  };
  const close = (then?: () => void) => {
    if (!panel || session.current.id !== id || session.current.closing) return;
    session.current.closing = { afterDismiss: then };
    Keyboard.dismiss();
    setSheet({ id, panel, visible: false });
  };
  const reset = useCallback((next: Panel | null = null) => {
    const nextId = session.current.id + 1;
    session.current = { id: nextId };
    setSheet({ id: nextId, panel: next, visible: next !== null });
  }, []);
  const onDismiss = useCallback(() => {
    if (!panel || session.current.id !== id) return;
    const { closing } = session.current;
    reset(closing?.reopen);
    onClosed?.();
    closing?.afterDismiss?.();
  }, [id, onClosed, panel, reset]);

  useEffect(() => {
    if (!panel || visible) return;
    // 原生面板已请求收起但没有送达 onDismiss 时，避免后续入口一直被锁住。
    const timeout = setTimeout(onDismiss, DISMISS_FALLBACK_MS);
    return () => clearTimeout(timeout);
  }, [onDismiss, panel, visible]);

  return { ...sheet, open, close, reset, onDismiss };
}

export function DiscoverPanel({
  sheet,
  children,
  compactHeight,
}: {
  sheet: ReturnType<typeof useDiscoverPanel>;
  compactHeight?: number;
  children: ReactNode;
}) {
  const theme = useAppTheme();
  const content = (
    <View
      style={[styles.content, { maxWidth: theme.layout.maxContentWidth }]}
      accessibilityViewIsModal
      onAccessibilityEscape={() => sheet.close()}
    >
      {children}
    </View>
  );

  // 长筛选表单使用单一高度的系统面板，避免拖动同时触发抽屉伸缩和列表滚动。
  if (sheet.panel === 'filters') {
    return (
      <Modal
        key={sheet.id}
        visible={sheet.visible}
        animationType="slide"
        presentationStyle="pageSheet"
        allowSwipeDismissal
        onRequestClose={() => sheet.close()}
        onDismiss={sheet.onDismiss}
      >
        <SafeAreaProvider style={{ backgroundColor: theme.colors.surface }}>
          <SafeAreaView style={styles.flex}>{content}</SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    );
  }

  const initial: PresentationDetent = compactHeight
    ? { height: Math.min(compactHeight, 480) }
    : { fraction: sheet.panel === 'more' ? 0.68 : 0.82 };

  return (
    <Host
      key={sheet.id}
      style={styles.host}
      pointerEvents="none"
      colorScheme={theme.scheme}
      seedColor={theme.colors.accent}
    >
      <BottomSheet
        isPresented={sheet.visible}
        onIsPresentedChange={(open) => {
          if (!open) sheet.close();
        }}
        onDismiss={sheet.onDismiss}
      >
        <Group
          modifiers={[
            preferredColorScheme(theme.scheme),
            presentationBackground(theme.colors.surface),
            presentationDragIndicator('visible'),
            presentationDetents([initial, 'large']),
          ]}
        >
          <RNHostView>{content}</RNHostView>
        </Group>
      </BottomSheet>
    </Host>
  );
}

export function PanelBody({
  title,
  onClose,
  children,
  footer,
  back = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  back?: boolean;
}) {
  const theme = useAppTheme();
  const inset = theme.layout.screenPadding;
  return (
    <>
      <View style={[styles.row, { paddingLeft: inset, paddingRight: theme.spacing.sm }]}>
        {back ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="返回更多设置"
            onPress={onClose}
            style={({ pressed }) => [styles.close, { marginLeft: -12 }, pressed && styles.pressed]}
          >
            <SymbolView
              name="chevron.left"
              size={16}
              weight="semibold"
              tintColor={theme.colors.label}
            />
          </Pressable>
        ) : null}
        <AppText variant="title3" accessibilityRole="header" style={styles.flex}>
          {title}
        </AppText>
        {!back ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={'关闭' + title}
            onPress={onClose}
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}
          >
            <SymbolView name="xmark" size={16} weight="semibold" tintColor={theme.colors.label} />
          </Pressable>
        ) : null}
      </View>
      <ScrollView
        style={styles.scroll}
        bounces={false}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          paddingHorizontal: inset,
          paddingBottom: theme.spacing.xl,
        }}
      >
        {children}
      </ScrollView>
      {footer ? (
        <View
          style={[
            styles.row,
            {
              paddingHorizontal: inset,
              paddingVertical: theme.spacing.md,
              gap: theme.spacing.md,
              borderTopWidth: theme.layout.hairline,
              borderTopColor: theme.colors.separator,
            },
          ]}
        >
          {footer}
        </View>
      ) : null}
    </>
  );
}

export function DiscoverAction({
  title,
  symbol,
  detail,
  selected,
  onPress,
  disabled = false,
}: {
  title: string;
  symbol?: SymbolName;
  detail?: string;
  selected?: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          minHeight: 52,
          gap: theme.spacing.md,
          borderBottomColor: theme.colors.separator,
          borderBottomWidth: theme.layout.hairline,
        },
        (disabled || pressed) && styles.pressed,
      ]}
    >
      {symbol ? <SymbolView name={symbol} size={18} tintColor={theme.colors.label} /> : null}
      <AppText variant="subheadline" color={selected ? 'accent' : 'label'} style={styles.flex}>
        {title}
      </AppText>
      {detail ? (
        <AppText variant="footnote" color="secondaryLabel" numberOfLines={1} style={styles.detail}>
          {detail}
        </AppText>
      ) : null}
      {selected === undefined ? (
        <SymbolView name="chevron.right" size={13} tintColor={theme.colors.secondaryLabel} />
      ) : selected ? (
        <SymbolView name="checkmark" size={16} weight="semibold" tintColor={theme.colors.accent} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute' },
  content: { flex: 1, width: '100%', alignSelf: 'center', paddingTop: 16 },
  scroll: { flex: 1, minHeight: 0 },
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1, minWidth: 0 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  detail: { maxWidth: '48%' },
  pressed: { opacity: 0.55 },
});
