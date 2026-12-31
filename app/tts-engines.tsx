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
  fixedSize,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  listRowBackground,
  listRowSeparatorTint,
  listStyle,
  scrollContentBackground,
  scrollDismissesKeyboard,
  shapes,
  tint,
  truncationMode,
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';

import { MimoTtsSection } from '@/features/reader/tts/MimoTtsSection';
import { TtsEngineEditor } from '@/features/reader/tts/TtsEngineEditor';
import { useTtsEnginesScreen } from '@/features/reader/tts/useTtsEnginesScreen';
import { useTtsFormStyles } from '@/features/reader/tts/useTtsFormStyles';
import type { HttpTtsEngineRecord } from '@/stores/readerSettingsStore';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';

function engineKey(engine: HttpTtsEngineRecord) {
  return engine.id;
}

// 列表只展示服务地址，完整的查询参数和模板留在编辑器中。
function endpointSummary(url: string) {
  try {
    const { host, pathname } = new URL(url);
    return pathname === '/' ? host : host + pathname;
  } catch {
    return '请检查接口地址';
  }
}

export default function TtsEnginesScreen() {
  return (
    <MainPageTheme>
      <TtsEnginesList />
    </MainPageTheme>
  );
}

function TtsEnginesList() {
  const { theme, colors, row, heading, caption } = useTtsFormStyles();
  const {
    engines,
    selectedId,
    setHttpTtsEngineId,
    editorOpen,
    editingEngine,
    openEditor,
    closeEditor,
    handleSave,
    handleDelete,
  } = useTtsEnginesScreen();

  const renderEngine = ({ item: engine }: { item: HttpTtsEngineRecord }) => {
    const title = engine.name || '未命名接口';
    const selected = selectedId === engine.id;
    const size = theme.layout.minTouchTarget;
    return (
      <HStack
        spacing={theme.spacing.md}
        modifiers={[
          listRowBackground(selected ? colors.accentSoft : colors.fill),
          listRowSeparatorTint(colors.separator),
        ]}
      >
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
            <HStack spacing={theme.spacing.xs}>
              <Text modifiers={[foregroundStyle(colors.label), lineLimit(1)]}>{title}</Text>
              <Image systemName="pencil" size={13} color={colors.secondaryLabel} />
            </HStack>
            <Text
              modifiers={[
                font({ textStyle: 'footnote' }),
                foregroundStyle(colors.secondaryLabel),
                lineLimit(1),
                truncationMode('middle'),
              ]}
            >
              {`${engine.method} · ${endpointSummary(engine.url)}`}
            </Text>
          </VStack>
        </Button>
        {selected ? (
          <HStack spacing={theme.spacing.xs} modifiers={[fixedSize()]}>
            <Image systemName="checkmark" color={colors.accent} />
            <Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(colors.accent)]}>
              已选
            </Text>
          </HStack>
        ) : (
          <Button
            onPress={() => setHttpTtsEngineId(engine.id)}
            modifiers={[
              buttonStyle('borderless'),
              fixedSize(),
              accessibilityLabel(`选择 HTTP 接口 ${title}`),
            ]}
          >
            <Text
              modifiers={[
                font({ textStyle: 'subheadline' }),
                frame({ minWidth: size, minHeight: size }),
              ]}
            >
              选择
            </Text>
          </Button>
        )}
      </HStack>
    );
  };

  return (
    <>
      <Stack.Screen options={mainPageStackOptions(theme)} />
      <Host
        style={{ flex: 1, backgroundColor: colors.background }}
        colorScheme={theme.scheme}
        seedColor={colors.accent}
      >
        <List
          modifiers={[
            listStyle('insetGrouped'),
            scrollContentBackground('hidden'),
            scrollDismissesKeyboard('interactively'),
            tint(colors.accent),
          ]}
        >
          <MimoTtsSection />
          <Section
            header={heading('HTTP 接口')}
            footer={caption(
              engines.length
                ? '在朗读面板切换到「HTTP 接口」后，将使用这里选中的接口。'
                : '添加后，在朗读面板选择「HTTP 接口」即可使用。',
            )}
          >
            <Button
              label="添加 HTTP 接口"
              systemImage="plus"
              onPress={() => openEditor(null)}
              modifiers={row}
            />
            {engines.length ? (
              <List.ForEach data={engines} keyExtractor={engineKey} recycling={false}>
                {renderEngine}
              </List.ForEach>
            ) : null}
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
