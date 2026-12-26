import {
  ChevronRight,
  ChevronUp,
  LayoutGrid,
  Maximize2,
  SlidersHorizontal,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type { ReaderPanelColors } from '@/features/reader/components/ReaderSettingsControls';

interface ReaderPlaybackBarProps {
  colors: ReaderPanelColors;
  transport: ReactNode;
  stop: ReactNode;
  renderTools: () => ReactNode;
  children: ReactNode;
  speed: { label: string; value: string; control: ReactNode };
  settingsLabel: string;
  onOpenSettings: () => void;
  onOpenFullscreen?: () => void;
}

/** 第一行固定播放操作，第二行在模式信息、调速和阅读工具之间原位切换。 */
export function ReaderPlaybackBar({
  colors,
  transport,
  stop,
  renderTools,
  children,
  speed,
  settingsLabel,
  onOpenSettings,
  onOpenFullscreen,
}: ReaderPlaybackBarProps) {
  const [panel, setPanel] = useState<'info' | 'speed' | 'tools'>('info');
  const toolsOpen = panel === 'tools';
  const ToolsIcon = toolsOpen ? ChevronUp : LayoutGrid;

  return (
    <View>
      <View style={[styles.row, styles.controls]}>
        <View style={styles.side}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={toolsOpen ? '收起阅读工具' : '展开阅读工具'}
            accessibilityState={{ expanded: toolsOpen }}
            onPress={() => setPanel(toolsOpen ? 'info' : 'tools')}
            style={({ pressed }) => [styles.action, styles.tools, pressed && styles.pressed]}
          >
            <ToolsIcon size={15} color={colors.text} />
            <AppText
              variant="footnote"
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={{ color: colors.text }}
            >
              {toolsOpen ? '收起' : '工具'}
            </AppText>
          </Pressable>
        </View>
        {transport}
        <View style={[styles.side, styles.end]}>{stop}</View>
      </View>

      {toolsOpen ? (
        renderTools()
      ) : (
        <View style={[styles.row, styles.options]}>
          {panel === 'speed' ? (
            <>
              {speed.control}
              <Pressable
                accessibilityRole="button"
                onPress={() => setPanel('info')}
                style={({ pressed }) => [styles.action, pressed && styles.pressed]}
              >
                <AppText variant="footnote" style={{ color: colors.text, fontWeight: '600' }}>
                  完成
                </AppText>
              </Pressable>
            </>
          ) : (
            <>
              <View style={styles.status}>{children}</View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={speed.label}
                onPress={() => setPanel('speed')}
                style={({ pressed }) => [styles.action, pressed && styles.pressed]}
              >
                <View style={[styles.speed, { backgroundColor: colors.control }]}>
                  <AppText
                    variant="footnote"
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.15}
                    style={[styles.value, { color: colors.text }]}
                  >
                    {speed.value}
                  </AppText>
                  <ChevronRight size={12} color={colors.text} />
                </View>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={settingsLabel}
                onPress={onOpenSettings}
                style={({ pressed }) => [styles.action, pressed && styles.pressed]}
              >
                <SlidersHorizontal size={18} color={colors.text} />
              </Pressable>
              {onOpenFullscreen ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="打开全屏听书"
                  onPress={onOpenFullscreen}
                  style={({ pressed }) => [
                    styles.action,
                    styles.fullscreen,
                    pressed && styles.pressed,
                  ]}
                >
                  <Maximize2 size={15} color={colors.text} />
                  <AppText
                    variant="footnote"
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.15}
                    style={{ color: colors.text }}
                  >
                    全屏
                  </AppText>
                </Pressable>
              ) : null}
            </>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: 504,
    alignSelf: 'center',
    paddingHorizontal: 12,
  },
  controls: { paddingTop: 4 },
  side: { flex: 1, alignItems: 'flex-start' },
  end: { alignItems: 'flex-end' },
  tools: { flexDirection: 'row', gap: 5, minWidth: 48 },
  fullscreen: { flexDirection: 'row', gap: 5, paddingHorizontal: 3 },
  action: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  // 与常用工具行等高，切换时章节进度和播放键都留在原位。
  options: { minHeight: 64 },
  status: { flex: 1, minWidth: 0, paddingLeft: 4, paddingRight: 6, gap: 2 },
  speed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 9,
    minHeight: 30,
    borderRadius: 16,
  },
  value: { fontWeight: '600', fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.55 },
});
