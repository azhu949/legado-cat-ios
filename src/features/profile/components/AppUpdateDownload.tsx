import { StyleSheet, View } from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Spinner } from '@/components/ui/Spinner';
import { useAppTheme } from '@/theme';
import { formatFileSize } from '@/utils/format';
import { useUpdateDownload } from '../appUpdateAlerts';

export function AppUpdateDownload() {
  const theme = useAppTheme();
  const download = useUpdateDownload((state) => state.download);
  if (!download) return null;

  const { version, progress, cancel } = download;
  const sharing = progress.stage === 'sharing';
  const transfer = 'bytesWritten' in progress ? progress : null;
  const ratio =
    transfer && transfer.totalBytes > 0
      ? Math.min(1, transfer.bytesWritten / transfer.totalBytes)
      : null;
  const status = {
    direct: '正在连接 GitHub…',
    checksum: '直连失败，正在向 GitHub 获取校验信息…',
    fallback: '正在连接备用下载地址…',
    verifying: '正在校验 IPA 完整性…',
    sharing: '下载完成，正在打开系统分享面板…',
  }[progress.stage];
  let detail = status;
  if (transfer && (transfer.bytesWritten > 0 || ratio !== null)) {
    const size = formatFileSize(transfer.bytesWritten);
    detail =
      ratio === null
        ? `已下载 ${size}`
        : `${Math.floor(ratio * 100)}% · ${size} / ${formatFileSize(transfer.totalBytes)}`;
  }

  const content = (
    <View
      accessibilityViewIsModal
      style={[
        styles.backdrop,
        { backgroundColor: theme.colors.overlay, padding: theme.spacing.xxl },
      ]}
    >
      <Card style={{ width: '100%', maxWidth: 360, gap: theme.spacing.lg }}>
        <AppText variant="headline" accessibilityRole="header">
          {`ReadFlow v${version} IPA`}
        </AppText>
        {ratio !== null ? <ProgressBar ratio={ratio} /> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          {ratio === null ? <Spinner size="small" /> : null}
          <AppText variant="subheadline" color="secondaryLabel" style={{ flex: 1 }}>
            {detail}
          </AppText>
        </View>
        {!sharing ? (
          <AppButton label="取消下载" variant="secondary" fullWidth onPress={cancel} />
        ) : null}
      </Card>
    </View>
  );

  // 下载时覆盖已打开的原生弹窗。分享时将提示放回根布局，避免挡住系统分享面板。
  return sharing ? content : <FullWindowOverlay>{content}</FullWindowOverlay>;
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
