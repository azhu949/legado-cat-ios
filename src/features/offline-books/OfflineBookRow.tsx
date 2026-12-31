import {
  Button,
  HStack,
  Image,
  Menu,
  Picker,
  ProgressView,
  RNHostView,
  Spacer,
  Text,
  VStack,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  accessibilityValue,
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
  menuIndicator,
  menuOrder,
  monospacedDigit,
  pickerStyle,
  progressViewStyle,
  shapes,
  tag,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';

import { BookCover } from '@/features/bookshelf/components/BookCover';
import { coverToneIndex } from '@/features/bookshelf/utils/coverTone';
import { isBookOffline, type OfflineBookItem } from '@/services/offlineBooks';
import { useAppTheme } from '@/theme';
import { formatFileSize } from '@/utils/format';

import type { useOfflineBooksScreen } from './useOfflineBooksScreen';

type ScreenState = ReturnType<typeof useOfflineBooksScreen>;

interface OfflineBookRowProps {
  item: OfflineBookItem;
  row: ReturnType<ScreenState['getBookRow']>;
  busy: boolean;
}

const CHAPTER_PRESETS = [1, 5, 10, 20, 50, 100, 200, 500];

function ChapterCountMenu({ item, row, busy }: OfflineBookRowProps) {
  const { colors, layout, spacing } = useAppTheme();
  const needsCatalog = item.totalChapters === 0;
  const count = row.chapterLimit;
  const selection = needsCatalog || count < item.pendingChapters ? count : 0;
  const remaining =
    needsCatalog || item.pendingChapters === item.totalChapters
      ? '全部章节'
      : `剩余 ${item.pendingChapters} 章`;
  const value = selection ? `本次 ${selection} 章` : remaining;
  const options = CHAPTER_PRESETS.filter((preset) => needsCatalog || preset < item.pendingChapters);
  if (selection && !options.includes(selection)) {
    options.push(selection);
    options.sort((a, b) => a - b);
  }

  return (
    <Menu
      label={
        <HStack
          spacing={spacing.xs}
          modifiers={[
            frame({ minHeight: layout.minTouchTarget }),
            contentShape(shapes.rectangle()),
          ]}
        >
          <Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(colors.label)]}>
            {value}
          </Text>
          <Image systemName="chevron.down" size={11} color={colors.secondaryLabel} />
        </HStack>
      }
      modifiers={[
        buttonStyle('plain'),
        menuIndicator('hidden'),
        menuOrder('fixed'),
        disabled(busy),
        accessibilityLabel(`${item.title} 本次离线章数`),
        accessibilityValue(value),
      ]}
    >
      <Picker
        label="本次离线章数"
        selection={selection}
        onSelectionChange={row.selectChapterLimit}
        modifiers={[pickerStyle('inline')]}
      >
        <Text modifiers={[tag(0)]}>{remaining}</Text>
        {options.map((option) => (
          <Text key={option} modifiers={[tag(option)]}>{`${option} 章`}</Text>
        ))}
      </Picker>
      <Button label="自定义章数…" systemImage="number" onPress={row.onCustomChapterLimit} />
    </Menu>
  );
}

function CacheMenu({ item, row, busy }: OfflineBookRowProps) {
  const { colors, layout } = useAppTheme();
  const size = layout.minTouchTarget;

  return (
    <Menu
      label={
        <Image
          systemName="ellipsis"
          color={colors.accent}
          modifiers={[frame({ width: size, height: size }), contentShape(shapes.rectangle())]}
        />
      }
      modifiers={[
        buttonStyle('plain'),
        menuIndicator('hidden'),
        menuOrder('fixed'),
        accessibilityLabel(`管理 ${item.title} 的缓存`),
        disabled(busy),
      ]}
    >
      <Button label="导出缓存为 TXT" systemImage="square.and.arrow.up" onPress={row.onExport} />
      <Button label="清除缓存" systemImage="trash" role="destructive" onPress={row.onClear} />
    </Menu>
  );
}

function cacheDescription(item: OfflineBookItem, status: string) {
  if (!item.totalChapters) return '离线时自动加载目录';
  if (!item.cachedChapters) return `${status} · 共 ${item.totalChapters} 章`;

  const chapters = isBookOffline(item)
    ? `${status} · ${item.totalChapters} 章`
    : `已缓存 ${item.cachedChapters} / ${item.totalChapters} 章`;
  const outdated = item.outdatedChapters ? ` · ${status}` : '';
  return `${chapters} · ${formatFileSize(item.cachedBytes)}${outdated}`;
}

export function OfflineBookRow({ item, row, busy }: OfflineBookRowProps) {
  const theme = useAppTheme();
  const { colors, layout, spacing } = theme;
  const author = item.author || '未知作者';
  const { task, progress, startLabel, statusLabel, clearing, exporting } = row;
  // 任务完成后才会刷新整书统计，期间只显示本次任务的实时状态。
  const status = clearing ? '正在清除缓存' : exporting ? '正在导出' : task ? statusLabel : null;
  const meta = status ?? cacheDescription(item, statusLabel);
  const showProgress = task ? task.status === 'running' : !status && !isBookOffline(item);
  const detail = [font({ textStyle: 'footnote' }), foregroundStyle(colors.secondaryLabel)];

  function actionButton(label: string, onPress: () => void, isDisabled: boolean) {
    return (
      <Button
        onPress={onPress}
        modifiers={[
          buttonStyle('plain'),
          disabled(isDisabled),
          accessibilityLabel(`${label} ${item.title}`),
        ]}
      >
        <Text
          modifiers={[
            font({ textStyle: 'subheadline', weight: 'semibold' }),
            foregroundStyle(colors.accent),
            frame({ minWidth: layout.minTouchTarget, minHeight: layout.minTouchTarget }),
            contentShape(shapes.rectangle()),
          ]}
        >
          {label}
        </Text>
      </Button>
    );
  }

  return (
    <VStack
      alignment="leading"
      spacing={spacing.xs}
      modifiers={[
        listRowBackground(colors.fill),
        listRowSeparatorTint(colors.separator),
        listRowInsets({
          top: spacing.md,
          bottom: startLabel && !status ? spacing.xs : spacing.md,
          leading: layout.cardPadding,
          trailing: layout.cardPadding,
        }),
      ]}
    >
      <HStack spacing={spacing.xs}>
        <Button
          onPress={row.onOpen}
          modifiers={[
            buttonStyle('plain'),
            accessibilityLabel(`打开 ${item.title}`),
            accessibilityValue(`${author}，${meta}`),
          ]}
        >
          <HStack
            spacing={spacing.md}
            modifiers={[
              frame({ maxWidth: Infinity, alignment: 'leading' }),
              contentShape(shapes.rectangle()),
            ]}
          >
            <RNHostView matchContents>
              <View collapsable={false} pointerEvents="none" accessibilityElementsHidden>
                <BookCover
                  key={item.bookId}
                  title={item.title}
                  author={item.author ?? undefined}
                  coverUrl={item.coverUrl}
                  toneIndex={coverToneIndex(item.bookId, theme.coverTones.length)}
                  width={46}
                  height={66}
                  borderRadius={theme.radius.xs}
                />
              </View>
            </RNHostView>
            <VStack
              alignment="leading"
              spacing={spacing.xs}
              modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}
            >
              <Text
                modifiers={[
                  font({ textStyle: 'headline' }),
                  foregroundStyle(colors.label),
                  lineLimit(2),
                ]}
              >
                {item.title}
              </Text>
              <Text modifiers={[...detail, lineLimit(1)]}>{author}</Text>
              <Text
                modifiers={[
                  font({ textStyle: 'footnote' }),
                  foregroundStyle(status ? colors.accent : colors.secondaryLabel),
                  monospacedDigit(),
                  fixedSize({ horizontal: false, vertical: true }),
                ]}
              >
                {meta}
              </Text>
            </VStack>
          </HStack>
        </Button>
        {task ? (
          actionButton(task.canceling ? '取消中' : '取消', row.onCancel, task.canceling)
        ) : !status && item.cachedChapters > 0 ? (
          <CacheMenu item={item} row={row} busy={busy} />
        ) : null}
      </HStack>
      {progress !== null && showProgress ? (
        <ProgressView
          value={progress}
          modifiers={[
            progressViewStyle('linear'),
            tint(colors.accent),
            accessibilityLabel(`${item.title} ${task ? '本次离线进度' : '缓存进度'}`),
          ]}
        />
      ) : null}
      {startLabel && !status ? (
        <HStack spacing={spacing.sm}>
          {item.totalChapters === 0 || item.pendingChapters > 1 ? (
            <ChapterCountMenu key={item.bookId} item={item} row={row} busy={busy} />
          ) : (
            <Text modifiers={detail}>剩余 1 章</Text>
          )}
          <Spacer minLength={0} />
          {actionButton(startLabel, row.onStart, busy)}
        </HStack>
      ) : null}
    </VStack>
  );
}
