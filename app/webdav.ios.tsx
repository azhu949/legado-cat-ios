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
  keyboardType,
  scrollDismissesKeyboard,
  textInputAutocapitalization,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';

import { useWebDavScreen } from '@/features/backup/useWebDavScreen';
import { WEBDAV_DEFAULT_DIRECTORY, type WebDavConfig } from '@/services/webdav';
import { useAppTheme } from '@/theme';

const rawInput = [textInputAutocapitalization('never'), autocorrectionDisabled()];

type WebDavFormProps = Omit<ReturnType<typeof useWebDavScreen>, 'goBack' | 'initialConfig'> & {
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

  return (
    <Form modifiers={[scrollDismissesKeyboard('interactively'), disabled(saving || testing)]}>
      <Section title="服务器地址" footer={<Text>填写服务根地址，备份目录在下方单独设置。</Text>}>
        <TextField
          text={url}
          placeholder="https://dav.jianguoyun.com/dav"
          onTextChange={clearStatus}
          modifiers={[...rawInput, keyboardType('url'), accessibilityLabel('服务器地址')]}
        />
      </Section>
      <Section
        title="账号"
        footer={<Text>密码由系统安全存储。服务器地址和账号信息只保存在本机，不会写进备份包。</Text>}
      >
        <TextField
          text={username}
          placeholder="用户名或邮箱"
          onTextChange={clearStatus}
          modifiers={[...rawInput, accessibilityLabel('用户名')]}
        />
        <SecureField
          text={secret}
          placeholder="WebDAV 密码或应用专用密码"
          onTextChange={clearStatus}
          modifiers={[...rawInput, accessibilityLabel('密码')]}
        />
      </Section>
      <Section
        title="远程目录"
        footer={<Text>默认目录为 {WEBDAV_DEFAULT_DIRECTORY}，上传时会自动创建不存在的目录。</Text>}
      >
        <TextField
          text={directory}
          placeholder={WEBDAV_DEFAULT_DIRECTORY}
          onTextChange={clearStatus}
          modifiers={[...rawInput, accessibilityLabel('远程目录')]}
        />
      </Section>
      <Section footer={status ? <Text>{status}</Text> : undefined}>
        {saving ? (
          <ProgressView>
            <Text>正在保存</Text>
          </ProgressView>
        ) : (
          <Button label="保存" systemImage="checkmark" onPress={() => handleSave(readConfig())} />
        )}
        {testing ? (
          <ProgressView>
            <Text>正在连接</Text>
          </ProgressView>
        ) : (
          <Button label="测试连接" systemImage="network" onPress={() => handleTest(readConfig())} />
        )}
      </Section>
    </Form>
  );
}

export default function WebDavScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { initialConfig, goBack, ...actions } = useWebDavScreen();

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: 'WebDAV 设置',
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
      <Host
        style={{ flex: 1 }}
        alignment="center"
        colorScheme={theme.scheme}
        seedColor={theme.colors.accent}
      >
        {initialConfig ? (
          <WebDavForm initialConfig={initialConfig} {...actions} />
        ) : (
          <ProgressView>
            <Text>正在读取 WebDAV 设置</Text>
          </ProgressView>
        )}
      </Host>
    </>
  );
}
