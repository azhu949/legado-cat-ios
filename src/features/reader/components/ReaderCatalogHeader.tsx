import { Image } from 'expo-image';
import { BookOpen, Ellipsis, X } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type { Book } from '@/domain';
import type { ReaderPanelColors } from '@/features/reader/components/ReaderSettingsControls';

const tabs = [
  { value: 'catalog', label: '目录', unit: '章' },
  { value: 'bookmarks', label: '书签', unit: '个' },
  { value: 'highlights', label: '划线', unit: '条' },
] as const;

export type CatalogTab = (typeof tabs)[number]['value'];

interface ReaderCatalogHeaderProps {
  book: Book;
  colors: ReaderPanelColors;
  tab: CatalogTab;
  counts: Record<CatalogTab, number | undefined>;
  busy: boolean;
  menuOpen: boolean;
  onToggleMenu?: () => void;
  onClose: () => void;
  onChangeTab: (tab: CatalogTab) => void;
}

export function ReaderCatalogHeader({
  book,
  colors,
  tab,
  counts,
  busy,
  menuOpen,
  onToggleMenu,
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
          </AppText>
        </View>
        {busy ? <ActivityIndicator size="small" color={colors.secondary} /> : null}
        {onToggleMenu ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="更多目录操作"
            accessibilityState={{ expanded: menuOpen }}
            onPress={onToggleMenu}
            style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          >
            <View style={[styles.circle, { backgroundColor: colors.control }]}>
              <Ellipsis size={18} color={colors.text} />
            </View>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="关闭目录"
          onPress={onClose}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <View style={[styles.circle, { backgroundColor: colors.control }]}>
            <X size={16} strokeWidth={2.5} color={colors.text} />
          </View>
        </Pressable>
      </View>
      <View accessibilityRole="tablist" style={styles.tabs}>
        {tabs.map(({ value, label, unit }) => {
          const active = tab === value;
          const count = counts[value];
          return (
            <Pressable
              key={value}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={count === undefined ? label : `${label}，共 ${count} ${unit}`}
              onPress={() => onChangeTab(value)}
              style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
            >
              <AppText
                variant="callout"
                numberOfLines={1}
                style={{
                  color: active ? colors.text : colors.secondary,
                  fontWeight: active ? '600' : '400',
                }}
              >
                {label}
              </AppText>
              {count !== undefined ? (
                <AppText
                  variant="caption1"
                  numberOfLines={1}
                  style={[styles.count, { color: colors.secondary }]}
                >
                  {count}
                </AppText>
              ) : null}
              {active ? (
                <View style={[styles.indicator, { backgroundColor: colors.accent }]} />
              ) : null}
            </Pressable>
          );
        })}
      </View>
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
    paddingLeft: 20,
    paddingRight: 10,
    paddingTop: 16,
    paddingBottom: 6,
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
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.55,
  },
  tabs: {
    flexDirection: 'row',
    paddingHorizontal: 8,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  count: {
    flexShrink: 1,
    fontVariant: ['tabular-nums'],
  },
  indicator: {
    position: 'absolute',
    bottom: 0,
    height: 3,
    width: 24,
    borderRadius: 2,
  },
});
