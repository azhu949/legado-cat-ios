import {
  Button,
  Form,
  Host,
  ProgressView,
  Section,
  SecureField,
  Text,
  TextField,
  useNativeState,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  autocorrectionDisabled,
  disabled,
  font,
  foregroundStyle,
  keyboardType,
  listRowBackground,
  listRowSeparatorTint,
  scrollContentBackground,
  scrollDismissesKeyboard,
  textInputAutocapitalization,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';

import { useWebDavScreen } from '@/features/backup/useWebDavScreen';
import { WEBDAV_DEFAULT_DIRECTORY, type WebDavConfig } from '@/services/webdav';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';

type WebDavFormProps = Omit<ReturnType<typeof useWebDavScreen>, 'initialConfig'> & {
  initialConfig: WebDavConfig;
};

function WebDavForm({
  initialConfig,
  saving,
  testing,
  status,
  clearStatus,
  handleSave,
  handleTest,
}: WebDavFormProps) {
  const { colors } = useAppTheme();
  const url = useNativeState(initialConfig.url);
  const username = useNativeState(initialConfig.username);
  const secret = useNativeState(initialConfig.secret);
  const directory = useNativeState(initialConfig.directory);
  const readConfig = (): WebDavConfig => ({
    url: url.get(),
    username: username.get(),
    secret: secret.get(),
    directory: directory.get(),
  });
  const row = [listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)];
  const field = [
    ...row,
    foregroundStyle(colors.label),
    textInputAutocapitalization('never'),
    autocorrectionDisabled(),
  ];
  const heading = (title: string) => (
    <Text modifiers={[font({ textStyle: 'headline' }), foregroundStyle(colors.label)]}>
      {title}
    </Text>
  );
  const caption = (text: string) => (
    <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>{text}</Text>
  );
  const placeholder = (text: string) => (
    <Text modifiers={[foregroundStyle(colors.tertiaryLabel)]}>{text}</Text>
  );

  return (
    <Form
      modifiers={[
        scrollContentBackground('hidden'),
        tint(colors.accent),
        scrollDismissesKeyboard('interactively'),
        disabled(saving || testing),
      ]}
    >
      <Section
        header={heading('服务器地址')}
        footer={caption('填写 WebDAV 服务根地址，备份目录在下方单独设置。')}
      >
        <TextField
          text={url}
          onTextChange={clearStatus}
          modifiers={[...field, keyboardType('url'), accessibilityLabel('服务器地址')]}
        >
          <TextField.Placeholder>
            {placeholder('https://dav.jianguoyun.com/dav')}
          </TextField.Placeholder>
        </TextField>
      </Section>
      <Section
        header={heading('账号')}
        footer={caption('密码由系统安全存储。服务器地址和账号信息只保存在本机，不会写入备份。')}
      >
        <TextField
          text={username}
          onTextChange={clearStatus}
          modifiers={[...field, accessibilityLabel('用户名')]}
        >
          <TextField.Placeholder>{placeholder('用户名或邮箱')}</TextField.Placeholder>
        </TextField>
        <SecureField
          text={secret}
          onTextChange={clearStatus}
          modifiers={[...field, accessibilityLabel('密码')]}
        >
          <SecureField.Placeholder>
            {placeholder('WebDAV 密码或应用专用密码')}
          </SecureField.Placeholder>
        </SecureField>
      </Section>
      <Section
        header={heading('远程目录')}
        footer={caption(
          `默认目录为 ${WEBDAV_DEFAULT_DIRECTORY}，上传时自动创建。留空会使用服务器根目录。`,
        )}
      >
        <TextField
          text={directory}
          onTextChange={clearStatus}
          modifiers={[...field, accessibilityLabel('远程目录')]}
        >
          <TextField.Placeholder>{placeholder('服务器根目录')}</TextField.Placeholder>
        </TextField>
      </Section>
      <Section footer={status ? caption(status) : undefined}>
        {saving ? (
          <ProgressView modifiers={[...row, tint(colors.accent)]}>
            {caption('正在保存')}
          </ProgressView>
        ) : (
          <Button
            label="保存"
            systemImage="checkmark"
            onPress={() => handleSave(readConfig())}
            modifiers={row}
          />
        )}
        {testing ? (
          <ProgressView modifiers={[...row, tint(colors.accent)]}>
            {caption('正在连接')}
          </ProgressView>
        ) : (
          <Button
            label="测试连接"
            systemImage="network"
            onPress={() => handleTest(readConfig())}
            modifiers={row}
          />
        )}
      </Section>
    </Form>
  );
}

export default function WebDavScreen() {
  return (
    <MainPageTheme accentOnFill>
      <WebDavContent />
    </MainPageTheme>
  );
}

function WebDavContent() {
  const theme = useAppTheme();
  const { colors } = theme;
  const { initialConfig, ...actions } = useWebDavScreen();

  return (
    <>
      <Stack.Screen options={mainPageStackOptions(theme)} />
      <Host
        style={{
          flex: 1,
          alignSelf: 'center',
          width: '100%',
          maxWidth: theme.layout.maxContentWidth,
          backgroundColor: colors.background,
        }}
        alignment="center"
        colorScheme={theme.scheme}
        seedColor={colors.accent}
      >
        {initialConfig ? (
          <WebDavForm initialConfig={initialConfig} {...actions} />
        ) : (
          <ProgressView modifiers={[tint(colors.accent)]}>
            <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>正在读取 WebDAV 设置</Text>
          </ProgressView>
        )}
      </Host>
    </>
  );
}
