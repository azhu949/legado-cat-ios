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
  background,
  font,
  foregroundStyle,
  keyboardType,
  labelsHidden,
  lineLimit,
  navigationBarTitleDisplayMode,
  navigationTitle,
  pickerStyle,
  preferredColorScheme,
  presentationBackground,
  presentationDetents,
  presentationDragIndicator,
  scrollContentBackground,
  scrollDismissesKeyboard,
  tag,
  textInputAutocapitalization,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { useState, type ComponentProps } from 'react';
import { Keyboard } from 'react-native';

import { DEFAULT_HTTP_TTS_BODY } from '@/services/preferences';
import {
  HTTP_TTS_METHOD_ORDER,
  type HttpTtsEngineInput,
  type HttpTtsEngineRecord,
  type HttpTtsMethod,
} from '@/stores/readerSettingsStore';
import { HTTP_TTS_PLACEHOLDER_HINT } from './httpTts';
import { useTtsFormStyles } from './useTtsFormStyles';

const rawTextModifiers = [textInputAutocapitalization('never'), autocorrectionDisabled()];
const templateModifiers = [
  ...rawTextModifiers,
  font({ textStyle: 'subheadline', design: 'monospaced' }),
];

function EngineField({ placeholder, modifiers = [], ...props }: ComponentProps<typeof TextField>) {
  const { colors, row } = useTtsFormStyles();
  return (
    <TextField {...props} modifiers={[...row, foregroundStyle(colors.label), ...modifiers]}>
      <TextField.Placeholder>
        <Text modifiers={[foregroundStyle(colors.tertiaryLabel)]}>{placeholder}</Text>
      </TextField.Placeholder>
    </TextField>
  );
}

interface TtsEngineEditorProps {
  engine: HttpTtsEngineRecord | null;
  onClose: () => void;
  onSave: (draft: HttpTtsEngineInput) => void;
  onDelete: () => void;
}

export function TtsEngineEditor({ engine, onClose, onSave, onDelete }: TtsEngineEditorProps) {
  const { theme, colors, row, caption } = useTtsFormStyles();
  const name = useNativeState(engine?.name ?? '');
  const url = useNativeState(engine?.url ?? '');
  const headers = useNativeState(engine?.headers ?? '');
  // 切回 GET 时只隐藏输入框，保留用户填写的 POST 模板。
  const body = useNativeState(engine?.body ?? DEFAULT_HTTP_TTS_BODY);
  const [method, setMethod] = useState<HttpTtsMethod>(engine?.method ?? 'GET');
  const [showVariables, setShowVariables] = useState(false);

  const variables = (
    <Button
      label={showVariables ? '收起模板变量' : '查看模板变量'}
      systemImage={showVariables ? 'chevron.up' : 'chevron.down'}
      onPress={() => setShowVariables((visible) => !visible)}
      modifiers={row}
    />
  );

  const save = () => {
    onSave({ name: name.get(), url: url.get(), method, headers: headers.get(), body: body.get() });
  };

  return (
    <NavigationStack
      modifiers={[
        preferredColorScheme(theme.scheme),
        presentationBackground(colors.background),
        tint(colors.accent),
        presentationDetents(['large']),
        presentationDragIndicator('visible'),
      ]}
    >
      <Toolbar
        modifiers={[
          navigationTitle(engine ? '编辑 HTTP 接口' : '添加 HTTP 接口'),
          navigationBarTitleDisplayMode('inline'),
        ]}
      >
        <Form
          modifiers={[
            scrollContentBackground('hidden'),
            background(colors.background),
            scrollDismissesKeyboard('interactively'),
          ]}
        >
          <Section header={caption('接口名称（可选）')}>
            <EngineField
              text={name}
              placeholder="例如本地 TTS 服务"
              modifiers={[accessibilityLabel('接口名称'), autocorrectionDisabled()]}
            />
          </Section>
          <Section
            header={caption('请求方法与地址')}
            footer={caption(
              (method === 'GET' && showVariables ? `${HTTP_TTS_PLACEHOLDER_HINT}\n` : '') +
                (method === 'GET' ? '将正文放在地址中，正文较长时建议用 POST。' : '') +
                '接口需直接返回 MP3、WAV、M4A 或 OGG 音频，每段不超过 8 MB。',
            )}
          >
            <Picker
              label="请求方法"
              selection={method}
              onSelectionChange={setMethod}
              modifiers={[...row, pickerStyle('segmented'), labelsHidden()]}
            >
              {HTTP_TTS_METHOD_ORDER.map((value) => (
                <Text key={value} modifiers={[tag(value)]}>
                  {value}
                </Text>
              ))}
            </Picker>
            <EngineField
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
            {method === 'GET' ? variables : null}
          </Section>
          {method === 'POST' ? (
            <Section
              header={caption('请求体')}
              footer={showVariables ? caption(HTTP_TTS_PLACEHOLDER_HINT) : null}
            >
              <EngineField
                text={body}
                axis="vertical"
                placeholder={DEFAULT_HTTP_TTS_BODY}
                modifiers={[
                  ...templateModifiers,
                  lineLimit({ min: 3, max: 6 }),
                  accessibilityLabel('请求体'),
                ]}
              />
              {variables}
            </Section>
          ) : null}
          <Section
            header={caption('请求头（可选）')}
            footer={caption('填写 JSON 对象，值可用单行字符串或数字。')}
          >
            <EngineField
              text={headers}
              axis="vertical"
              placeholder='{"Authorization":"Bearer ..."}'
              modifiers={[
                ...templateModifiers,
                lineLimit({ min: 1, max: 6 }),
                accessibilityLabel('请求头'),
              ]}
            />
          </Section>
          {engine ? (
            <Section>
              <Button
                label="删除接口"
                systemImage="trash"
                role="destructive"
                onPress={onDelete}
                modifiers={row}
              />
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
