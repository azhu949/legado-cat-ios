import { BottomSheet, Group, Host, RNHostView } from '@expo/ui/swift-ui';
import {
  preferredColorScheme,
  presentationBackground,
  presentationDetents,
  presentationDragIndicator,
} from '@expo/ui/swift-ui/modifiers';
import { X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import {
  SPEECH_ENGINE_LABELS,
  SPEECH_ENGINE_ORDER,
  type SpeechEngine,
} from '@/stores/readerSettingsStore';
import { darkenReaderColor, type ReaderPalette } from '@/theme';
import { ReaderSegmentedControl, type ReaderPanelColors } from './ReaderSettingsControls';

interface SheetProps {
  visible: boolean;
  palette: ReaderPalette;
  colors: ReaderPanelColors;
  engine: SpeechEngine;
  switching: boolean;
  onEngineChange: (next: SpeechEngine) => void;
  onClose: () => void;
  onDismiss: () => void;
  children: ReactNode;
}

const SHORT_LABELS = { system: '系统', edge: 'Edge', mimo: 'MiMo', http: 'HTTP' };

/** 拖动、停靠和关闭由 SwiftUI 处理。RNHostView 跟随弹层高度，列表独立滚动。 */
export function TtsVoiceSheet({
  visible,
  palette,
  colors,
  engine,
  switching,
  onEngineChange,
  onClose,
  onDismiss,
  children,
}: SheetProps) {
  const { width, fontScale } = useWindowDimensions();
  const scheme = colors.dark ? 'dark' : 'light';
  const labels = width < 330 * fontScale ? SHORT_LABELS : SPEECH_ENGINE_LABELS;
  const options = SPEECH_ENGINE_ORDER.map((value) => ({ value, label: labels[value] }));

  return (
    <Host style={styles.host} pointerEvents="none" colorScheme={scheme} seedColor={colors.accent}>
      <BottomSheet
        isPresented={visible}
        onIsPresentedChange={(open) => {
          if (!open) onClose();
        }}
        onDismiss={onDismiss}
      >
        <Group
          modifiers={[
            preferredColorScheme(scheme),
            presentationBackground(palette.background),
            presentationDetents([{ fraction: 0.73 }, 'large']),
            presentationDragIndicator('visible'),
          ]}
        >
          <RNHostView>
            <View style={[styles.sheet, { backgroundColor: palette.background }]}>
              <View style={styles.header}>
                <AppText variant="title3" accessibilityRole="header" style={{ color: colors.text }}>
                  朗读音色
                </AppText>
                <Pressable
                  onPress={onClose}
                  accessibilityRole="button"
                  accessibilityLabel="关闭朗读音色"
                  style={({ pressed }) => [styles.close, pressed && styles.pressed]}
                >
                  <X size={22} color={colors.text} />
                </Pressable>
              </View>
              <ReaderSegmentedControl
                colors={{
                  ...colors,
                  text: colors.dark ? colors.accent : darkenReaderColor(colors.accent, 0.2),
                }}
                options={options}
                value={engine}
                disabled={switching}
                onChange={onEngineChange}
                accessibilityLabel="朗读引擎"
                style={styles.engines}
              />
              <ScrollView key={engine} style={styles.list} contentContainerStyle={styles.content}>
                {children}
              </ScrollView>
            </View>
          </RNHostView>
        </Group>
      </BottomSheet>
    </Host>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute' },
  sheet: { flex: 1, width: '100%', maxWidth: 620, alignSelf: 'center', paddingTop: 18 },
  header: {
    flexDirection: 'row',
    paddingLeft: 22,
    paddingRight: 10,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.45 },
  engines: { marginHorizontal: 18, marginTop: 10, marginBottom: 14 },
  list: { flex: 1 },
  content: { gap: 14, paddingHorizontal: 16, paddingBottom: 14 },
});
