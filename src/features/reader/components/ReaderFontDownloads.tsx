import { Alert } from 'react-native';

import { READER_FONT_CATALOG, type CatalogFont } from '@/services/readerFontDownloads';
import { useReaderSettingsStore } from '@/stores/readerSettingsStore';
import {
  PanelIconButton,
  SettingsGroup,
  SettingsRow,
  type ReaderPanelColors,
} from './ReaderSettingsControls';

export function ReaderFontDownloads({ colors }: { colors: ReaderPanelColors }) {
  const selected = useReaderSettingsStore((state) => state.fontFamily);
  const local = useReaderSettingsStore((state) => state.downloadedFonts);
  const task = useReaderSettingsStore((state) => state.fontDownload);
  const failed = useReaderSettingsStore((state) => state.failedFontId);
  const start = useReaderSettingsStore((state) => state.startFontDownload);
  const remove = useReaderSettingsStore((state) => state.removeDownloadedFont);
  const select = useReaderSettingsStore((state) => state.setFontFamily);

  const confirmRemoval = (font: CatalogFont) => {
    const message = selected === font.id ? '将切换到系统字体。' : '';
    Alert.alert(`删除「${font.name}」？`, `${message}以后可以重新下载。`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          try {
            remove(font);
          } catch {
            Alert.alert('删除字体失败', '请稍后重试。');
          }
        },
      },
    ]);
  };

  return (
    <SettingsGroup
      colors={colors}
      header="免费字体"
      footer={failed ? '下载失败，请检查网络和可用空间后重试。' : '下载后点选使用，可离线阅读。'}
    >
      {READER_FONT_CATALOG.map((font) => {
        if (local.some((item) => item.id === font.id)) {
          return (
            <SettingsRow
              key={font.id}
              colors={colors}
              label={font.name}
              checked={selected === font.id}
              value="已下载"
              onPress={() => select(font.id)}
              accessory={
                <PanelIconButton
                  symbol="trash"
                  color={colors.secondary}
                  label={`删除字体 ${font.name}`}
                  onPress={() => confirmRemoval(font)}
                />
              }
            />
          );
        }

        if (task?.id === font.id) {
          const verifying = task.percent === 100;
          return (
            <SettingsRow
              key={font.id}
              colors={colors}
              label={font.name}
              value={verifying ? '正在校验' : `${task.percent}% · 取消`}
              onPress={verifying ? undefined : task.cancel}
            />
          );
        }

        const action = failed === font.id ? '重试' : '下载';
        return (
          <SettingsRow
            key={font.id}
            colors={colors}
            label={font.name}
            value={`${action} ${(font.bytes / 1_000_000).toFixed(1)} MB`}
            disabled={task !== null}
            onPress={() => void start(font)}
          />
        );
      })}
    </SettingsGroup>
  );
}
