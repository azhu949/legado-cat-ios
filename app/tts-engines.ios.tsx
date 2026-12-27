import {
  BottomSheet,
  Button,
  Host,
  HStack,
  Image,
  List,
  Section,
  Text,
  VStack,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  listStyle,
  shapes,
  truncationMode,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';

import { TtsEngineEditor } from '@/features/reader/tts/TtsEngineEditor';
import { useTtsEnginesScreen } from '@/features/reader/tts/useTtsEnginesScreen';
import type { HttpTtsEngineRecord } from '@/stores/readerSettingsStore';
import { useAppTheme } from '@/theme';

function engineKey(engine: HttpTtsEngineRecord) {
  return engine.id;
}

export default function TtsEnginesScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const {
    engines,
    selectedId,
    setHttpTtsEngineId,
    goBack,
    editorOpen,
    editingEngine,
    openEditor,
    closeEditor,
    handleSave,
    handleDelete,
  } = useTtsEnginesScreen();
  const openCreate = () => openEditor(null);

  const renderEngine = ({ item: engine }: { item: HttpTtsEngineRecord }) => {
    const title = engine.name || '未命名接口';
    const size = theme.layout.minTouchTarget;
    return (
      <HStack spacing={theme.spacing.md}>
        <Button
          onPress={() => openEditor(engine)}
          modifiers={[buttonStyle('plain'), accessibilityLabel(`编辑引擎 ${title}`)]}
        >
          <VStack
            alignment="leading"
            spacing={theme.spacing.xs}
            modifiers={[
              frame({ maxWidth: Infinity, minHeight: size, alignment: 'leading' }),
              contentShape(shapes.rectangle()),
            ]}
          >
            <Text modifiers={[lineLimit(1)]}>{title}</Text>
            <Text
              modifiers={[
                font({ textStyle: 'footnote' }),
                foregroundStyle(theme.colors.secondaryLabel),
                lineLimit(1),
                truncationMode('middle'),
              ]}
            >
              {`${engine.method} · ${engine.url}`}
            </Text>
          </VStack>
        </Button>
        {selectedId === engine.id ? (
          <HStack spacing={theme.spacing.xs}>
            <Image systemName="checkmark" color={theme.colors.accent} />
            <Text
              modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(theme.colors.accent)]}
            >
              使用中
            </Text>
          </HStack>
        ) : (
          <Button
            onPress={() => setHttpTtsEngineId(engine.id)}
            modifiers={[buttonStyle('borderless'), accessibilityLabel(`设为当前引擎 ${title}`)]}
          >
            <Text modifiers={[font({ textStyle: 'subheadline' }), frame({ minHeight: size })]}>
              设为当前
            </Text>
          </Button>
        )}
      </HStack>
    );
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: '朗读引擎',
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
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button icon="plus" onPress={openCreate}>
          新建引擎
        </Stack.Toolbar.Button>
      </Stack.Toolbar>

      <Host style={{ flex: 1 }} colorScheme={theme.scheme} seedColor={theme.colors.accent}>
        <List modifiers={[listStyle('insetGrouped')]}>
          <Section
            title={engines.length ? 'HTTP 接口' : '还没有 HTTP 朗读引擎'}
            footer={
              <Text>
                {engines.length
                  ? '点引擎名称可编辑配置。'
                  : '添加后，在朗读面板选择「HTTP 接口」即可使用。'}
                接口需直接返回 MP3、WAV、M4A 或 OGG 音频，每段不超过 8 MB。
              </Text>
            }
          >
            {engines.length ? (
              <List.ForEach data={engines} keyExtractor={engineKey}>
                {renderEngine}
              </List.ForEach>
            ) : (
              <Button label="新建引擎" systemImage="plus" onPress={openCreate} />
            )}
          </Section>
        </List>
        <BottomSheet
          isPresented={editorOpen}
          onIsPresentedChange={(open) => {
            if (!open) closeEditor();
          }}
        >
          <TtsEngineEditor
            engine={editingEngine}
            onClose={closeEditor}
            onSave={handleSave}
            onDelete={handleDelete}
          />
        </BottomSheet>
      </Host>
    </>
  );
}
