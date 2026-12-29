import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { Alert, Linking } from 'react-native';
import { create } from 'zustand';

import {
  APP_VERSION,
  checkForAppUpdate,
  downloadAppUpdate,
  getReleasePageUrl,
  markUpdateNotified,
  type AppUpdateProgress,
} from '@/services/appUpdate';
import { getErrorMessage } from '@/utils/errors';

interface UpdateNavigation {
  getCurrentRoute(): { key: string; name: string } | undefined;
  addListener(event: 'state', listener: () => void): () => void;
}

interface UpdateDownload {
  version: string;
  progress: AppUpdateProgress | { stage: 'sharing' };
  cancel: () => void;
}

export const useUpdateDownload = create<{ download: UpdateDownload | null }>(() => ({
  download: null,
}));

function openReleasePage(version?: string) {
  void Linking.openURL(getReleasePageUrl(version)).catch(() => {
    Alert.alert('无法打开发布页', '请检查网络或稍后重试。');
  });
}

function openUpdateNotes(version: string, navigation: UpdateNavigation) {
  // 只跟踪本次从弹窗进入的日志页，返回时沿用原版本，不重复检查或记录提醒。
  const origin = navigation.getCurrentRoute()?.key;
  const check = lastCheck;
  let notesKey: string | undefined;
  const unsubscribe = navigation.addListener('state', () => {
    const route = navigation.getCurrentRoute();
    if (!route || route.key === notesKey) return;
    if (!notesKey) {
      if (route.key === origin) return;
      if (route.name === 'about-update') {
        notesKey = route.key;
        return;
      }
    }
    unsubscribe();
    if (route.key === origin && check === lastCheck) showUpdateAlert(version, navigation);
  });
  router.push({ pathname: '/about-update', params: { version } });
}

async function downloadAndShareUpdate(version: string) {
  if (useUpdateDownload.getState().download) return;
  const controller = new AbortController();
  const { signal } = controller;
  let downloaded = false;
  const cancel = () => {
    if (downloaded || useUpdateDownload.getState().download?.cancel !== cancel) return;
    controller.abort();
    useUpdateDownload.setState({ download: null });
  };
  const report = (progress: UpdateDownload['progress']) => {
    if (!signal.aborted) useUpdateDownload.setState({ download: { version, progress, cancel } });
  };
  try {
    const file = await downloadAppUpdate(version, report, signal);
    if (signal.aborted) return;
    downloaded = true;
    report({ stage: 'sharing' });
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
    if (signal.aborted) return;
    Alert.alert(downloaded ? 'IPA 已下载，无法分享' : '下载 IPA 失败', getErrorMessage(error), [
      { text: '关闭', style: 'cancel' },
      ...(!downloaded
        ? [{ text: '重试', onPress: () => void downloadAndShareUpdate(version) }]
        : []),
      { text: '前往发布页', onPress: () => openReleasePage(version) },
    ]);
  } finally {
    if (!signal.aborted) useUpdateDownload.setState({ download: null });
  }
}

function showUpdateAlert(version: string, navigation: UpdateNavigation) {
  Alert.alert(
    `发现新版本 v${version}`,
    `当前版本为 v${APP_VERSION}。可以先查看更新日志，再下载 IPA 保存到“文件”，使用侧载工具安装。`,
    [
      { text: '关闭', style: 'cancel' },
      { text: '查看更新日志', onPress: () => openUpdateNotes(version, navigation) },
      { text: '下载 IPA', onPress: () => void downloadAndShareUpdate(version) },
      { text: '查看更新', onPress: () => openReleasePage(version) },
    ],
  );
}

// 如果用户在启动检查期间主动检查，以手动操作的结果为准。
let lastCheck = 0;

export async function checkAndNotifyAppUpdate(
  trigger: 'startup' | 'manual',
  shouldCancel: () => boolean,
  navigation: UpdateNavigation,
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

    showUpdateAlert(version, navigation);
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
