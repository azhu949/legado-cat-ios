import { Button, HStack, Host, Image, Menu, Picker, Section, Text } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  font,
  frame,
  pickerStyle,
  shapes,
  tag,
} from '@expo/ui/swift-ui/modifiers';
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';

import {
  BOOKSHELF_SORT_LABELS,
  BOOKSHELF_SORT_ORDER,
  type BookshelfLayout,
  type BookshelfSortKey,
  type BookshelfViewMode,
} from '@/stores/bookshelfStore';
import { useAppTheme } from '@/theme';
import { BookshelfGlass } from './BookshelfGlass';

/** 每个按钮的点击区域边长，即 iOS 要求的 44pt 最小触控尺寸 */
export const BOOKSHELF_CONTROL_SIZE = 44;
const ICON_POINT_SIZE = 17;

type SystemImageName = NonNullable<ComponentProps<typeof Image>['systemName']>;

interface BookshelfHeaderActionsProps {
  viewMode: BookshelfViewMode;
  shelfLayout: BookshelfLayout;
  sortKey: BookshelfSortKey;
  sortCustomized: boolean;
  onSearch: () => void;
  onImportFile: () => void;
  onImportUrl: () => void;
  onSelectBooks: () => void;
  onViewModeChange: (mode: BookshelfViewMode) => void;
  onLayoutChange: (layout: BookshelfLayout) => void;
  onSortKeyChange: (key: BookshelfSortKey | 'default') => void;
  onManageGroups: () => void;
}

/**
 * 网格与列表在标题旁直接切换，整页布局在「更多」中选择。
 */
export function BookshelfHeaderActions({
  viewMode,
  shelfLayout,
  sortKey,
  sortCustomized,
  onSearch,
  onImportFile,
  onImportUrl,
  onSelectBooks,
  onViewModeChange,
  onLayoutChange,
  onSortKeyChange,
  onManageGroups,
}: BookshelfHeaderActionsProps) {
  const theme = useAppTheme();

  // 整个 44pt 方块都响应点击，不只是图标的笔画
  const renderIcon = (name: SystemImageName) => (
    <Image
      systemName={name}
      color={theme.colors.label}
      modifiers={[
        font({ size: ICON_POINT_SIZE, weight: 'medium' }),
        frame({ width: BOOKSHELF_CONTROL_SIZE, height: BOOKSHELF_CONTROL_SIZE }),
        contentShape(shapes.rectangle()),
      ]}
    />
  );

  return (
    <BookshelfGlass style={styles.capsule}>
      <Host
        style={styles.host}
        ignoreSafeArea="container"
        alignment="center"
        colorScheme={theme.scheme}
      >
        <HStack spacing={0}>
          <Button
            onPress={onSearch}
            modifiers={[buttonStyle('plain'), accessibilityLabel('搜索书架')]}
          >
            {renderIcon('magnifyingglass')}
          </Button>

          <Button
            onPress={() => onViewModeChange(viewMode === 'grid' ? 'list' : 'grid')}
            modifiers={[
              buttonStyle('plain'),
              accessibilityLabel(
                viewMode === 'grid'
                  ? '当前为网格视图，点击切换到列表视图'
                  : '当前为列表视图，点击切换到网格视图',
              ),
            ]}
          >
            {renderIcon(viewMode === 'grid' ? 'list.bullet' : 'square.grid.2x2')}
          </Button>

          <Menu label={renderIcon('plus')} modifiers={[accessibilityLabel('添加书籍')]}>
            <Button
              label="导入 TXT / EPUB 文件"
              systemImage="doc.badge.plus"
              onPress={onImportFile}
            />
            <Button label="通过书籍链接导入" systemImage="link" onPress={onImportUrl} />
          </Menu>

          <Menu label={renderIcon('ellipsis')} modifiers={[accessibilityLabel('更多操作')]}>
            <Section>
              <Button label="选择书籍" systemImage="checkmark.circle" onPress={onSelectBooks} />
            </Section>

            <Section>
              <Picker
                label="书架布局"
                systemImage="rectangle.3.group"
                selection={shelfLayout}
                onSelectionChange={onLayoutChange}
                modifiers={[pickerStyle('menu')]}
              >
                <Text modifiers={[tag('classic')]}>经典</Text>
                <Text modifiers={[tag('maple')]}>原木</Text>
              </Picker>

              {/* 菜单样式：收成一行二级菜单，展开后当前排序带勾 */}
              <Picker
                label="排序方式"
                systemImage="arrow.up.arrow.down"
                selection={sortCustomized ? sortKey : 'default'}
                onSelectionChange={onSortKeyChange}
                modifiers={[pickerStyle('menu')]}
              >
                <Text modifiers={[tag('default')]}>
                  {sortCustomized
                    ? '跟随默认排序'
                    : `跟随默认排序（${BOOKSHELF_SORT_LABELS[sortKey]}）`}
                </Text>
                {BOOKSHELF_SORT_ORDER.map((key) => (
                  <Text key={key} modifiers={[tag(key)]}>
                    {BOOKSHELF_SORT_LABELS[key]}
                  </Text>
                ))}
              </Picker>

              <Button
                label="管理分组"
                systemImage="folder.badge.gearshape"
                onPress={onManageGroups}
              />
            </Section>
          </Menu>
        </HStack>
      </Host>
    </BookshelfGlass>
  );
}

const styles = StyleSheet.create({
  capsule: {
    borderRadius: BOOKSHELF_CONTROL_SIZE / 2,
  },
  host: {
    width: BOOKSHELF_CONTROL_SIZE * 4,
    height: BOOKSHELF_CONTROL_SIZE,
  },
});
