import type { ReactNode } from 'react';
import { Modal, StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { layout } from '@/theme';

interface ReaderCatalogSheetProps {
  visible: boolean;
  backgroundColor: string;
  dismissDisabled?: boolean;
  onDismissAttempt?: () => void;
  onClose: () => void;
  onDismiss?: () => void;
  children: ReactNode;
}

/** 让 UIKit 直接承载列表，滚动时不经过 SwiftUI 与 RN 之间的尺寸同步。 */
export function ReaderCatalogSheet({
  visible,
  backgroundColor,
  dismissDisabled = false,
  onDismissAttempt,
  onClose,
  onDismiss,
  children,
}: ReaderCatalogSheetProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      allowSwipeDismissal={!dismissDisabled}
      onRequestClose={() => {
        // iOS 在禁止下滑时也会通知一次关闭尝试，不能因此丢弃编辑草稿。
        if (!visible) return;
        if (dismissDisabled) onDismissAttempt?.();
        else onClose();
      }}
      onDismiss={onDismiss}
    >
      <SafeAreaProvider style={{ backgroundColor }}>
        <SafeAreaView style={styles.content}>{children}</SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' },
});
