import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { SPEECH_RATE_RANGE } from '@/stores/readerSettingsStore';
import type { ReaderPalette } from '@/theme';

import { AUDIO_PLAYBACK_RATES } from './ChapterAudioBar';
import {
  SettingsGroup,
  SettingsSliderRow,
  useReaderPanelColors,
  useSliderDraft,
  type ReaderPanelColors,
} from './ReaderSettingsControls';
import { ReaderSettingsSheet, useReaderSettingsPages } from './ReaderSettingsSheet';

const presets = [0.75, ...AUDIO_PLAYBACK_RATES];

interface RateProps {
  rate: number;
  onRateChange: (rate: number) => void;
}

/** 拖动只更新显示，松手再调整音频或重读当前段。 */
export function ListeningRateRow({
  colors,
  rate,
  onRateChange,
  showPresets = false,
}: RateProps & { colors: ReaderPanelColors; showPresets?: boolean }) {
  const [draft, preview, commit] = useSliderDraft(rate, onRateChange);
  return (
    <>
      <SettingsSliderRow
        colors={colors}
        label="播放倍速"
        value={draft}
        valueText={draft + '×'}
        {...SPEECH_RATE_RANGE}
        onPreview={preview}
        onCommit={commit}
      />
      {showPresets ? (
        <View style={styles.presets}>
          {presets.map((value) => {
            const selected = draft === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityLabel={value + ' 倍'}
                accessibilityState={{ selected }}
                onPress={() => commit(value)}
                style={({ pressed }) => [
                  styles.preset,
                  { backgroundColor: selected ? colors.raised : colors.control },
                  pressed && styles.pressed,
                ]}
              >
                <AppText
                  variant="subheadline"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  maxFontSizeMultiplier={1.3}
                  style={{
                    color: selected ? colors.accent : colors.text,
                    fontWeight: selected ? '700' : '400',
                  }}
                >
                  {value}×
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </>
  );
}

export function ListeningRateSheet({
  palette,
  rate,
  onRateChange,
  onDismiss,
}: RateProps & { palette: ReaderPalette; onDismiss: () => void }) {
  const colors = useReaderPanelColors(palette, 'tts');
  const [visible, setVisible] = useState(true);
  const { navigation } = useReaderSettingsPages(visible, 'rate');

  return (
    <ReaderSettingsSheet
      presentation="native"
      visible={visible}
      palette={palette}
      colors={colors}
      title="倍速"
      closeLabel="关闭倍速设置"
      compactHeight={248}
      pageKey="rate"
      layout="sections"
      navigation={navigation}
      onClose={() => setVisible(false)}
      onDismiss={onDismiss}
    >
      <SettingsGroup colors={colors}>
        <ListeningRateRow colors={colors} rate={rate} onRateChange={onRateChange} showPresets />
      </SettingsGroup>
    </ReaderSettingsSheet>
  );
}

const styles = StyleSheet.create({
  presets: { flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingBottom: 12 },
  preset: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.55 },
});
