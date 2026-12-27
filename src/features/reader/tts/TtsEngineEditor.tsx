import {
  Button,
  Form,
  NavigationStack,
  Picker,
  Section,
  Text,
  TextField,
  Toolbar,
  ToolbarItem,
  useNativeState,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  autocorrectionDisabled,
  font,
  keyboardType,
  lineLimit,
  navigationBarTitleDisplayMode,
  navigationTitle,
  pickerStyle,
  preferredColorScheme,
  presentationDetents,
  presentationDragIndicator,
  scrollDismissesKeyboard,
  tag,
  textInputAutocapitalization,
} from '@expo/ui/swift-ui/modifiers';
import { useState } from 'react';
import { Keyboard } from 'react-native';

import { DEFAULT_HTTP_TTS_BODY } from '@/services/preferences';
import {
  HTTP_TTS_METHOD_ORDER,
  type HttpTtsEngineInput,
  type HttpTtsEngineRecord,
  type HttpTtsMethod,
} from '@/stores/readerSettingsStore';
import { useAppTheme } from '@/theme';
import { HTTP_TTS_PLACEHOLDER_HINT } from './httpTts';

const rawTextModifiers = [textInputAutocapitalization('never'), autocorrectionDisabled()];
const templateModifiers = [
  ...rawTextModifiers,
  font({ textStyle: 'subheadline', design: 'monospaced' }),
  lineLimit({ min: 3, max: 6 }),
];

interface TtsEngineEditorProps {
  engine: HttpTtsEngineRecord | null;
  onClose: () => void;
  onSave: (draft: HttpTtsEngineInput) => void;
  onDelete: () => void;
}

export function TtsEngineEditor({ engine, onClose, onSave, onDelete }: TtsEngineEditorProps) {
  const theme = useAppTheme();
  const name = useNativeState(engine?.name ?? '');
  const url = useNativeState(engine?.url ?? '');
  const headers = useNativeState(engine?.headers ?? '');
  // 切回 GET 时只隐藏输入框，保留用户填写的 POST 模板。
  const body = useNativeState(engine?.body ?? DEFAULT_HTTP_TTS_BODY);
  const [method, setMethod] = useState<HttpTtsMethod>(engine?.method ?? 'GET');

  const save = () => {
    onSave({ name: name.get(), url: url.get(), method, headers: headers.get(), body: body.get() });
  };

  return (
    <NavigationStack
      modifiers={[
        preferredColorScheme(theme.scheme),
        presentationDetents(['large']),
        presentationDragIndicator('visible'),
      ]}
    >
      <Toolbar
        modifiers={[
          navigationTitle(engine ? '编辑引擎' : '新建引擎'),
          navigationBarTitleDisplayMode('inline'),
        ]}
      >
        <Form modifiers={[scrollDismissesKeyboard('interactively')]}>
          <Section title="引擎名称">
            <TextField
              text={name}
              placeholder="可选，例如本地 TTS 服务"
              modifiers={[accessibilityLabel('引擎名称'), autocorrectionDisabled()]}
            />
          </Section>
          <Section
            title="请求方法与接口地址"
            footer={
              <Text>
                {method === 'GET'
                  ? `将正文放在地址中，正文较长时建议改用 POST。\n${HTTP_TTS_PLACEHOLDER_HINT}`
                  : '在下方的请求体中填写正文模板。'}
              </Text>
            }
          >
            <Picker
              label="请求方法"
              selection={method}
              onSelectionChange={setMethod}
              modifiers={[pickerStyle('segmented')]}
            >
              {HTTP_TTS_METHOD_ORDER.map((value) => (
                <Text key={value} modifiers={[tag(value)]}>
                  {value}
                </Text>
              ))}
            </Picker>
            <TextField
              text={url}
              axis="vertical"
              placeholder={
                method === 'GET'
                  ? 'https://example.com/tts?text={text}&speed={speed}'
                  : 'https://example.com/tts'
              }
              modifiers={[
                ...rawTextModifiers,
                keyboardType('url'),
                lineLimit({ min: 1, max: 3 }),
                accessibilityLabel('接口地址'),
              ]}
            />
          </Section>
          <Section
            title="请求头（可选）"
            footer={<Text>填写 JSON 对象，值可用单行字符串或数字。</Text>}
          >
            <TextField
              text={headers}
              axis="vertical"
              placeholder='{"Authorization":"Bearer ..."}'
              modifiers={[...templateModifiers, accessibilityLabel('请求头')]}
            />
          </Section>
          {method === 'POST' ? (
            <Section title="请求体" footer={<Text>{HTTP_TTS_PLACEHOLDER_HINT}</Text>}>
              <TextField
                text={body}
                axis="vertical"
                placeholder={DEFAULT_HTTP_TTS_BODY}
                modifiers={[...templateModifiers, accessibilityLabel('请求体')]}
              />
            </Section>
          ) : null}
          {engine ? (
            <Section>
              <Button label="删除引擎" systemImage="trash" role="destructive" onPress={onDelete} />
            </Section>
          ) : null}
        </Form>
        <Toolbar.Content>
          <ToolbarItem placement="cancellationAction">
            <Button label="取消" role="cancel" onPress={onClose} />
          </ToolbarItem>
          <ToolbarItem placement="confirmationAction">
            <Button label={engine ? '保存' : '添加'} onPress={save} />
          </ToolbarItem>
          <ToolbarItem placement="keyboard">
            <Button label="收起键盘" onPress={Keyboard.dismiss} />
          </ToolbarItem>
        </Toolbar.Content>
      </Toolbar>
    </NavigationStack>
  );
}
