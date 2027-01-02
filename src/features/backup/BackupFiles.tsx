import {
  BottomSheet,
  Button,
  DisclosureGroup,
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
  background,
  buttonStyle,
  contentShape,
  disabled,
  fixedSize,
  font,
  foregroundStyle,
  frame,
  listRowBackground,
  listRowSeparatorTint,
  listStyle,
  menuIndicator,
  menuOrder,
  navigationBarTitleDisplayMode,
  navigationTitle,
  preferredColorScheme,
  presentationBackground,
  presentationDetents,
  presentationDragIndicator,
  scrollContentBackground,
  shapes,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { useRef, useState } from 'react';

import type { LocalBackupFile } from '@/services/backup';
import { WEBDAV_LEGACY_DIRECTORY, type WebDavBackupEntry } from '@/services/webdav';
import { useAppTheme } from '@/theme';
import { formatBackupTime, formatSize, type useBackupScreen } from './useBackupScreen';

type BackupState = ReturnType<typeof useBackupScreen>;

function BackupFileLabel({
  file,
  title = file.fileName,
}: {
  file: LocalBackupFile | WebDavBackupEntry;
  title?: string;
}) {
  const { colors, layout, spacing } = useAppTheme();
  const local = 'uri' in file;
  const detail = [formatSize(file.size), local ? null : file.modifiedAt]
    .filter(Boolean)
    .join(' · ');

  return (
    <HStack
      spacing={spacing.md}
      modifiers={[frame({ minHeight: layout.minTouchTarget }), contentShape(shapes.rectangle())]}
    >
      <Image systemName="doc.zipper" color={colors.accent} />
      <VStack
        alignment="leading"
        spacing={spacing.xxs}
        modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}
      >
        <Text
          modifiers={[
            foregroundStyle(colors.label),
            fixedSize({ horizontal: false, vertical: true }),
          ]}
        >
          {title}
        </Text>
        {detail ? (
          <Text
            modifiers={[font({ textStyle: 'footnote' }), foregroundStyle(colors.secondaryLabel)]}
          >
            {detail}
          </Text>
        ) : null}
      </VStack>
      {local ? <Image systemName="ellipsis.circle" color={colors.accent} /> : null}
    </HStack>
  );
}

type LocalBackupHistoryProps = Pick<
  BackupState,
  'handleRestoreLocalBackup' | 'handleShareLocalBackup' | 'handleDeleteLocalBackup'
> & { files: LocalBackupFile[]; inactive: boolean };

export function LocalBackupHistory({
  files,
  inactive,
  handleRestoreLocalBackup,
  handleShareLocalBackup,
  handleDeleteLocalBackup,
}: LocalBackupHistoryProps) {
  const { colors, spacing } = useAppTheme();
  const [expanded, setExpanded] = useState(false);
  const row = [listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)];
  // 同一秒内的备份可能只有文件名末尾的毫秒数不同，此时保留完整文件名供选择。
  const times = files.map((file) => formatBackupTime(file.fileName));

  return (
    <DisclosureGroup isExpanded={expanded} onIsExpandedChange={setExpanded} modifiers={row}>
      <DisclosureGroup.Label>
        <HStack spacing={spacing.md}>
          <Image
            systemName="clock.arrow.circlepath"
            color={colors.accent}
            modifiers={[frame({ width: spacing.xxl })]}
          />
          <Text
            modifiers={[
              foregroundStyle(colors.label),
              frame({ maxWidth: Infinity, alignment: 'leading' }),
            ]}
          >
            备份记录
          </Text>
          <Text
            modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(colors.secondaryLabel)]}
          >
            {`${files.length} 份`}
          </Text>
        </HStack>
      </DisclosureGroup.Label>
      {files.map((item, index) => (
        <Menu
          key={item.uri}
          label={
            <BackupFileLabel
              file={item}
              title={
                times[index] === times[index - 1] || times[index] === times[index + 1]
                  ? item.fileName
                  : times[index]
              }
            />
          }
          modifiers={[
            ...row,
            disabled(inactive),
            buttonStyle('plain'),
            menuIndicator('hidden'),
            menuOrder('fixed'),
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
      ))}
    </DisclosureGroup>
  );
}

function remoteKey(item: WebDavBackupEntry) {
  return item.fileName;
}

type WebDavBackupSheetProps = Pick<
  BackupState,
  | 'busy'
  | 'webdavList'
  | 'webdavListOpen'
  | 'setWebdavListOpen'
  | 'handleOpenWebDavList'
  | 'handleRestoreFromWebDav'
>;

export function WebDavBackupSheet({
  busy,
  webdavList,
  webdavListOpen,
  setWebdavListOpen,
  handleOpenWebDavList,
  handleRestoreFromWebDav,
}: WebDavBackupSheetProps) {
  const { colors, scheme } = useAppTheme();
  const selectedFile = useRef<string | null>(null);
  const { entries, directory, canSwitch } = webdavList;
  const legacy = directory === WEBDAV_LEGACY_DIRECTORY;
  const loading = busy === 'webdav-list';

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
          preferredColorScheme(scheme),
          presentationBackground(colors.background),
          tint(colors.accent),
          presentationDetents(['medium', 'large']),
          presentationDragIndicator('visible'),
        ]}
      >
        <Toolbar>
          <List
            modifiers={[
              navigationTitle('WebDAV 备份'),
              navigationBarTitleDisplayMode('inline'),
              listStyle('insetGrouped'),
              scrollContentBackground('hidden'),
              background(colors.background),
            ]}
          >
            {canSwitch ? (
              <Section
                header={
                  <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>
                    {`当前目录 · ${directory}`}
                  </Text>
                }
              >
                {loading ? (
                  <ProgressView modifiers={[listRowBackground(colors.fill), tint(colors.accent)]}>
                    <Text modifiers={[foregroundStyle(colors.label)]}>正在读取备份</Text>
                  </ProgressView>
                ) : (
                  <Button
                    label={legacy ? '返回新版备份' : '查看旧版备份'}
                    systemImage="folder"
                    modifiers={[listRowBackground(colors.fill)]}
                    onPress={() => void handleOpenWebDavList(!legacy)}
                  />
                )}
              </Section>
            ) : null}
            {entries.length ? (
              <List.ForEach data={entries} keyExtractor={remoteKey}>
                {({ item }) => (
                  <Button
                    modifiers={[
                      listRowBackground(colors.fill),
                      listRowSeparatorTint(colors.separator),
                      buttonStyle('plain'),
                      disabled(loading),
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
              <Text
                modifiers={[listRowBackground(colors.fill), foregroundStyle(colors.secondaryLabel)]}
              >
                远程目录里没有找到 ZIP 备份。
              </Text>
            )}
          </List>
          <Toolbar.Content>
            <ToolbarItem placement="principal">
              <Text modifiers={[font({ textStyle: 'headline' }), foregroundStyle(colors.label)]}>
                WebDAV 备份
              </Text>
            </ToolbarItem>
            <ToolbarItem placement="cancellationAction">
              <Button label="关闭" role="cancel" onPress={() => setWebdavListOpen(false)} />
            </ToolbarItem>
          </Toolbar.Content>
        </Toolbar>
      </NavigationStack>
    </BottomSheet>
  );
}
