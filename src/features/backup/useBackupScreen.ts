import * as DocumentPicker from 'expo-document-picker';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useCallback, useRef, useState } from 'react';
import { Alert } from 'react-native';

import {
  createBackupFile,
  deleteBackupFile,
  listBackupFiles,
  readBackupFile,
  restoreBackupBytes,
  type LocalBackupFile,
  type RestoreResult,
} from '@/services/backup';
import { exportBookListFile, type BookListItem } from '@/services/bookList';
import { clearCachedChapterCacheLimit, loadChapterCacheLimit } from '@/services/chapterCacheLimit';
import { clearCachedNetworkSettings, loadNetworkSettings } from '@/services/networkSettings';
import {
  cancelPendingPreferenceSaves,
  loadBookshelfPreferences,
  loadReaderSettings,
} from '@/services/preferences';
import { clearRssArticleVariablesCache } from '@/services/rssSession';
import { clearSessionMemory } from '@/services/sourceSession';
import {
  clearCachedStartupSettings,
  loadStartupSettings,
  resolveStartupShelfSortKey,
} from '@/services/startupSettings';
import {
  WEBDAV_DEFAULT_DIRECTORY,
  WEBDAV_LEGACY_DIRECTORY,
  downloadWebDavBackup,
  isWebDavConfigured,
  listWebDavBackups,
  loadWebDavConfig,
  uploadBackupToWebDav,
  type WebDavBackupEntry,
} from '@/services/webdav';
import { BOOKSHELF_GROUP_ALL, useBookshelfStore } from '@/stores/bookshelfStore';
import { useBookshelfUpdateStore } from '@/stores/bookshelfUpdateStore';
import { useDictRulesStore } from '@/stores/dictRulesStore';
import { useHighlightTagRulesStore } from '@/stores/highlightTagRulesStore';
import { useNetworkSettingsStore } from '@/stores/networkSettingsStore';
import { useReaderSettingsStore } from '@/stores/readerSettingsStore';
import { useReplaceRulesStore } from '@/stores/replaceRulesStore';
import { useRssSourcesStore } from '@/stores/rssSourcesStore';
import { hydrateThemeMode } from '@/stores/themeStore';
import { useTxtTocRulesStore } from '@/stores/txtTocRulesStore';
import { getErrorMessage } from '@/utils/errors';
import { useBookListImport } from './useBookListImport';

type BusyState = 'backup' | 'restore' | 'upload' | 'webdav-list' | 'export-list' | null;

const RESTORE_NOTICE =
  '恢复前会自动备份当前数据。备份中包含的在线书、RSS 书、书源、规则、订阅和设置将覆盖对应数据。本地 TXT / EPUB 书籍与原文件会保留。';

export function formatSize(size: number | null): string {
  if (size === null) {
    return '';
  }

  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatBackupTime(
  fileName: string,
  precision: 'minute' | 'second' = 'second',
): string {
  const match = /^readflow-backup-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})(?:-\d+)?\.zip$/.exec(
    fileName,
  );

  if (!match) {
    return fileName;
  }

  const minute = `${match[1]}-${match[2]}-${match[3]} ${match[4]}:${match[5]}`;
  return precision === 'minute' ? minute : `${minute}:${match[6]}`;
}

function formatRestoreResult(result: RestoreResult, safetyFileName: string): string {
  const lines = [
    `书架：新增 ${result.booksCreated} 本，更新 ${result.booksUpdated} 本`,
    result.localBooksSkipped > 0
      ? `本地书：跳过备份里的 ${result.localBooksSkipped} 条记录（原文件需另行导入）`
      : '',
    `书源：${result.sources} 个`,
    `书架分组：${result.groups} 个`,
    `书签：${result.bookmarks} 条`,
    `阅读记录：${result.readRecords} 条`,
    `替换规则：${result.replaceRules} 条`,
    `TXT 目录规则：${result.txtTocRules} 条`,
    `词典规则：${result.dictRules} 条`,
    `高亮标签规则：${result.highlightTagRules} 条`,
    `订阅源：${result.rssSources} 个`,
    `文章收藏：${result.rssFavorites} 篇`,
    `划线：${result.highlights} 条`,
    `设置项：${result.settings} 项`,
    '',
    `恢复前已自动备份：${safetyFileName}`,
    '阅读设置、主题、书架偏好与网络设置已随恢复同步。',
  ];

  if (result.warnings.length > 0) {
    lines.push('', '未完成的部分：', ...result.warnings);
  }

  return lines.join('\n');
}

async function refreshRuleStores(): Promise<void> {
  await cancelPendingPreferenceSaves();
  // 网络设置与正文缓存上限以内存副本参与请求与写入，恢复后必须丢弃，否则新配置要等重启才生效
  clearCachedNetworkSettings();
  clearCachedChapterCacheLimit();
  clearCachedStartupSettings();
  clearRssArticleVariablesCache();
  clearSessionMemory();
  useBookshelfUpdateStore.setState({ mergedBooks: new Map(), relocatedUrls: new Map() });
  useReplaceRulesStore.setState({ loaded: false });
  useTxtTocRulesStore.setState({ loaded: false });
  useDictRulesStore.setState({ loaded: false });
  useHighlightTagRulesStore.setState({ loaded: false });
  useRssSourcesStore.setState({ loaded: false });
  useNetworkSettingsStore.setState({ loaded: false });

  const [readerSettings, shelfPreferences, networkSettings, startupSettings] = await Promise.all([
    loadReaderSettings(),
    loadBookshelfPreferences(),
    loadNetworkSettings(),
    loadStartupSettings(),
    loadChapterCacheLimit(),
    hydrateThemeMode(),
  ]);

  await Promise.all([
    useReplaceRulesStore.getState().load(),
    useTxtTocRulesStore.getState().load(),
    useDictRulesStore.getState().load(),
    useHighlightTagRulesStore.getState().load(),
    useRssSourcesStore.getState().load(),
  ]);

  if (readerSettings) {
    useReaderSettingsStore.setState(readerSettings);
  }

  useNetworkSettingsStore.setState({ settings: networkSettings, loaded: true });

  useBookshelfStore.setState({
    ...(shelfPreferences ?? {}),
    sortKey: resolveStartupShelfSortKey(shelfPreferences, startupSettings),
    sortCustomized: shelfPreferences?.sortCustomized ?? false,
  });

  // 恢复会重建分组并生成新 ID，重置依赖旧 ID 的会话级筛选
  useBookshelfStore.setState({ activeGroupId: BOOKSHELF_GROUP_ALL, keyword: '' });
}

/**
 * 备份与恢复。
 *
 * 本地备份生成 Legado 兼容 zip，既能给自己恢复，也能直接交给安卓端；
 * 恢复前总是先自动备份当前数据，避免覆盖后无法回退。
 */
export function useBackupScreen() {
  const router = useRouter();

  const [operation, setBusy] = useState<BusyState>(null);
  const bookImport = useBookListImport(operation !== null);
  const busy = bookImport.reading || bookImport.progress ? 'import-list' : operation;
  const exportingList = useRef(false);
  const [webdavConfigured, setWebdavConfigured] = useState<boolean | 'error' | null>(null);
  const [webdavListOpen, setWebdavListOpen] = useState(false);
  const [webdavList, setWebdavList] = useState<{
    entries: WebDavBackupEntry[];
    directory: string;
    canSwitch: boolean;
  }>({ entries: [], directory: '', canSwitch: false });
  const [localBackups, setLocalBackups] = useState<LocalBackupFile[] | 'error' | null>(null);
  const [result, setResult] = useState<{ title: string; message: string } | null>(null);

  const refreshLocalBackups = useCallback(async () => {
    try {
      setLocalBackups(await listBackupFiles());
    } catch {
      setLocalBackups('error');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      void refreshLocalBackups();

      loadWebDavConfig()
        .then((config) => {
          if (active) {
            setWebdavConfigured(isWebDavConfigured(config));
          }
        })
        .catch(() => {
          if (active) {
            setWebdavConfigured('error');
          }
        });

      return () => {
        active = false;
      };
    }, [refreshLocalBackups]),
  );

  const runRestore = useCallback(
    async (loadBytes: () => Promise<Uint8Array>, preserveUri?: string) => {
      if (busy) {
        return;
      }

      setBusy('restore');

      try {
        const bytes = await loadBytes();
        const safety = await createBackupFile({ preserveUri });
        await cancelPendingPreferenceSaves();
        const result = await restoreBackupBytes(bytes);

        try {
          await refreshRuleStores();
        } catch {
          // 数据已写入数据库，规则 store 刷新失败不影响恢复结果；重新进入页面会再次读取
        }

        setResult({ title: '恢复完成', message: formatRestoreResult(result, safety.fileName) });
      } catch (error) {
        Alert.alert('恢复失败', getErrorMessage(error));
      } finally {
        setBusy(null);
        void refreshLocalBackups();
      }
    },
    [busy, refreshLocalBackups],
  );

  const handleBackup = useCallback(async () => {
    if (busy) {
      return;
    }

    setBusy('backup');

    try {
      const backup = await createBackupFile();
      const available = await Sharing.isAvailableAsync();
      const warningText = backup.warnings.join('\n');
      const share = async () => {
        try {
          if (!available) {
            Alert.alert(
              '备份已生成',
              `已保存为 ${backup.fileName}。当前设备不支持系统分享，可通过文件应用从应用文档目录取出。${
                warningText ? `\n\n${warningText}` : ''
              }`,
            );
            return;
          }

          await Sharing.shareAsync(backup.uri, { mimeType: 'application/zip' });
        } catch (error) {
          Alert.alert('备份失败', getErrorMessage(error));
        }
      };

      if (backup.warnings.length > 0) {
        Alert.alert('部分内容未写入备份', `${warningText}\n\n备份已生成，是否继续分享？`, [
          { text: '取消', style: 'cancel' },
          { text: '继续分享', onPress: () => void share() },
        ]);
        return;
      }

      await share();
    } catch (error) {
      Alert.alert('备份失败', getErrorMessage(error));
    } finally {
      setBusy(null);
      void refreshLocalBackups();
    }
  }, [busy, refreshLocalBackups]);

  const handlePickBackup = useCallback(async () => {
    if (busy) {
      return;
    }

    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (picked.canceled) {
        return;
      }

      const asset = picked.assets?.[0];

      if (!asset) {
        return;
      }

      if (!asset.name.toLowerCase().endsWith('.zip')) {
        Alert.alert(
          '不支持的格式',
          '请选择备份 zip 文件：本应用导出的 readflow-backup-*.zip，或 Legado 的 backupYYYY-MM-DD.zip。',
        );
        return;
      }

      Alert.alert('恢复备份', `将从「${asset.name}」恢复。\n\n${RESTORE_NOTICE}`, [
        { text: '取消', style: 'cancel' },
        {
          text: '开始恢复',
          style: 'destructive',
          onPress: () => void runRestore(() => readBackupFile(asset.uri)),
        },
      ]);
    } catch (error) {
      Alert.alert('选择文件失败', getErrorMessage(error));
    }
  }, [busy, runRestore]);

  const handleExportBookList = useCallback(
    async (failedBooks?: readonly BookListItem[]) => {
      if (busy || exportingList.current) return;
      exportingList.current = true;
      setBusy('export-list');

      try {
        if (!(await Sharing.isAvailableAsync())) {
          Alert.alert('无法导出书单', '当前设备不支持系统分享。');
          return;
        }
        const exported = await exportBookListFile(failedBooks);
        await Sharing.shareAsync(exported.uri, { mimeType: exported.mimeType });
      } catch (error) {
        Alert.alert('导出书单失败', getErrorMessage(error));
      } finally {
        exportingList.current = false;
        setBusy(null);
      }
    },
    [busy],
  );

  const handleOpenWebDavList = useCallback(
    async (legacy = false) => {
      if (busy) return;
      setBusy('webdav-list');

      try {
        const config = await loadWebDavConfig();

        if (!isWebDavConfigured(config)) {
          Alert.alert('还没有配置 WebDAV', '请先在「WebDAV 设置」里填写服务器地址和账号。', [
            { text: '取消', style: 'cancel' },
            { text: '去设置', onPress: () => router.push('/webdav') },
          ]);
          return;
        }

        const canSwitch = config.directory === WEBDAV_DEFAULT_DIRECTORY;
        const directory = legacy && canSwitch ? WEBDAV_LEGACY_DIRECTORY : config.directory;
        const entries = await listWebDavBackups({ ...config, directory });
        setWebdavList({ entries, directory, canSwitch });
        if (!webdavListOpen) setWebdavListOpen(true);
      } catch (error) {
        Alert.alert('读取备份列表失败', getErrorMessage(error));
      } finally {
        setBusy(null);
      }
    },
    [busy, router, webdavListOpen],
  );

  const handleUpload = useCallback(async () => {
    if (busy) {
      return;
    }

    setBusy('upload');

    try {
      const config = await loadWebDavConfig();

      if (!isWebDavConfigured(config)) {
        Alert.alert('还没有配置 WebDAV', '请先在「WebDAV 设置」里填写服务器地址和账号。', [
          { text: '取消', style: 'cancel' },
          { text: '去设置', onPress: () => router.push('/webdav') },
        ]);
        return;
      }

      const backup = await createBackupFile();

      await uploadBackupToWebDav(backup, config);
      const directory = config.directory || '服务器根目录';
      Alert.alert(
        '上传完成',
        [`${backup.fileName} 已保存到 WebDAV 的「${directory}」。`, ...backup.warnings].join('\n'),
      );
    } catch (error) {
      Alert.alert('上传失败', getErrorMessage(error));
    } finally {
      setBusy(null);
      void refreshLocalBackups();
    }
  }, [busy, router, refreshLocalBackups]);

  const handleRestoreFromWebDav = useCallback(
    (fileName: string) => {
      const { directory } = webdavList;
      const path = directory ? `${directory}/${fileName}` : fileName;
      Alert.alert('从 WebDAV 恢复', `将下载「${path}」并恢复。\n\n${RESTORE_NOTICE}`, [
        { text: '取消', style: 'cancel' },
        {
          text: '开始恢复',
          style: 'destructive',
          onPress: () =>
            void runRestore(async () =>
              readBackupFile(await downloadWebDavBackup(fileName, directory)),
            ),
        },
      ]);
    },
    [runRestore, webdavList],
  );

  const handleRestoreLocalBackup = useCallback(
    (item: LocalBackupFile) => {
      Alert.alert('恢复备份', `将从「${item.fileName}」恢复。\n\n${RESTORE_NOTICE}`, [
        { text: '取消', style: 'cancel' },
        {
          text: '开始恢复',
          style: 'destructive',
          onPress: () => void runRestore(() => readBackupFile(item.uri), item.uri),
        },
      ]);
    },
    [runRestore],
  );

  const handleShareLocalBackup = useCallback(async (item: LocalBackupFile) => {
    try {
      const available = await Sharing.isAvailableAsync();

      if (!available) {
        Alert.alert('无法分享', '当前设备不支持系统分享。');
        return;
      }

      await Sharing.shareAsync(item.uri, { mimeType: 'application/zip' });
    } catch (error) {
      Alert.alert('分享失败', getErrorMessage(error));
    }
  }, []);

  const handleDeleteLocalBackup = useCallback(
    (item: LocalBackupFile) => {
      Alert.alert('删除本地备份', `将删除「${item.fileName}」，删除后无法恢复。`, [
        { text: '取消', style: 'cancel' },
        {
          text: '删除',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                await deleteBackupFile(item.uri);
                await refreshLocalBackups();
              } catch (error) {
                Alert.alert('删除失败', getErrorMessage(error));
              }
            })();
          },
        },
      ]);
    },
    [refreshLocalBackups],
  );

  return {
    busy,
    webdavConfigured,
    webdavListOpen,
    setWebdavListOpen,
    webdavList,
    localBackups,
    refreshLocalBackups,
    result,
    closeResult: () => setResult(null),
    bookImport,
    handleBackup,
    handlePickBackup,
    handleExportBookList,
    handleOpenWebDavList,
    handleUpload,
    handleRestoreFromWebDav,
    handleRestoreLocalBackup,
    handleShareLocalBackup,
    handleDeleteLocalBackup,
  };
}
