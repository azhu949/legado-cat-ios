import { SymbolView } from 'expo-symbols';
import { Alert, type AlertButton } from 'react-native';

import {
  isReaderSectionDefault,
  READER_THEME_LABELS,
  useReaderSettingsStore,
  type ReaderSettingsSection,
} from '@/stores/readerSettingsStore';
import type { ReaderPalette } from '@/theme/readerTheme';

import { SettingsGroup, SettingsRow, useReaderPanelColors } from './ReaderSettingsControls';

const defaultTheme = READER_THEME_LABELS[useReaderSettingsStore.getInitialState().theme];
const RESET_OPTIONS = {
  spacing: ['间距', '将恢复默认行距、段距、字距和页边距。'],
  paragraph: ['段落设置', '将恢复默认首行缩进、对齐方式和中文排版优化设置。'],
  title: ['标题样式', '将恢复默认标题字号和字重。'],
  image: ['图片样式', '图片将跟随书源显示，当前翻页方式保持不变。'],
  theme: [
    '主题',
    `阅读主题将设为「${defaultTheme}」，并关闭「跟随系统外观」。自定义主题和背景图会保留。`,
  ],
  page: ['页面显示', '将恢复页眉、页脚、状态栏和底部横条的默认显示设置。'],
  screen: ['屏幕设置', '将恢复默认护眼强度和屏幕方向。'],
  turn: ['翻页设置', '将恢复翻页动画、震动、音效和音量键翻页的默认设置。自动阅读设置会保留。'],
  gesture: ['手势设置', '将恢复默认点击区域、双击动作、长按动作和滑动翻页阈值。'],
  swipe: ['滑动翻页设置', '将恢复默认位移阈值和速度阈值。'],
  top: ['顶栏与菜单', '将恢复按钮的显示状态和排列顺序。'],
  bottom: ['底栏', '将恢复按钮的显示状态和排列顺序。'],
} satisfies Record<ReaderSettingsSection, [string, string]>;

export function ReaderSectionReset({
  palette,
  section,
}: {
  palette: ReaderPalette;
  section: ReaderSettingsSection;
}) {
  // 滑动翻页等子页也沿用分区面板经过对比度校正的配色。
  const colors = useReaderPanelColors(palette, 'tts');
  const [name, message] = RESET_OPTIONS[section];
  const toolbar = section === 'top' || section === 'bottom';
  const isDefault = useReaderSettingsStore((state) => isReaderSectionDefault(state, section));
  const otherBarChanged = useReaderSettingsStore(
    (state) => toolbar && !isReaderSectionDefault(state, section === 'top' ? 'bottom' : 'top'),
  );
  const atDefault = isDefault && !otherBarChanged;
  const label = otherBarChanged ? '恢复工具栏默认设置' : `恢复默认${name}`;

  const confirm = () => {
    const { resetSection, resetToolbarLayout } = useReaderSettingsStore.getState();
    const buttons: AlertButton[] = [{ text: '取消', style: 'cancel' }];
    let detail = message;
    if (!isDefault) {
      buttons.push({
        text: otherBarChanged ? `仅恢复${name}` : '恢复默认',
        onPress: () => resetSection(section),
      });
    }
    if (otherBarChanged) {
      const note = isDefault ? `${name}已是默认设置。` : '';
      detail = `${note}恢复全部工具栏会重置顶栏、更多菜单和底栏的按钮及顺序。`;
      buttons.push({ text: '恢复全部工具栏', onPress: resetToolbarLayout });
    }
    Alert.alert(`${label}？`, detail, buttons);
  };

  return (
    <SettingsGroup colors={colors}>
      <SettingsRow
        colors={colors}
        label={atDefault ? '已是默认设置' : label}
        leading={
          <SymbolView
            name={atDefault ? 'checkmark' : 'arrow.counterclockwise'}
            size={16}
            weight="semibold"
            tintColor={colors.accent}
          />
        }
        onPress={atDefault ? undefined : confirm}
      />
    </SettingsGroup>
  );
}
