import { Alert, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { READER_FONT_CATALOG, type CatalogFont } from '@/services/readerFontDownloads';
import { getActiveReaderFont, useReaderSettingsStore } from '@/stores/readerSettingsStore';
import { spacing } from '@/theme';
import { ReaderFontOption } from './ReaderFontOption';
import type { ReaderPanelColors } from './ReaderSettingsControls';

export function ReaderFontDownloads({ colors }: { colors: ReaderPanelColors }) {
  const selected = useReaderSettingsStore(getActiveReaderFont)?.id;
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
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {READER_FONT_CATALOG.map((font) => {
          const installed = local.some((item) => item.id === font.id);
          const progress = task?.id === font.id ? task : null;
          const verifying = progress?.percent === 100;
          const retry = failed === font.id;
          const size = `${(font.bytes / 1_000_000).toFixed(1)} MB`;
          const shared = { colors, name: font.name, catalogId: font.id };

          if (installed) {
            return (
              <ReaderFontOption
                key={font.id}
                {...shared}
                selected={selected === font.id}
                detail="已下载"
                onPress={() => select(font.id)}
                onRemove={() => confirmRemoval(font)}
              />
            );
          }

          if (progress) {
            return (
              <ReaderFontOption
                key={font.id}
                {...shared}
                action={verifying ? 'verify' : 'cancel'}
                detail={verifying ? '正在校验' : `${progress.percent}%`}
                disabled={verifying}
                onPress={verifying ? undefined : progress.cancel}
              />
            );
          }

          return (
            <ReaderFontOption
              key={font.id}
              {...shared}
              action={retry ? 'retry' : 'download'}
              detail={retry ? '重试' : size}
              disabled={task !== null}
              onPress={() => void start(font)}
            />
          );
        })}
      </View>
      {failed ? (
        <AppText variant="footnote" accessibilityRole="alert" style={{ color: colors.secondary }}>
          下载失败，请检查网络和可用空间后重试。
        </AppText>
      ) : null}
    </View>
  );
}
