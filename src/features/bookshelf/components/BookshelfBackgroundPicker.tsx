import {
  Button,
  HStack,
  Image,
  Menu,
  Picker,
  ProgressView,
  RNHostView,
  ScrollView,
  Section,
  Spacer,
  Text,
  VStack,
  ZStack,
} from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityLabel,
  background,
  buttonStyle,
  contentShape,
  disabled,
  font,
  foregroundStyle,
  frame,
  labelsHidden,
  listRowBackground,
  menuIndicator,
  padding,
  pickerStyle,
  shapes,
  tag,
} from '@expo/ui/swift-ui/modifiers';
import { Image as Preview } from 'expo-image';
import { useState } from 'react';
import { Alert, View, useWindowDimensions } from 'react-native';

import { useBookshelfStore } from '@/stores/bookshelfStore';
import { useAppTheme, type ColorSchemeName } from '@/theme';
import {
  BOOKSHELF_ILLUSTRATIONS,
  findIllustration,
  type BackgroundAction,
  type BackgroundChoice,
} from '@/theme/bookshelfBackgrounds';
import { useReaderPageTheme } from '@/theme/ReaderPageTheme';

export function BookshelfBackgroundPicker() {
  const { colors, radius, spacing, scheme } = useAppTheme();
  // 分段选择只切换正在编辑的背景，不改变应用外观。
  const [editing, setEditing] = useState<ColorSchemeName>(scheme);
  const previewTheme = useReaderPageTheme(editing);
  const paper = editing === scheme ? colors.background : previewTheme.colors.background;
  const { choice, photoUri } = useBookshelfStore((state) => state.backgrounds[editing]);
  const busy = useBookshelfStore((state) => state.changingBackground);
  const changeBackground = useBookshelfStore((state) => state.changeBackground);
  const { width } = useWindowDimensions();
  const tileWidth = Math.min(104, Math.max(72, Math.floor((width - 104) / 3)));
  const tileHeight = Math.round(tileWidth * 1.32);
  const period = editing === 'light' ? '日间' : '夜间';
  const current =
    choice === 'plain' ? '主题色' : choice === 'photo' ? '自选照片' : findIllustration(choice).name;

  const change = (action: BackgroundAction) => {
    if (action === choice) return;
    void changeBackground(editing, action).catch(() => {
      Alert.alert(`无法更改${period}背景`, '已保留原来的背景，请稍后重试。');
    });
  };

  function option(id: BackgroundChoice, name: string, source?: number | string) {
    const selected = id === choice;
    const photoMenu = id === 'photo' && selected;
    const modifiers = [
      buttonStyle('plain'),
      accessibilityLabel(`${period}背景，${name}`),
      ...(selected ? [accessibilityAddTraits(['isSelected'])] : []),
    ];
    const label = (
      <VStack spacing={spacing.sm} modifiers={[contentShape(shapes.rectangle())]}>
        <ZStack alignment="bottomTrailing">
          <ZStack>
            <RNHostView matchContents>
              <View
                collapsable={false}
                pointerEvents="none"
                accessibilityElementsHidden
                style={{
                  width: tileWidth,
                  height: tileHeight,
                  overflow: 'hidden',
                  borderRadius: radius.sm,
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected ? colors.accent : colors.separator,
                  backgroundColor: paper,
                }}
              >
                {source ? (
                  <Preview
                    accessible={false}
                    source={source}
                    cachePolicy={id === 'photo' ? 'none' : 'disk'}
                    enforceEarlyResizing={id === 'photo'}
                    contentFit="cover"
                    contentPosition={id === 'photo' ? 'center' : 'top right'}
                    recyclingKey={String(source)}
                    style={{ width: '100%', height: '100%' }}
                  />
                ) : null}
              </View>
            </RNHostView>
            {!source ? (
              <Image
                systemName={id === 'photo' ? 'photo.badge.plus' : 'paintpalette'}
                color={previewTheme.colors.accent}
              />
            ) : null}
          </ZStack>
          {selected ? (
            <Image
              systemName="checkmark.circle.fill"
              color={colors.accent}
              size={20}
              modifiers={[background(colors.background, shapes.circle()), padding({ all: 6 })]}
            />
          ) : null}
        </ZStack>
        <HStack spacing={spacing.xs}>
          <Text
            modifiers={[
              font({ textStyle: 'footnote', weight: selected ? 'semibold' : 'regular' }),
              foregroundStyle(selected ? colors.accent : colors.label),
            ]}
          >
            {name}
          </Text>
          {photoMenu ? <Image systemName="chevron.down" size={11} color={colors.accent} /> : null}
        </HStack>
      </VStack>
    );
    if (photoMenu) {
      return (
        <Menu key={id} label={label} modifiers={[...modifiers, menuIndicator('hidden')]}>
          <Button label="更换照片" systemImage="photo" onPress={() => change('pick')} />
          <Button
            label="移除自选照片"
            systemImage="trash"
            role="destructive"
            onPress={() => change('remove')}
          />
        </Menu>
      );
    }
    return (
      <Button
        key={id}
        modifiers={modifiers}
        onPress={() => change(id === 'photo' && !photoUri ? 'pick' : id)}
      >
        {label}
      </Button>
    );
  }

  return (
    <Section
      header={
        <HStack modifiers={[foregroundStyle(colors.secondaryLabel)]}>
          <Text>书架背景</Text>
          <Spacer />
          {busy ? <ProgressView /> : <Text>{`${period} · ${current}`}</Text>}
        </HStack>
      }
      footer={
        <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>
          随书架外观自动切换。自选照片不随应用内备份导出。
        </Text>
      }
    >
      <VStack spacing={spacing.lg} modifiers={[listRowBackground(colors.fill), disabled(!!busy)]}>
        <Picker
          label="编辑背景"
          selection={editing}
          onSelectionChange={setEditing}
          modifiers={[pickerStyle('segmented'), labelsHidden()]}
        >
          <Text modifiers={[tag('light')]}>日间</Text>
          <Text modifiers={[tag('dark')]}>夜间</Text>
        </Picker>
        <ScrollView
          axes="horizontal"
          showsIndicators={false}
          modifiers={[frame({ minHeight: tileHeight + 30 })]}
        >
          <HStack spacing={spacing.md} alignment="top">
            {BOOKSHELF_ILLUSTRATIONS.map((item) => option(item.id, item.name, item[editing]))}
            {option('plain', '主题色')}
            {option('photo', photoUri ? '自选照片' : '选照片', photoUri)}
          </HStack>
        </ScrollView>
      </VStack>
    </Section>
  );
}
