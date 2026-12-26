import { Button, HStack, Host, Image, Menu, Picker, Section, Text } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  font,
  frame,
  menuOrder,
  pickerStyle,
  shapes,
  tag,
} from '@expo/ui/swift-ui/modifiers';
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';

import type { BookSourceGroup } from '@/domain';
import { BookshelfGlass } from '@/features/bookshelf/components/BookshelfGlass';
import type { BookSourceSortDirection, BookSourceSortKey } from '@/services/bookSources';
import { useAppTheme } from '@/theme';

/** 胶囊里每个按钮的点击区域边长，即 iOS 要求的 44pt 最小触控尺寸 */
const CONTROL_SIZE = 44;
/** 图标字号，与系统导航栏按钮一致 */
const ICON_POINT_SIZE = 17;

/** 分组菜单中对应全部书源和未分组书源的两个选项。 */
export const SOURCE_GROUP_ALL = '__all__';
export const SOURCE_GROUP_UNGROUPED = '__ungrouped__';

const SORT_LABELS: Record<BookSourceSortKey, { label: string; asc: string; desc: string }> = {
  weight: { label: '自定义顺序', asc: '权重低到高', desc: '权重高到低' },
  respondTime: { label: '响应时间', asc: '快的在前', desc: '慢的在前' },
  lastUpdateTime: { label: '更新时间', asc: '旧的在前', desc: '新的在前' },
};

type SystemImageName = NonNullable<ComponentProps<typeof Image>['systemName']>;

export type SourceImportOption = 'file' | 'clipboard' | 'url' | 'scan';

interface SourcesHeaderActionsProps {
  groups: readonly BookSourceGroup[];
  activeGroup: string;
  onGroupChange: (group: string) => void;
  sortKey: BookSourceSortKey;
  sortDirection: BookSourceSortDirection;
  onSearch: () => void;
  onImport: (option: SourceImportOption) => void;
  onSortKeyChange: (key: BookSourceSortKey) => void;
  onSortDirectionChange: (direction: BookSourceSortDirection) => void;
  onExport: () => void;
  onBatchTest: () => void;
  onManageGroups: () => void;
  onManageSubscriptions: () => void;
  onManageOrder: () => void;
}

/** 书源页右上角的玻璃胶囊，依次为搜索、分组筛选、导入和更多。 */
export function SourcesHeaderActions({
  groups,
  activeGroup,
  onGroupChange,
  sortKey,
  sortDirection,
  onSearch,
  onImport,
  onSortKeyChange,
  onSortDirectionChange,
  onExport,
  onBatchTest,
  onManageGroups,
  onManageSubscriptions,
  onManageOrder,
}: SourcesHeaderActionsProps) {
  const theme = useAppTheme();

  // 整个 44pt 方块都响应点击，不只是图标的笔画
  const renderIcon = (name: SystemImageName) => (
    <Image
      systemName={name}
      color={theme.colors.label}
      modifiers={[
        font({ size: ICON_POINT_SIZE, weight: 'medium' }),
        frame({ width: CONTROL_SIZE, height: CONTROL_SIZE }),
        contentShape(shapes.rectangle()),
      ]}
    />
  );

  return (
    <BookshelfGlass style={styles.capsule}>
      {/* 外层 ScrollView 已处理安全区，避免从二级页返回时离屏的图标被再次下推。 */}
      <Host
        style={styles.host}
        ignoreSafeArea="container"
        alignment="center"
        colorScheme={theme.scheme}
      >
        <HStack spacing={0}>
          <Button
            onPress={onSearch}
            modifiers={[buttonStyle('plain'), accessibilityLabel('搜索书源')]}
          >
            {renderIcon('magnifyingglass')}
          </Button>

          <Menu
            label={renderIcon(activeGroup === SOURCE_GROUP_ALL ? 'folder' : 'folder.fill')}
            modifiers={[menuOrder('fixed'), accessibilityLabel('筛选书源分组')]}
          >
            <Picker
              label="书源分组"
              selection={activeGroup}
              onSelectionChange={onGroupChange}
              modifiers={[pickerStyle('inline')]}
            >
              <Text modifiers={[tag(SOURCE_GROUP_ALL)]}>全部</Text>
              <Text modifiers={[tag(SOURCE_GROUP_UNGROUPED)]}>未分组</Text>
              {groups.map((group) => (
                <Text key={group.id} modifiers={[tag(group.id)]}>
                  {group.name}
                </Text>
              ))}
            </Picker>
          </Menu>

          <Menu label={renderIcon('plus')} modifiers={[accessibilityLabel('导入书源')]}>
            <Button
              label="从文件导入"
              systemImage="doc.badge.plus"
              onPress={() => onImport('file')}
            />
            <Button
              label="从剪贴板读取"
              systemImage="doc.on.clipboard"
              onPress={() => onImport('clipboard')}
            />
            <Button label="从地址导入" systemImage="link" onPress={() => onImport('url')} />
            <Button
              label="扫码导入"
              systemImage="qrcode.viewfinder"
              onPress={() => onImport('scan')}
            />
          </Menu>

          <Menu label={renderIcon('ellipsis')} modifiers={[accessibilityLabel('更多操作')]}>
            <Section>
              <Picker
                label="排序方式"
                systemImage="arrow.up.arrow.down"
                selection={sortKey}
                onSelectionChange={onSortKeyChange}
                modifiers={[pickerStyle('menu')]}
              >
                {Object.entries(SORT_LABELS).map(([key, { label }]) => (
                  <Text key={key} modifiers={[tag(key)]}>
                    {label}
                  </Text>
                ))}
              </Picker>

              <Picker
                label="排序方向"
                systemImage={sortDirection === 'asc' ? 'arrow.up' : 'arrow.down'}
                selection={sortDirection}
                onSelectionChange={onSortDirectionChange}
                modifiers={[pickerStyle('menu')]}
              >
                <Text modifiers={[tag('asc')]}>{SORT_LABELS[sortKey].asc}</Text>
                <Text modifiers={[tag('desc')]}>{SORT_LABELS[sortKey].desc}</Text>
              </Picker>
            </Section>

            <Section>
              <Button label="导出书源" systemImage="square.and.arrow.up" onPress={onExport} />
            </Section>

            <Section>
              <Button label="批量测源" systemImage="testtube.2" onPress={onBatchTest} />
              <Button label="分组管理" systemImage="folder" onPress={onManageGroups} />
              <Button
                label="书源订阅"
                systemImage="arrow.triangle.2.circlepath"
                onPress={onManageSubscriptions}
              />
              <Button label="排序管理" systemImage="arrow.up.arrow.down" onPress={onManageOrder} />
            </Section>
          </Menu>
        </HStack>
      </Host>
    </BookshelfGlass>
  );
}

const styles = StyleSheet.create({
  capsule: {
    borderRadius: CONTROL_SIZE / 2,
  },
  host: {
    width: CONTROL_SIZE * 4,
    height: CONTROL_SIZE,
  },
});
