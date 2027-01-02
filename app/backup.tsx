import {
  Button,
  Host,
  HStack,
  Image,
  List,
  ProgressView,
  Section,
  Text,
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
  lineLimit,
  listRowBackground,
  listRowInsets,
  listRowSeparatorTint,
  listStyle,
  padding,
  progressViewStyle,
  scrollContentBackground,
  shapes,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { useWindowDimensions } from 'react-native';

import { MessageDialog } from '@/components/ui/MessageDialog';
import { LocalBackupHistory, WebDavBackupSheet } from '@/features/backup/BackupFiles';
import { BookListImportSheet } from '@/features/backup/BookListImportSheet';
import { formatBackupTime, useBackupScreen } from '@/features/backup/useBackupScreen';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';

type BackupState = ReturnType<typeof useBackupScreen>;

const BACKUP_HELP = [
  '备份内容',
  '书架、书源、规则、阅读设置和划线等会打包为兼容安卓 Legado 的 ZIP 文件。本机保留最近 10 份备份。请另行保存本地 TXT / EPUB 原文件。',
  '',
  '恢复范围',
  '恢复前会自动备份当前数据。恢复时会按备份内容替换在线书、RSS 书、书源、规则和订阅，并同步阅读设置、主题和书架偏好。本地 TXT / EPUB 书籍和原文件会保留。',
  '',
  '恢复之后',
  '请到书籍详情页更新在线书目录或同步 RSS 订阅源。仍能匹配的 RSS 书会保留原有章节。若自定义字体的原文件已不在本机，请重新导入。',
  '',
  '云端备份',
  '支持坚果云、Nextcloud、群晖等 WebDAV 服务。上传时会新建一份本地备份。服务器地址和账号信息只保存在本机。',
].join('\n');

interface BackupActionProps {
  symbol: NonNullable<ComponentProps<typeof Image>['systemName']>;
  title: string;
  note?: string;
  status?: string;
  pending?: string;
  inactive: boolean;
  onPress: () => void;
}

function BackupAction({
  symbol,
  title,
  note,
  status,
  pending,
  inactive,
  onPress,
}: BackupActionProps) {
  const { colors, layout, spacing } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const stackStatus = width < 320 * fontScale;
  const subtitle = stackStatus && status ? status : note;
  const row = [
    listRowBackground(colors.fill),
    listRowSeparatorTint(colors.separator),
    listRowInsets({
      top: spacing.xs,
      bottom: spacing.xs,
      leading: layout.cardPadding,
      trailing: layout.cardPadding,
    }),
  ];

  if (pending) {
    return (
      <ProgressView
        modifiers={[...row, tint(colors.accent), frame({ minHeight: layout.minTouchTarget })]}
      >
        <Text modifiers={[foregroundStyle(colors.label)]}>{pending}</Text>
      </ProgressView>
    );
  }

  return (
    <Button
      onPress={onPress}
      modifiers={[
        ...row,
        buttonStyle('plain'),
        disabled(inactive),
        accessibilityLabel([title, note, status].filter(Boolean).join('，')),
      ]}
    >
      <HStack
        spacing={spacing.md}
        modifiers={[frame({ minHeight: layout.minTouchTarget }), contentShape(shapes.rectangle())]}
      >
        <Image
          systemName={symbol}
          color={colors.accent}
          modifiers={[frame({ width: spacing.xxl })]}
        />
        <VStack
          alignment="leading"
          spacing={spacing.xxs}
          modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}
        >
          <Text modifiers={[foregroundStyle(colors.label)]}>{title}</Text>
          {subtitle ? (
            <Text
              modifiers={[
                font({ textStyle: 'footnote' }),
                foregroundStyle(colors.secondaryLabel),
                fixedSize({ horizontal: false, vertical: true }),
              ]}
            >
              {subtitle}
            </Text>
          ) : null}
        </VStack>
        {status && !stackStatus ? (
          <Text
            modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(colors.secondaryLabel)]}
          >
            {status}
          </Text>
        ) : null}
        {status ? (
          <Image systemName="chevron.right" color={colors.tertiaryLabel} size={12} />
        ) : null}
      </HStack>
    </Button>
  );
}

function LocalBackupSummary({
  busy,
  localBackups,
  handleBackup,
}: Pick<BackupState, 'busy' | 'localBackups' | 'handleBackup'>) {
  const { colors, layout, radius, spacing } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const stacked = Math.min(width, layout.maxContentWidth) < 360 * fontScale;
  const latest = Array.isArray(localBackups) ? localBackups[0] : null;
  let detail = '暂无本地备份';
  if (latest) detail = formatBackupTime(latest.fileName, 'minute');
  if (localBackups === null) detail = '正在读取备份';
  if (localBackups === 'error') detail = '无法读取备份记录';
  const action =
    busy === 'backup' || busy === 'restore' ? (
      <ProgressView modifiers={[tint(colors.accent)]}>
        <Text modifiers={[foregroundStyle(colors.label)]}>
          {busy === 'backup' ? '正在生成备份' : '正在恢复备份'}
        </Text>
      </ProgressView>
    ) : (
      <Button
        onPress={handleBackup}
        modifiers={[buttonStyle('plain'), disabled(busy !== null), accessibilityLabel('立即备份')]}
      >
        <Text
          modifiers={[
            font({ textStyle: 'subheadline', weight: 'semibold' }),
            foregroundStyle(colors.onAccent),
            padding({ horizontal: spacing.lg, vertical: spacing.sm }),
            frame({ minHeight: layout.minTouchTarget, ...(stacked ? { maxWidth: Infinity } : {}) }),
            background(colors.accent, shapes.roundedRectangle({ cornerRadius: radius.md })),
            contentShape(shapes.rectangle()),
          ]}
        >
          立即备份
        </Text>
      </Button>
    );

  return (
    <VStack
      alignment="leading"
      spacing={spacing.md}
      modifiers={[listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)]}
    >
      <HStack spacing={spacing.sm}>
        <VStack
          alignment="leading"
          spacing={spacing.xs}
          modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}
        >
          {latest ? (
            <Text
              modifiers={[font({ textStyle: 'footnote' }), foregroundStyle(colors.secondaryLabel)]}
            >
              最近备份
            </Text>
          ) : null}
          <Text
            modifiers={[
              font({ textStyle: latest ? 'headline' : 'body' }),
              foregroundStyle(latest ? colors.label : colors.secondaryLabel),
              fixedSize({ horizontal: false, vertical: true }),
            ]}
          >
            {detail}
          </Text>
        </VStack>
        {stacked ? null : action}
      </HStack>
      {stacked ? action : null}
    </VStack>
  );
}

export default function BackupScreen() {
  return (
    <MainPageTheme accentOnFill>
      <BackupContent />
    </MainPageTheme>
  );
}

function BackupContent() {
  const theme = useAppTheme();
  const { colors, spacing } = theme;
  const router = useRouter();
  const [helpOpen, setHelpOpen] = useState(false);
  const state = useBackupScreen();
  const { busy, webdavConfigured, localBackups, result, bookImport } = state;
  const { progress, report } = bookImport;
  const inactive = busy !== null;
  const heading = (title: string) => (
    <Text modifiers={[font({ textStyle: 'headline' }), foregroundStyle(colors.label)]}>
      {title}
    </Text>
  );
  const caption = (text: string) => (
    <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>{text}</Text>
  );
  let webdavStatus = webdavConfigured ? '已配置' : '未配置';
  if (webdavConfigured === null) webdavStatus = '读取中';
  if (webdavConfigured === 'error') webdavStatus = '读取失败';

  return (
    <>
      <Stack.Screen
        options={{
          ...mainPageStackOptions(theme),
          title: busy === 'restore' ? '正在恢复备份' : '备份与恢复',
        }}
      />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon="info.circle"
          tintColor={colors.accent}
          disabled={inactive}
          onPress={() => setHelpOpen(true)}
        >
          备份与恢复说明
        </Stack.Toolbar.Button>
      </Stack.Toolbar>

      <Host
        style={{
          flex: 1,
          alignSelf: 'center',
          width: '100%',
          maxWidth: theme.layout.maxContentWidth,
          backgroundColor: colors.background,
        }}
        colorScheme={theme.scheme}
        seedColor={colors.accent}
      >
        <List
          modifiers={[
            listStyle('insetGrouped'),
            scrollContentBackground('hidden'),
            tint(colors.accent),
          ]}
        >
          <Section header={heading('本地备份')}>
            <LocalBackupSummary
              busy={busy}
              localBackups={localBackups}
              handleBackup={state.handleBackup}
            />
            <BackupAction
              symbol="doc.zipper"
              title="从文件恢复"
              note="支持本应用和安卓 Legado 的 ZIP 备份"
              inactive={inactive}
              onPress={state.handlePickBackup}
            />
            {localBackups === 'error' ? (
              <BackupAction
                symbol="arrow.clockwise"
                title="重新读取备份记录"
                inactive={inactive}
                onPress={state.refreshLocalBackups}
              />
            ) : Array.isArray(localBackups) && localBackups.length > 0 ? (
              <LocalBackupHistory
                files={localBackups}
                inactive={inactive}
                handleRestoreLocalBackup={state.handleRestoreLocalBackup}
                handleShareLocalBackup={state.handleShareLocalBackup}
                handleDeleteLocalBackup={state.handleDeleteLocalBackup}
              />
            ) : null}
          </Section>

          <Section
            header={heading('云端备份')}
            footer={
              webdavConfigured === false ? caption('配置后可上传备份或从云端恢复。') : undefined
            }
          >
            <BackupAction
              symbol="cloud"
              title="WebDAV 设置"
              status={webdavStatus}
              inactive={inactive}
              onPress={() => router.push('/webdav')}
            />
            {webdavConfigured === true ? (
              <BackupAction
                symbol="icloud.and.arrow.up"
                title="新建并上传备份"
                pending={busy === 'upload' ? '正在上传备份' : undefined}
                inactive={inactive}
                onPress={state.handleUpload}
              />
            ) : null}
            {webdavConfigured === true ? (
              <BackupAction
                symbol="icloud.and.arrow.down"
                title="从 WebDAV 恢复"
                pending={busy === 'webdav-list' ? '正在读取远程列表' : undefined}
                inactive={inactive}
                onPress={() => void state.handleOpenWebDavList()}
              />
            ) : null}
          </Section>

          <Section
            header={heading('书单')}
            footer={caption(
              '书单文件 books.json 只含书名、作者和简介。导入时会用已启用的书源搜索并加入书架。',
            )}
          >
            <BackupAction
              symbol="square.and.arrow.up"
              title="导出书单"
              pending={busy === 'export-list' ? '正在导出书单' : undefined}
              inactive={inactive}
              onPress={() => void state.handleExportBookList()}
            />
            {progress ? (
              <VStack
                alignment="leading"
                spacing={spacing.sm}
                modifiers={[listRowBackground(colors.fill)]}
              >
                <ProgressView
                  value={progress.done / progress.total}
                  modifiers={[progressViewStyle('linear'), tint(colors.accent)]}
                >
                  <Text modifiers={[lineLimit(2), foregroundStyle(colors.label)]}>
                    {progress.canceling
                      ? '正在停止导入，已加入书架的书籍会保留'
                      : `正在处理 ${progress.done + 1}/${progress.total}：${progress.title}`}
                  </Text>
                </ProgressView>
                <Button
                  label={progress.canceling ? '取消中' : '取消导入书单'}
                  onPress={bookImport.cancel}
                  modifiers={[buttonStyle('borderless'), disabled(progress.canceling)]}
                />
              </VStack>
            ) : (
              <BackupAction
                symbol="books.vertical"
                title="导入书单"
                pending={bookImport.reading ? '正在读取书单' : undefined}
                inactive={inactive}
                onPress={bookImport.pick}
              />
            )}
            {report && !progress ? (
              <BackupAction
                symbol="list.bullet.rectangle"
                title="上次导入结果"
                status={`${report.rows.length} 本`}
                inactive={inactive}
                onPress={() => bookImport.setReportOpen(true)}
              />
            ) : null}
          </Section>
        </List>
        <BookListImportSheet
          bookImport={bookImport}
          handleExportBookList={state.handleExportBookList}
          busy={busy}
        />
        <WebDavBackupSheet
          busy={busy}
          webdavList={state.webdavList}
          handleOpenWebDavList={state.handleOpenWebDavList}
          webdavListOpen={state.webdavListOpen}
          setWebdavListOpen={state.setWebdavListOpen}
          handleRestoreFromWebDav={state.handleRestoreFromWebDav}
        />
      </Host>
      <MessageDialog
        visible={helpOpen || result !== null}
        title={result?.title ?? '备份与恢复说明'}
        message={result?.message ?? BACKUP_HELP}
        onClose={result ? state.closeResult : () => setHelpOpen(false)}
      />
    </>
  );
}
