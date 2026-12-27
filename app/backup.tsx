import { useRouter } from 'expo-router';
import {
  ChevronLeft,
  Cloud,
  Download,
  FileText,
  HardDrive,
  LibraryBig,
  Upload,
  X,
} from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { IconButton } from '@/components/ui/IconButton';
import { ListRow } from '@/components/ui/ListRow';
import { MessageDialog } from '@/components/ui/MessageDialog';
import { Screen } from '@/components/ui/Screen';
import { formatBackupTime, formatSize, useBackupScreen } from '@/features/backup/useBackupScreen';
import type { LocalBackupFile } from '@/services/backup';
import { useAppTheme } from '@/theme';

export default function BackupScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const [selectedBackup, setSelectedBackup] = useState<LocalBackupFile | null>(null);
  const {
    goBack,
    busy,
    webdavConfigured,
    webdavListOpen,
    setWebdavListOpen,
    webdavEntries,
    localBackups,
    result,
    closeResult,
    importProgress,
    importCanceling,
    cancelImport,
    handleBackup,
    handlePickBackup,
    handleExportBookList,
    handlePickBookList,
    handleOpenWebDavList,
    handleUpload,
    handleRestoreFromWebDav,
    handleRestoreLocalBackup,
    handleShareLocalBackup,
    handleDeleteLocalBackup,
  } = useBackupScreen();

  return (
    <Screen scroll>
      <View style={[styles.header, { paddingTop: theme.spacing.sm }]}>
        <View style={styles.headerSide}>
          <IconButton icon={ChevronLeft} label="返回" onPress={goBack} />
        </View>

        <AppText variant="headline">备份与恢复</AppText>

        <View style={styles.headerSide} />
      </View>

      <View style={{ marginTop: theme.spacing.md }}>
        <AppText
          variant="footnote"
          color="secondaryLabel"
          style={{ marginBottom: theme.spacing.sm, marginLeft: theme.spacing.xs }}
        >
          本地备份
        </AppText>

        <Card padded={false}>
          <ListRow
            icon={HardDrive}
            title={busy === 'backup' ? '正在生成备份' : '立即备份'}
            subtitle="书架、书源、规则、阅读设置与划线打包成 Legado 兼容 zip"
            trailing={busy === 'backup' ? '处理中' : undefined}
            showDivider
            onPress={busy ? undefined : () => void handleBackup()}
          />

          <ListRow
            icon={FileText}
            title="从本地文件恢复"
            subtitle="选择本应用或 Legado 导出的备份 zip"
            showDivider
            onPress={busy ? undefined : () => void handlePickBackup()}
          />

          <ListRow
            icon={Download}
            title="导入安卓备份"
            subtitle="兼容 Legado 的 bookshelf / bookSource / 规则备份"
            showDivider
            onPress={busy ? undefined : () => void handlePickBackup()}
          />

          <ListRow
            icon={FileText}
            title={busy === 'export-list' ? '正在导出书单' : '导出书单'}
            subtitle="导出为 Legado 兼容的 books.json（书名、作者、简介）"
            trailing={busy === 'export-list' ? '处理中' : undefined}
            showDivider
            onPress={busy ? undefined : () => void handleExportBookList()}
          />

          <ListRow
            icon={LibraryBig}
            title={busy === 'import-list' ? '正在导入书单' : '导入书单'}
            subtitle="选择 JSON 书单，逐本用启用书源搜索并加入书架"
            trailing={busy === 'import-list' ? '搜索中' : undefined}
            onPress={busy ? undefined : () => void handlePickBookList()}
          />
        </Card>

        {localBackups.length > 0 ? (
          <>
            <AppText
              variant="footnote"
              color="secondaryLabel"
              style={{
                marginTop: theme.spacing.md,
                marginBottom: theme.spacing.sm,
                marginLeft: theme.spacing.xs,
              }}
            >
              本地备份文件
            </AppText>

            <Card padded={false}>
              {localBackups.map((item, index) => (
                <ListRow
                  key={item.uri}
                  icon={FileText}
                  title={formatBackupTime(item.fileName)}
                  subtitle={[formatSize(item.size), item.fileName].filter(Boolean).join(' · ')}
                  showDivider={index < localBackups.length - 1}
                  onPress={busy ? undefined : () => setSelectedBackup(item)}
                />
              ))}
            </Card>
          </>
        ) : null}

        {busy === 'import-list' && importProgress ? (
          <View
            style={[
              styles.progressBanner,
              {
                backgroundColor: theme.colors.accentSoft,
                borderRadius: theme.radius.sm,
                paddingHorizontal: theme.spacing.md,
                paddingVertical: theme.spacing.sm,
                marginTop: theme.spacing.md,
              },
            ]}
          >
            <ActivityIndicator size="small" color={theme.colors.accent} />
            <AppText variant="footnote" color="accent" numberOfLines={1} style={{ flex: 1 }}>
              {`正在搜索 ${Math.min(importProgress.done + 1, importProgress.total)}/${importProgress.total}：${importProgress.title}`}
            </AppText>
            <Pressable
              onPress={cancelImport}
              disabled={importCanceling}
              accessibilityRole="button"
              accessibilityLabel="取消导入书单"
              accessibilityState={{ disabled: importCanceling }}
              style={({ pressed }) => ({
                paddingHorizontal: theme.spacing.sm,
                paddingVertical: theme.spacing.xs,
                borderRadius: theme.radius.sm,
                backgroundColor: theme.colors.surface,
                opacity: importCanceling ? 0.5 : pressed ? 0.75 : 1,
              })}
            >
              <AppText variant="footnote" color="accent">
                {importCanceling ? '取消中' : '取消'}
              </AppText>
            </Pressable>
          </View>
        ) : null}

        <AppText
          variant="caption1"
          color="tertiaryLabel"
          style={{ marginTop: theme.spacing.sm, marginHorizontal: theme.spacing.xs }}
        >
          本地导入的 TXT / EPUB
          原文件不会进入备份包；恢复时也不会删除这些书籍与文件。本地备份保存在应用文档目录，仅保留最近
          10 份。书单只包含书名、作者与简介，不含书源地址与本地文件。
        </AppText>
      </View>

      <View style={{ marginTop: theme.layout.sectionGap }}>
        <AppText
          variant="footnote"
          color="secondaryLabel"
          style={{ marginBottom: theme.spacing.sm, marginLeft: theme.spacing.xs }}
        >
          WebDAV
        </AppText>

        <Card padded={false}>
          <ListRow
            icon={Cloud}
            title="WebDAV 设置"
            subtitle="服务器地址、账号与远程目录"
            trailing={webdavConfigured ? '已配置' : '未配置'}
            showDivider
            onPress={() => router.push('/webdav')}
          />

          <ListRow
            icon={Upload}
            title={busy === 'upload' ? '正在上传备份' : '上传最新备份'}
            subtitle="生成当前备份并保存到远程目录"
            trailing={busy === 'upload' ? '上传中' : undefined}
            showDivider
            onPress={busy ? undefined : () => void handleUpload()}
          />

          <ListRow
            icon={Download}
            title={busy === 'webdav-list' ? '正在读取远程列表' : '从 WebDAV 恢复'}
            subtitle="选择远程 zip 下载并恢复"
            trailing={busy === 'webdav-list' ? '读取中' : undefined}
            onPress={busy ? undefined : () => void handleOpenWebDavList()}
          />
        </Card>

        <AppText
          variant="caption1"
          color="tertiaryLabel"
          style={{ marginTop: theme.spacing.sm, marginHorizontal: theme.spacing.xs }}
        >
          支持坚果云、Nextcloud、群晖等标准 WebDAV 服务；账号密码只保存在本机，不会写进备份包。
        </AppText>
      </View>

      <View style={{ marginTop: theme.layout.sectionGap }}>
        <AppText
          variant="footnote"
          color="secondaryLabel"
          style={{ marginBottom: theme.spacing.sm, marginLeft: theme.spacing.xs }}
        >
          恢复说明
        </AppText>

        <Card>
          <AppText variant="footnote" color="secondaryLabel">
            恢复前会自动导出一份当前数据作为安全备份。恢复会替换书架中的在线书与 RSS
            书、书源、规则与订阅，不影响本地导入的书籍文件；在线书的章节目录需要回到书籍详情页重新更新目录，RSS
            书可在书籍详情页同步订阅源目录，仍匹配的 RSS
            书会保留已有章节。阅读设置、主题与书架偏好已随恢复同步；导入字体如果原文件已不在本机，需要重新导入。
          </AppText>
        </Card>
      </View>

      <Modal
        visible={webdavListOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setWebdavListOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radius.card,
                padding: theme.layout.cardPadding,
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <AppText variant="headline">WebDAV 备份</AppText>

              <Pressable
                onPress={() => setWebdavListOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="关闭"
                hitSlop={8}
              >
                <X size={18} strokeWidth={2.2} color={theme.colors.tertiaryLabel} />
              </Pressable>
            </View>

            {webdavEntries.length === 0 ? (
              <AppText variant="footnote" color="secondaryLabel" style={{ marginTop: 16 }}>
                远程目录里没有找到 zip 备份。
              </AppText>
            ) : (
              <ScrollView style={{ maxHeight: 420, marginTop: theme.spacing.sm }}>
                {webdavEntries.map((entry, index) => (
                  <Pressable
                    key={entry.fileName}
                    onPress={() => {
                      setWebdavListOpen(false);
                      handleRestoreFromWebDav(entry.fileName);
                    }}
                    style={({ pressed }) => [
                      styles.remoteRow,
                      {
                        paddingVertical: theme.spacing.md,
                        borderTopWidth: index === 0 ? 0 : theme.layout.hairline,
                        borderTopColor: theme.colors.separator,
                        opacity: pressed ? 0.55 : 1,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <AppText variant="body" numberOfLines={1}>
                        {entry.fileName}
                      </AppText>

                      <AppText variant="caption1" color="secondaryLabel" style={{ marginTop: 2 }}>
                        {[formatSize(entry.size), entry.modifiedAt].filter(Boolean).join(' · ')}
                      </AppText>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <Modal
        visible={selectedBackup !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedBackup(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radius.card,
                padding: theme.layout.cardPadding,
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <AppText variant="headline">本地备份</AppText>

              <Pressable
                onPress={() => setSelectedBackup(null)}
                accessibilityRole="button"
                accessibilityLabel="关闭"
                hitSlop={8}
              >
                <X size={18} strokeWidth={2.2} color={theme.colors.tertiaryLabel} />
              </Pressable>
            </View>

            {selectedBackup ? (
              <>
                <AppText
                  variant="footnote"
                  color="secondaryLabel"
                  style={{ marginTop: theme.spacing.md }}
                >
                  {[selectedBackup.fileName, formatSize(selectedBackup.size)]
                    .filter(Boolean)
                    .join(' · ')}
                </AppText>

                <View
                  style={[
                    styles.localActions,
                    { marginTop: theme.spacing.md, gap: theme.spacing.sm },
                  ]}
                >
                  <AppButton
                    label="恢复"
                    disabled={busy !== null}
                    onPress={() => {
                      setSelectedBackup(null);
                      handleRestoreLocalBackup(selectedBackup);
                    }}
                  />
                  <AppButton
                    label="分享"
                    variant="secondary"
                    disabled={busy !== null}
                    onPress={() => {
                      setSelectedBackup(null);
                      void handleShareLocalBackup(selectedBackup);
                    }}
                  />
                  <AppButton
                    label="删除"
                    variant="danger"
                    disabled={busy !== null}
                    onPress={() => {
                      setSelectedBackup(null);
                      handleDeleteLocalBackup(selectedBackup);
                    }}
                  />
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      <MessageDialog
        visible={result !== null}
        title={result?.title ?? ''}
        message={result?.message ?? ''}
        onClose={closeResult}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerSide: {
    width: 96,
    flexDirection: 'row',
    alignItems: 'center',
  },
  progressBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 520,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  remoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  localActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
});
