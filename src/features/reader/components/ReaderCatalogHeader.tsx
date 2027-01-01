import { Button, Host, Image as SwiftImage, Menu, Section } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  contentShape,
  disabled,
  font,
  frame,
  menuIndicator,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { Image } from 'expo-image';
import { BookOpen } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type { Book } from '@/domain';
import {
  PanelCircleButton,
  ReaderSegmentedControl,
  type ReaderPanelColors,
} from '@/features/reader/components/ReaderSettingsControls';
import { layout, spacing } from '@/theme';

const tabs = [
  { value: 'catalog', label: '目录', unit: '章' },
  { value: 'bookmarks', label: '书签', unit: '个' },
  { value: 'highlights', label: '划线', unit: '条' },
] as const;

export type CatalogTab = (typeof tabs)[number]['value'];

interface CatalogMenuActions {
  onEdit?: () => void;
  online?: {
    cacheProgress?: string;
    onCache: () => void;
    onRefresh: () => void;
    onPay?: () => void;
    onSourceButton?: (longPress: boolean) => void;
    onCopyPlayUrl?: () => void;
    onClearCache: () => void;
  };
}

interface ReaderCatalogHeaderProps {
  book: Book;
  colors: ReaderPanelColors;
  tab?: CatalogTab;
  counts: Partial<Record<CatalogTab, number>>;
  busy: boolean;
  menu?: CatalogMenuActions;
  onClose: () => void;
  onChangeTab?: (tab: CatalogTab) => void;
}

function CatalogMenu({
  colors,
  busy,
  menu: { onEdit, online },
}: Pick<ReaderCatalogHeaderProps, 'colors' | 'busy'> & { menu: CatalogMenuActions }) {
  const onlineModifiers = [disabled(busy)];

  return (
    <Host
      style={styles.action}
      ignoreSafeArea="container"
      alignment="center"
      colorScheme={colors.dark ? 'dark' : 'light'}
    >
      <Menu
        label={
          <SwiftImage
            systemName="ellipsis"
            color={colors.text}
            modifiers={[
              font({ size: 19, weight: 'medium' }),
              frame({ width: layout.minTouchTarget, height: layout.minTouchTarget }),
              contentShape(shapes.rectangle()),
            ]}
          />
        }
        modifiers={[menuIndicator('hidden'), accessibilityLabel('更多目录操作')]}
      >
        <Button
          label="编辑正文"
          systemImage="square.and.pencil"
          modifiers={[disabled(!onEdit), accessibilityLabel('编辑本章正文')]}
          onPress={onEdit}
        />
        {online ? (
          <Section>
            <Button
              label={online.cacheProgress ?? '缓存全部'}
              systemImage="arrow.down.circle"
              modifiers={[
                ...onlineModifiers,
                accessibilityLabel(online.cacheProgress ?? '缓存全部章节'),
              ]}
              onPress={online.onCache}
            />
            <Button
              label="更新目录"
              systemImage="arrow.clockwise"
              modifiers={onlineModifiers}
              onPress={online.onRefresh}
            />
            {online.onPay ? (
              <Button
                label="购买/解锁"
                systemImage="lock.open"
                modifiers={[...onlineModifiers, accessibilityLabel('购买或解锁本章')]}
                onPress={online.onPay}
              />
            ) : null}
            {online.onSourceButton ? (
              <>
                <Button
                  label="书源按钮"
                  systemImage="hand.tap"
                  modifiers={onlineModifiers}
                  onPress={() => online.onSourceButton?.(false)}
                />
                <Button
                  label="书源按钮（长按）"
                  systemImage="hand.tap.fill"
                  modifiers={onlineModifiers}
                  onPress={() => online.onSourceButton?.(true)}
                />
              </>
            ) : null}
            {online.onCopyPlayUrl ? (
              <Button
                label="复制播放地址"
                systemImage="doc.on.doc"
                modifiers={onlineModifiers}
                onPress={online.onCopyPlayUrl}
              />
            ) : null}
            <Button
              label="清除缓存"
              systemImage="trash"
              role="destructive"
              modifiers={[...onlineModifiers, accessibilityLabel('清除正文缓存')]}
              onPress={() =>
                Alert.alert(
                  '清除缓存',
                  '将清除在线书未手动编辑的正文缓存，下次阅读时重新下载；手动编辑过的章节会保留。',
                  [
                    { text: '取消', style: 'cancel' },
                    { text: '清除', style: 'destructive', onPress: online.onClearCache },
                  ],
                )
              }
            />
          </Section>
        ) : null}
      </Menu>
    </Host>
  );
}

export function ReaderCatalogHeader({
  book,
  colors,
  tab,
  counts,
  busy,
  menu,
  onClose,
  onChangeTab,
}: ReaderCatalogHeaderProps) {
  const [failedCover, setFailedCover] = useState<string | null>(null);
  const cover = book.coverUrl;

  return (
    <View style={[styles.header, { borderBottomColor: colors.separator }]}>
      <View style={styles.book}>
        <View style={[styles.cover, { backgroundColor: colors.control }]}>
          {cover && cover !== failedCover ? (
            <Image
              source={{ uri: cover }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              onError={() => setFailedCover(cover)}
            />
          ) : (
            <BookOpen size={20} color={colors.secondary} />
          )}
        </View>
        <View style={styles.info}>
          <AppText
            variant="headline"
            accessibilityRole="header"
            numberOfLines={1}
            style={{ color: colors.text }}
          >
            {book.title}
          </AppText>
          <AppText variant="footnote" numberOfLines={1} style={{ color: colors.secondary }}>
            {book.author || '未知作者'}
            {!onChangeTab && counts.catalog !== undefined
              ? ` · ${busy ? '已解析' : '共'} ${counts.catalog} 章`
              : null}
          </AppText>
        </View>
        {busy ? <ActivityIndicator size="small" color={colors.secondary} /> : null}
        {menu ? <CatalogMenu colors={colors} busy={busy} menu={menu} /> : null}
        <View style={styles.action}>
          <PanelCircleButton colors={colors} symbol="xmark" label="关闭目录" onPress={onClose} />
        </View>
      </View>
      {tab && onChangeTab ? (
        <ReaderSegmentedControl
          colors={colors}
          accessibilityLabel="目录、书签与划线"
          options={tabs.map(({ value, label, unit }) => {
            const count = counts[value];
            return { value, label: count === undefined ? label : `${label} ${count}${unit}` };
          })}
          value={tab}
          onChange={onChangeTab}
          style={styles.tabs}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  book: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: layout.screenPadding,
    paddingRight: 10,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
  },
  cover: {
    width: 36,
    height: 48,
    borderRadius: 6,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
    marginHorizontal: 12,
    gap: 3,
  },
  action: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabs: {
    marginHorizontal: layout.cardPadding,
    marginBottom: spacing.md,
  },
});
