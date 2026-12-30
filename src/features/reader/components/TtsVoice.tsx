import { Image } from 'expo-image';
import { AudioLines, Check, ChevronRight, Play, Square } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type { SpeechEngine } from '@/stores/readerSettingsStore';
import { darkenReaderColor, withReaderColorAlpha } from '@/theme';
import type { ReaderPanelColors } from './ReaderSettingsControls';

// 头像按 4 × 4 排列，使用稳定的服务音色 ID，调整列表顺序不改变头像。
const PORTRAITS: Record<string, number> = {
  'zh-CN-XiaoxiaoNeural': 0,
  'zh-CN-XiaoyiNeural': 1,
  'zh-CN-YunxiNeural': 2,
  'zh-CN-YunjianNeural': 3,
  'zh-CN-YunyangNeural': 4,
  冰糖: 5,
  茉莉: 6,
  苏打: 7,
  白桦: 8,
  Mia: 9,
  Chloe: 10,
  Milo: 11,
  Dean: 12,
  system: 14,
  liMu: 15,
};

export interface VoiceInfo {
  name: string;
  detail: string;
  portrait?: number;
}

export function voiceInfo(engine: SpeechEngine, id: string, label: string): VoiceInfo {
  if (engine === 'http') return { name: label, detail: 'HTTP 接口' };
  if (engine === 'system') {
    return {
      name: id ? 'Li-mu' : '系统默认',
      detail: '系统语音',
      portrait: id ? PORTRAITS.liMu : PORTRAITS.system,
    };
  }
  const [name, detail] = label.replace(/）$/, '').split('（');
  return { name, detail: detail ?? '', portrait: PORTRAITS[id] };
}

const WAVE = [5, 10, 16, 9, 21, 28, 14, 8, 18, 24, 13, 7, 15, 10, 5];

function Portrait({ voice, colors }: { voice: VoiceInfo; colors: ReaderPanelColors }) {
  const tile = voice.portrait;
  // 每边略裁掉几个像素，避免缩放时带入相邻格子的颜色。
  const size = 48;
  return (
    <View style={[styles.avatar, { backgroundColor: colors.group }]} pointerEvents="none">
      {tile === undefined ? (
        <AudioLines color={colors.accent} size={23} />
      ) : (
        <Image
          source={require('../../../../assets/images/voice-portraits.webp')}
          accessible={false}
          style={{
            position: 'absolute',
            width: 4 * size,
            height: 4 * size,
            left: -2 - (tile % 4) * size,
            top: -2 - Math.floor(tile / 4) * size,
          }}
        />
      )}
    </View>
  );
}

interface VoiceProps {
  voice: VoiceInfo;
  colors: ReaderPanelColors;
  onPress: () => void;
}

export function TtsVoiceEntry({
  voice,
  colors,
  onPress,
  disabled,
  compact,
}: VoiceProps & { disabled: boolean; compact: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityLabel={['朗读音色', voice.name, voice.detail].filter(Boolean).join('，')}
      style={({ pressed }) => [
        styles.entry,
        { backgroundColor: colors.highlight, paddingVertical: compact ? 6 : 12 },
        (pressed || disabled) && styles.dim,
      ]}
    >
      <Portrait voice={voice} colors={colors} />
      <View style={styles.copy}>
        <AppText variant="caption1" style={{ color: colors.secondary }}>
          朗读音色
        </AppText>
        <View style={styles.line}>
          <AppText
            variant="headline"
            numberOfLines={1}
            style={[styles.name, { color: colors.text }]}
          >
            {voice.name}
          </AppText>
          {voice.detail ? (
            <AppText
              variant="footnote"
              numberOfLines={1}
              style={[styles.detail, { color: colors.secondary }]}
            >
              {voice.detail}
            </AppText>
          ) : null}
        </View>
      </View>
      {!compact ? (
        <View style={styles.wave} accessible={false}>
          {WAVE.map((height, index) => (
            <View key={index} style={[styles.bar, { height, backgroundColor: colors.accent }]} />
          ))}
        </View>
      ) : null}
      <ChevronRight size={17} color={colors.secondary} />
    </Pressable>
  );
}

interface RowProps extends VoiceProps {
  selected: boolean;
  separator: boolean;
  status?: 'loading' | 'playing';
  onPreview: () => void;
  disabled: boolean;
  previewDisabled: boolean;
}

export function TtsVoiceRow({
  voice,
  colors,
  onPress,
  selected,
  separator,
  status,
  onPreview,
  disabled,
  previewDisabled,
}: RowProps) {
  const activeColor = colors.dark ? colors.accent : darkenReaderColor(colors.accent, 0.2);
  const iconColor = selected || status ? colors.accent : colors.text;
  const action = status === 'loading' ? '取消试听' : status === 'playing' ? '停止试听' : '试听';

  return (
    <View style={[styles.row, selected && { backgroundColor: colors.highlight }]}>
      {separator ? <View style={[styles.rule, { backgroundColor: colors.separator }]} /> : null}
      <Pressable
        accessibilityRole="radio"
        accessibilityLabel={[voice.name, voice.detail].filter(Boolean).join('，')}
        accessibilityState={{ checked: selected, disabled }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [styles.choice, (pressed || disabled) && styles.dim]}
      >
        <Portrait voice={voice} colors={colors} />
        <View style={styles.copy}>
          <View style={styles.line}>
            <AppText
              variant="headline"
              numberOfLines={2}
              style={[styles.name, { color: selected ? activeColor : colors.text }]}
            >
              {voice.name}
            </AppText>
            {selected ? <Check size={17} strokeWidth={2.6} color={colors.accent} /> : null}
          </View>
          <AppText variant="footnote" style={{ color: colors.secondary }}>
            {voice.detail}
          </AppText>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={action + voice.name}
        accessibilityState={{ busy: status === 'loading', disabled: previewDisabled }}
        disabled={previewDisabled}
        onPress={onPreview}
        style={({ pressed }) => [styles.listen, (pressed || previewDisabled) && styles.dim]}
      >
        <View
          style={[
            styles.circle,
            { borderColor: selected || status ? iconColor : withReaderColorAlpha(iconColor, 0.34) },
          ]}
        >
          {status === 'loading' ? (
            <ActivityIndicator size="small" color={iconColor} />
          ) : status === 'playing' ? (
            <Square size={12} color={iconColor} fill={iconColor} />
          ) : (
            <Play size={14} color={iconColor} fill={iconColor} style={styles.play} />
          )}
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 13,
    borderRadius: 18,
  },
  copy: { flex: 1, gap: 2 },
  line: { flexDirection: 'row', gap: 7, alignItems: 'center' },
  name: { flexShrink: 1 },
  detail: { flexShrink: 2 },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  bar: { width: 2, borderRadius: 1 },
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, paddingRight: 6 },
  rule: { position: 'absolute', top: 0, left: 68, right: 12, height: StyleSheet.hairlineWidth },
  choice: {
    flexDirection: 'row',
    flex: 1,
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 14,
  },
  listen: { width: 46, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  circle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  play: { marginLeft: 2 },
  dim: { opacity: 0.45 },
});
