import {
  BottomSheet,
  Button,
  Form,
  HStack,
  Image,
  Menu,
  NavigationStack,
  Picker,
  ProgressView,
  RNHostView,
  ScrollView,
  Section,
  Spacer,
  Text,
  Toolbar,
  ToolbarItem,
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
  listRowSeparatorTint,
  menuIndicator,
  navigationBarTitleDisplayMode,
  navigationTitle,
  padding,
  pickerStyle,
  preferredColorScheme,
  presentationBackground,
  presentationDetents,
  presentationDragIndicator,
  scrollContentBackground,
  shapes,
  tag,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { Image as Preview } from 'expo-image';
import { useState } from 'react';
import { Alert, View, useWindowDimensions } from 'react-native';

import { useBookshelfStore } from '@/stores/bookshelfStore';
import { useThemeStore } from '@/stores/themeStore';
import { getColors, useAppTheme, type ColorSchemeName } from '@/theme';
import {
  BOOKSHELF_ILLUSTRATIONS,
  type BackgroundAction,
  type BackgroundChoice,
} from '@/theme/bookshelfBackgrounds';
import { useReaderPageTheme } from '@/theme/ReaderPageTheme';

interface BackgroundPickerProps {
  scope: 'bookshelf' | 'profile';
  rowColor: string;
}

interface BackgroundOption {
  id: BackgroundChoice;
  name: string;
  source?: number | string;
}

function useBackgroundOptions(scope: BackgroundPickerProps['scope'], period: ColorSchemeName) {
  const { choice, photoUri } = useBookshelfStore((state) =>
    scope === 'profile' ? state.profileBackgrounds[period] : state.backgrounds[period],
  );
  const options: BackgroundOption[] =
    scope === 'profile'
      ? [
          {
            id: 'maple',
            name: '风景插画',
            source:
              period === 'dark'
                ? require('../../../../assets/images/profile-landscape-night.webp')
                : require('../../../../assets/images/profile-landscape-day.webp'),
          },
        ]
      : BOOKSHELF_ILLUSTRATIONS.map((item) => ({
          id: item.id,
          name: item.name,
          source: item[period],
        }));
  options.push({ id: 'plain', name: '纯色' });
  options.push({ id: 'photo', name: photoUri ? '自选照片' : '选照片', source: photoUri });
  return { options, choice };
}

function BackgroundPreview({
  option,
  paper,
  width,
  height,
  selected = false,
}: {
  option: BackgroundOption;
  paper: string;
  width: number;
  height: number;
  selected?: boolean;
}) {
  const { colors, radius, layout } = useAppTheme();
  const { source, id } = option;
  return (
    <RNHostView matchContents>
      <View
        collapsable={false}
        pointerEvents="none"
        accessibilityElementsHidden
        style={{
          width,
          height,
          overflow: 'hidden',
          borderRadius: width < layout.minTouchTarget ? radius.xs : radius.sm,
          borderWidth: selected ? 2 : 1,
          borderColor: selected ? colors.accent : colors.separator,
          backgroundColor: paper,
        }}
      >
        {source ? (
          <Preview
            accessible={false}
            source={source}
            cachePolicy={id === 'photo' ? 'none' : 'memory'}
            enforceEarlyResizing={id === 'photo'}
            contentFit="cover"
            contentPosition={id === 'photo' ? 'center' : 'top right'}
            recyclingKey={String(source)}
            style={{ width: '100%', height: '100%' }}
          />
        ) : null}
      </View>
    </RNHostView>
  );
}

export function BookshelfBackgroundPicker({ scope, rowColor }: BackgroundPickerProps) {
  const { colors, spacing, scheme, layout } = useAppTheme();
  const [open, setOpen] = useState(false);
  const { options, choice } = useBackgroundOptions(scope, scheme);
  const current = options.find((item) => item.id === choice) ?? options[0];
  const title = scope === 'profile' ? '「我的」背景' : '书架背景';
  const period = scheme === 'light' ? '日间' : '夜间';

  return (
    <BottomSheet
      isPresented={open}
      onIsPresentedChange={setOpen}
      modifiers={[listRowBackground(rowColor), listRowSeparatorTint(colors.separator)]}
      anchor={
        <Button
          onPress={() => setOpen(true)}
          modifiers={[
            buttonStyle('plain'),
            accessibilityLabel(`${title}，${period}，${current.name}`),
          ]}
        >
          <HStack
            spacing={spacing.sm}
            modifiers={[
              frame({ minHeight: layout.minTouchTarget }),
              contentShape(shapes.rectangle()),
            ]}
          >
            <BackgroundPreview
              option={current}
              paper={colors.background}
              width={spacing.xxxl}
              height={spacing.xxl}
            />
            <Text modifiers={[foregroundStyle(colors.label)]}>{title}</Text>
            <Spacer minLength={0} />
            <Text
              modifiers={[
                font({ textStyle: 'subheadline' }),
                foregroundStyle(colors.secondaryLabel),
              ]}
            >
              {current.name}
            </Text>
            <Image systemName="chevron.right" size={spacing.md} color={colors.secondaryLabel} />
          </HStack>
        </Button>
      }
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
          <Form
            modifiers={[
              navigationTitle(title),
              navigationBarTitleDisplayMode('inline'),
              scrollContentBackground('hidden'),
              background(colors.background),
            ]}
          >
            <BackgroundEditor scope={scope} rowColor={rowColor} />
          </Form>
          <Toolbar.Content>
            <ToolbarItem placement="confirmationAction">
              <Button label="完成" onPress={() => setOpen(false)} />
            </ToolbarItem>
          </Toolbar.Content>
        </Toolbar>
      </NavigationStack>
    </BottomSheet>
  );
}

function BackgroundEditor({ scope, rowColor }: BackgroundPickerProps) {
  const { colors, spacing, scheme, layout } = useAppTheme();
  // 分段选择只切换正在编辑的背景，不改变应用外观。
  const [editing, setEditing] = useState<ColorSchemeName>(scheme);
  const followThemeColor = useThemeStore((state) => state.followThemeColor);
  const previewTheme = useReaderPageTheme(editing, false, followThemeColor);
  const paper = !followThemeColor
    ? getColors(editing).background
    : editing === scheme
      ? colors.background
      : previewTheme.colors.background;
  const previewAccent = followThemeColor ? previewTheme.colors.accent : getColors(editing).accent;
  const { choice, options } = useBackgroundOptions(scope, editing);
  const busy = useBookshelfStore((state) =>
    scope === 'profile' ? state.changingProfileBackground : state.changingBackground,
  );
  const changeBackground = useBookshelfStore((state) =>
    scope === 'profile' ? state.changeProfileBackground : state.changeBackground,
  );
  const { width, fontScale } = useWindowDimensions();
  const available = width - 2 * (layout.screenPadding + layout.cardPadding + spacing.md);
  const tileWidth = Math.max(72 * fontScale, Math.min(104, Math.floor(available / 3)));
  const tileHeight = Math.round(tileWidth * 0.8);
  const period = editing === 'light' ? '日间' : '夜间';

  const change = (action: BackgroundAction) => {
    if (action === choice) return;
    void changeBackground(editing, action).catch(() => {
      Alert.alert(`无法更改${period}背景`, '已保留原来的背景，请稍后重试。');
    });
  };

  function option(item: BackgroundOption) {
    const { id, name, source } = item;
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
            <BackgroundPreview
              option={item}
              paper={paper}
              width={tileWidth}
              height={tileHeight}
              selected={selected}
            />
            {!source ? (
              <Image
                systemName={id === 'photo' ? 'photo.badge.plus' : 'paintpalette'}
                color={previewAccent}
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
        onPress={() => change(id === 'photo' && !source ? 'pick' : id)}
      >
        {label}
      </Button>
    );
  }

  return (
    <Section
      footer={
        <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>
          日间和夜间背景分别保存。自选照片不包含在应用备份中。
        </Text>
      }
    >
      <VStack spacing={spacing.lg} modifiers={[listRowBackground(rowColor), disabled(!!busy)]}>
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
          modifiers={[frame({ minHeight: tileHeight + spacing.xxxl * fontScale })]}
        >
          <HStack spacing={spacing.md} alignment="top">
            {options.map(option)}
          </HStack>
        </ScrollView>
        {busy ? <ProgressView /> : null}
      </VStack>
    </Section>
  );
}
