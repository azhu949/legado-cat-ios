import {
  BottomSheet,
  Button,
  Host,
  HStack,
  Image,
  List,
  Menu,
  NavigationStack,
  ProgressView,
  Section,
  Text,
  Toolbar,
  ToolbarItem,
  VStack,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  disabled,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  listStyle,
  menuOrder,
  navigationBarTitleDisplayMode,
  navigationTitle,
  preferredColorScheme,
  presentationDetents,
  presentationDragIndicator,
  progressViewStyle,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { useRef } from 'react';

import { MessageDialog } from '@/components/ui/MessageDialog';
import { formatBackupTime, formatSize, useBackupScreen } from '@/features/backup/useBackupScreen';
import type { LocalBackupFile } from '@/services/backup';
import type { WebDavBackupEntry } from '@/services/webdav';
import { useAppTheme } from '@/theme';

function localKey(item: LocalBackupFile) {
  return item.uri;
}

function remoteKey(item: WebDavBackupEntry) {
  return item.fileName;
}

function BackupFileLabel({ file }: { file: LocalBackupFile | WebDavBackupEntry }) {
  const theme = useAppTheme();
  const local = 'uri' in file;
  const title = local ? formatBackupTime(file.fileName) : file.fileName;
  const detail = [formatSize(file.size), local ? file.fileName : file.modifiedAt]
    .filter(Boolean)
    .join(' · ');

  return (
    <HStack spacing={theme.spacing.md} modifiers={[contentShape(shapes.rectangle())]}>
      <Image systemName="doc.zipper" color={theme.colors.accent} />
      <VStack
        alignment="leading"
        spacing={theme.spacing.xxs}
        modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}
      >
        <Text modifiers={[foregroundStyle(theme.colors.label)]}>{title}</Text>
        {detail ? (
          <Text
            modifiers={[
              font({ textStyle: 'footnote' }),
              foregroundStyle(theme.colors.secondaryLabel),
            ]}
          >
            {detail}
          </Text>
        ) : null}
      </VStack>
      {local ? <Image systemName="ellipsis.circle" color={theme.colors.accent} /> : null}
    </HStack>
  );
}

type WebDavBackupSheetProps = Pick<
  ReturnType<typeof useBackupScreen>,
  'webdavEntries' | 'webdavListOpen' | 'setWebdavListOpen' | 'handleRestoreFromWebDav'
>;

function WebDavBackupSheet({
  webdavEntries,
  webdavListOpen,
  setWebdavListOpen,
  handleRestoreFromWebDav,
}: WebDavBackupSheetProps) {
  const theme = useAppTheme();
  const selectedFile = useRef<string | null>(null);

  // 等系统面板完全关闭后再显示确认框。下滑或点关闭时不触发恢复。
  const handleDismiss = () => {
    const fileName = selectedFile.current;
    selectedFile.current = null;
    if (fileName) handleRestoreFromWebDav(fileName);
  };

  return (
    <BottomSheet
      isPresented={webdavListOpen}
      onIsPresentedChange={setWebdavListOpen}
      onDismiss={handleDismiss}
    >
      <NavigationStack
        modifiers={[
          preferredColorScheme(theme.scheme),
          presentationDetents(['medium', 'large']),
          presentationDragIndicator('visible'),
        ]}
      >
        <Toolbar
          modifiers={[navigationTitle('WebDAV 备份'), navigationBarTitleDisplayMode('inline')]}
        >
          <List modifiers={[listStyle('insetGrouped')]}>
            {webdavEntries.length ? (
              <List.ForEach data={webdavEntries} keyExtractor={remoteKey}>
                {({ item }) => (
                  <Button
                    modifiers={[
                      buttonStyle('plain'),
                      accessibilityLabel(`从 ${item.fileName} 恢复`),
                    ]}
                    onPress={() => {
                      selectedFile.current = item.fileName;
                      setWebdavListOpen(false);
                    }}
                  >
                    <BackupFileLabel file={item} />
                  </Button>
                )}
              </List.ForEach>
            ) : (
              <Text>远程目录里没有找到 ZIP 备份。</Text>
            )}
          </List>
          <Toolbar.Content>
            <ToolbarItem placement="cancellationAction">
              <Button label="关闭" role="cancel" onPress={() => setWebdavListOpen(false)} />
            </ToolbarItem>
          </Toolbar.Content>
        </Toolbar>
      </NavigationStack>
    </BottomSheet>
  );
}

export default function BackupScreen() {
  const theme = useAppTheme();
  const router = useRouter();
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
  const actionModifiers = [disabled(busy !== null)];

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: busy === 'restore' ? '正在恢复备份' : '备份与恢复',
          headerBackButtonDisplayMode: 'minimal',
          headerTintColor: theme.colors.label,
          headerStyle: { backgroundColor: theme.colors.background },
          headerShadowVisible: false,
        }}
      />
      {!router.canGoBack() ? (
        <Stack.Toolbar placement="left">
          <Stack.Toolbar.Button icon="chevron.left" onPress={goBack}>
            返回
          </Stack.Toolbar.Button>
        </Stack.Toolbar>
      ) : null}

      <Host style={{ flex: 1 }} colorScheme={theme.scheme} seedColor={theme.colors.accent}>
        <List modifiers={[listStyle('insetGrouped')]}>
          <Section
            title="本地备份"
            modifiers={actionModifiers}
            footer={
              <Text>
                书架、书源、规则、阅读设置与划线会打包成兼容 Legado 的 ZIP 文件。可从本应用或安卓端
                Legado 的备份恢复。本地 TXT / EPUB 原文件不打包，恢复时也不会删除。
              </Text>
            }
          >
            {busy === 'backup' ? (
              <ProgressView>
                <Text>正在生成备份</Text>
              </ProgressView>
            ) : (
              <Button label="立即备份" systemImage="archivebox" onPress={handleBackup} />
            )}
            <Button label="从本地文件恢复" systemImage="doc.zipper" onPress={handlePickBackup} />
            <Button label="导入安卓备份" systemImage="arrow.down.doc" onPress={handlePickBackup} />
          </Section>

          <Section
            title="书单"
            footer={
              <Text>
                Legado 兼容的 books.json
                只包含书名、作者与简介，不含书源地址和本地文件。导入时会用已启用的书源逐本搜索并加入书架。
              </Text>
            }
          >
            {busy === 'export-list' ? (
              <ProgressView>
                <Text>正在导出书单</Text>
              </ProgressView>
            ) : (
              <Button
                label="导出书单"
                systemImage="square.and.arrow.up"
                onPress={handleExportBookList}
                modifiers={actionModifiers}
              />
            )}
            {busy === 'import-list' && importProgress ? (
              <VStack alignment="leading" spacing={theme.spacing.sm}>
                <ProgressView
                  value={importProgress.done / importProgress.total}
                  modifiers={[progressViewStyle('linear')]}
                >
                  <Text modifiers={[lineLimit(2)]}>
                    {`正在搜索 ${importProgress.done + 1}/${importProgress.total}：${importProgress.title}`}
                  </Text>
                </ProgressView>
                <Button
                  label={importCanceling ? '取消中' : '取消导入书单'}
                  onPress={cancelImport}
                  modifiers={[buttonStyle('borderless'), disabled(importCanceling)]}
                />
              </VStack>
            ) : (
              <Button
                label="导入书单"
                systemImage="books.vertical"
                onPress={handlePickBookList}
                modifiers={actionModifiers}
              />
            )}
          </Section>

          <Section
            title="WebDAV"
            modifiers={actionModifiers}
            footer={
              <Text>
                上传会生成新备份并保存到远程目录。支持坚果云、Nextcloud、群晖等 WebDAV
                服务。账号与密码只保存在本机，不会写进备份包。
              </Text>
            }
          >
            <Button onPress={() => router.push('/webdav')}>
              <HStack spacing={theme.spacing.sm}>
                <Image systemName="cloud" />
                <Text modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
                  WebDAV 设置
                </Text>
                <Text modifiers={[foregroundStyle(theme.colors.secondaryLabel)]}>
                  {webdavConfigured ? '已配置' : '未配置'}
                </Text>
                <Image
                  systemName="chevron.right"
                  color={theme.colors.tertiaryLabel}
                  modifiers={[font({ textStyle: 'footnote', weight: 'semibold' })]}
                />
              </HStack>
            </Button>
            {busy === 'upload' ? (
              <ProgressView>
                <Text>正在上传备份</Text>
              </ProgressView>
            ) : (
              <Button
                label="上传最新备份"
                systemImage="icloud.and.arrow.up"
                onPress={handleUpload}
              />
            )}
            {busy === 'webdav-list' ? (
              <ProgressView>
                <Text>正在读取远程列表</Text>
              </ProgressView>
            ) : (
              <Button
                label="从 WebDAV 恢复"
                systemImage="icloud.and.arrow.down"
                onPress={handleOpenWebDavList}
              />
            )}
          </Section>

          {localBackups.length ? (
            <Section title="本地备份文件" footer={<Text>应用文档目录中保留最近 10 份备份。</Text>}>
              <List.ForEach data={localBackups} keyExtractor={localKey} recycling={false}>
                {({ item }) => (
                  <Menu
                    label={<BackupFileLabel file={item} />}
                    modifiers={[
                      menuOrder('fixed'),
                      disabled(busy !== null),
                      accessibilityLabel(`管理备份 ${item.fileName}`),
                    ]}
                  >
                    <Button
                      label="恢复"
                      systemImage="arrow.counterclockwise"
                      onPress={() => handleRestoreLocalBackup(item)}
                    />
                    <Button
                      label="分享"
                      systemImage="square.and.arrow.up"
                      onPress={() => handleShareLocalBackup(item)}
                    />
                    <Button
                      label="删除"
                      role="destructive"
                      systemImage="trash"
                      onPress={() => handleDeleteLocalBackup(item)}
                    />
                  </Menu>
                )}
              </List.ForEach>
            </Section>
          ) : null}

          <Section title="恢复说明">
            <Text
              modifiers={[
                font({ textStyle: 'footnote' }),
                foregroundStyle(theme.colors.secondaryLabel),
              ]}
            >
              恢复前会自动备份当前数据。恢复会替换书架中的在线书与 RSS
              书、书源、规则与订阅，并同步阅读设置、主题与书架偏好。在线书需在详情页更新目录，RSS
              书可在详情页同步订阅源，仍匹配的 RSS
              书会保留已有章节。若导入字体的原文件已不在本机，需要重新导入。
            </Text>
          </Section>
        </List>
        <WebDavBackupSheet
          webdavEntries={webdavEntries}
          webdavListOpen={webdavListOpen}
          setWebdavListOpen={setWebdavListOpen}
          handleRestoreFromWebDav={handleRestoreFromWebDav}
        />
      </Host>
      <MessageDialog
        visible={result !== null}
        title={result?.title ?? ''}
        message={result?.message ?? ''}
        onClose={closeResult}
      />
    </>
  );
}
