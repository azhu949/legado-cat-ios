import * as Sharing from 'expo-sharing';
import { router } from 'expo-router';
import { Alert, Linking } from 'react-native';

import {
  APP_VERSION,
  checkForAppUpdate,
  downloadAppUpdate,
  getReleasePageUrl,
  markUpdateNotified,
} from '@/services/appUpdate';
import { getErrorMessage } from '@/utils/errors';

function openReleasePage(version?: string) {
  void Linking.openURL(getReleasePageUrl(version)).catch(() => {
    Alert.alert('无法打开发布页', '请检查网络或稍后重试。');
  });
}

function openUpdateNotes(version: string) {
  router.push({ pathname: '/about-update', params: { version } });
}

async function downloadAndShareUpdate(version: string) {
  try {
    const file = await downloadAppUpdate(version);
    if (!(await Sharing.isAvailableAsync())) {
      Alert.alert('IPA 已下载', '当前设备不支持系统分享，请前往 GitHub 发布页手动保存安装包。', [
        { text: '关闭', style: 'cancel' },
        { text: '前往发布页', onPress: () => openReleasePage(version) },
      ]);
      return;
    }

    await Sharing.shareAsync(file.uri, {
      dialogTitle: `保存 ReadFlow v${version} IPA`,
      mimeType: 'application/octet-stream',
    });
  } catch (error) {
    Alert.alert('下载 IPA 失败', getErrorMessage(error), [
      { text: '关闭', style: 'cancel' },
      { text: '前往发布页', onPress: () => openReleasePage(version) },
    ]);
  }
}

// 如果用户在启动检查期间主动检查，以手动操作的结果为准。
let lastCheck = 0;

export async function checkAndNotifyAppUpdate(
  trigger: 'startup' | 'manual',
  shouldCancel: () => boolean,
) {
  const check = ++lastCheck;
  const automatic = trigger === 'startup';
  const canNotify = () => check === lastCheck && !shouldCancel();
  try {
    const version = await checkForAppUpdate(automatic);
    if (!canNotify()) return;
    if (!version) {
      if (!automatic) Alert.alert('暂无新版本', `当前版本为 v${APP_VERSION}。`);
      return;
    }

    Alert.alert(
      `发现新版本 v${version}`,
      `当前版本为 v${APP_VERSION}。可以先查看更新日志，再下载 IPA 保存到“文件”，使用侧载工具安装。`,
      [
        { text: '关闭', style: 'cancel' },
        { text: '查看更新日志', onPress: () => openUpdateNotes(version) },
        { text: '下载 IPA', onPress: () => void downloadAndShareUpdate(version) },
        { text: '查看更新', onPress: () => openReleasePage(version) },
      ],
    );
    // 写入失败不影响已显示的提醒。
    void markUpdateNotified(version).catch(() => {});
  } catch (error) {
    if (!automatic && canNotify()) {
      Alert.alert('检查更新失败', getErrorMessage(error), [
        { text: '关闭', style: 'cancel' },
        { text: '前往发布页', onPress: openReleasePage },
      ]);
    }
  }
}
