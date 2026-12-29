import { Form, Host, Picker, ProgressView, Section, Text } from '@expo/ui/swift-ui';
import { pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';

import { useAppStore } from '@/stores/appStore';
import {
  FONT_SIZE_RANGE,
  READER_MODE_LABELS,
  READER_MODE_ORDER,
  READER_THEME_LABELS,
  READER_THEME_ORDER,
  useReaderSettingsStore,
} from '@/stores/readerSettingsStore';
import { useAppTheme } from '@/theme';

const FONT_SIZE_OPTIONS = Array.from(
  { length: FONT_SIZE_RANGE.max - FONT_SIZE_RANGE.min + 1 },
  (_, index) => FONT_SIZE_RANGE.min + index,
);

export default function ReaderSettingsScreen() {
  const theme = useAppTheme();
  const ready = useAppStore((state) => state.bootstrapStatus === 'ready');
  const mode = useReaderSettingsStore((state) => state.mode);
  const fontSize = useReaderSettingsStore((state) => state.fontSize);
  const readerTheme = useReaderSettingsStore((state) => state.theme);
  const setMode = useReaderSettingsStore((state) => state.setMode);
  const setFontSize = useReaderSettingsStore((state) => state.setFontSize);
  const setReaderTheme = useReaderSettingsStore((state) => state.setTheme);

  return (
    <Host style={{ flex: 1 }} colorScheme={theme.scheme} seedColor={theme.colors.accent}>
      {ready ? (
        <Form>
          <Section
            title="阅读"
            footer={<Text>设置会立即保存，并在下次打开阅读页时继续生效。</Text>}
          >
            <Picker
              label="翻页模式"
              selection={mode}
              onSelectionChange={setMode}
              modifiers={[pickerStyle('menu')]}
            >
              {READER_MODE_ORDER.map((value) => (
                <Text key={value} modifiers={[tag(value)]}>
                  {READER_MODE_LABELS[value]}
                </Text>
              ))}
            </Picker>
            <Picker
              label="正文字号"
              selection={fontSize}
              onSelectionChange={setFontSize}
              modifiers={[pickerStyle('menu')]}
            >
              {FONT_SIZE_OPTIONS.map((size) => (
                <Text key={size} modifiers={[tag(size)]}>{`${size} pt`}</Text>
              ))}
            </Picker>
            <Picker
              label="阅读主题"
              selection={readerTheme}
              onSelectionChange={setReaderTheme}
              modifiers={[pickerStyle('menu')]}
            >
              {READER_THEME_ORDER.map((value) => (
                <Text key={value} modifiers={[tag(value)]}>
                  {READER_THEME_LABELS[value]}
                </Text>
              ))}
            </Picker>
          </Section>
        </Form>
      ) : (
        <ProgressView>
          <Text>正在读取阅读设置</Text>
        </ProgressView>
      )}
    </Host>
  );
}
