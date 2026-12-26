import { Button, Host, Image, Menu } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  contentShape,
  disabled,
  font,
  frame,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { useFocusEffect, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  Pressable,
  StyleSheet,
  View,
  type ListRenderItemInfo,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { BookshelfEmptyState } from '@/features/bookshelf/components/BookshelfEmptyState';
import { BookshelfGlass } from '@/features/bookshelf/components/BookshelfGlass';
import { SourceGlassIconButton } from '@/features/source/components/SourceGlassIconButton';
import {
  loadSourceOrder,
  updateSourceWeights,
  type BookSourceOrderItem,
} from '@/services/bookSources';
import { useAppTheme } from '@/theme';
import type { AsyncStatus } from '@/types';
import { getErrorMessage } from '@/utils/errors';

/** 玻璃胶囊里按钮的点击区域边长，即 iOS 要求的 44pt 最小触控尺寸 */
const CONTROL_SIZE = 44;
/** 图标字号，与系统导航栏按钮一致 */
const ICON_POINT_SIZE = 17;
/** 每行固定高度，拖拽时按位移换算目标位置 */
const ROW_HEIGHT = 60;
const DRAG_ICON = { ios: 'line.3.horizontal', android: 'drag_handle', web: 'drag_handle' } as const;
const UP_ICON = {
  ios: 'chevron.up',
  android: 'keyboard_arrow_up',
  web: 'keyboard_arrow_up',
} as const;
const DOWN_ICON = {
  ios: 'chevron.down',
  android: 'keyboard_arrow_down',
  web: 'keyboard_arrow_down',
} as const;

function orderKey(item: BookSourceOrderItem) {
  return item.id;
}

function getItemLayout(_: unknown, index: number) {
  return { length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index };
}

type QuickSortMode = 'weight' | 'name';

function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);

  if (!item) {
    return next;
  }

  next.splice(to, 0, item);
  return next;
}

interface DragInfo {
  item: BookSourceOrderItem;
  fromIndex: number;
  targetIndex: number;
  baseTop: number;
}

/**
 * 书源排序。
 *
 * 顺序由 book_sources.weight 决定：列表按 weight 倒序展示，
 * 上下箭头、拖拽与一键排序在顺序改变时写入连续递减的权重。
 */
export default function SourceOrderScreen() {
  const theme = useAppTheme();
  const router = useRouter();

  const [status, setStatus] = useState<AsyncStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [sources, setSources] = useState<BookSourceOrderItem[]>([]);
  const [groupNames, setGroupNames] = useState<Map<string, string>>(new Map());
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState<DragInfo | null>(null);

  const busyRef = useRef(false);
  const sourcesRef = useRef<BookSourceOrderItem[]>([]);
  const scrollOffsetRef = useRef(0);
  const dragInfoRef = useRef<{ fromIndex: number; currentTarget: number } | null>(null);
  const dragTranslateY = useMemo(() => new Animated.Value(0), []);

  const applySources = useCallback((next: BookSourceOrderItem[]) => {
    sourcesRef.current = next;
    setSources(next);
  }, []);

  const load = useCallback(async () => {
    setStatus((previous) => (previous === 'success' ? previous : 'loading'));

    try {
      const data = await loadSourceOrder();
      const names = new Map<string, string>();

      data.groups.forEach((group) => names.set(group.id, group.name));

      applySources(data.sources);
      setGroupNames(names);
      setError(null);
      setStatus('success');
    } catch (loadError) {
      setError(getErrorMessage(loadError));
      setStatus('error');
    }
  }, [applySources]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace('/(tabs)/sources');
  };

  const persistOrder = useCallback(
    async (previous: BookSourceOrderItem[], next: BookSourceOrderItem[]) => {
      // 重排只改变数组位置，每项仍带有原权重，未变动的行直接复用。
      const entries: { id: string; weight: number }[] = [];
      const normalized = next.map((source, index) => {
        const weight = next.length - index;
        if (source.weight === weight) {
          return source;
        }
        entries.push({ id: source.id, weight });
        return { ...source, weight };
      });

      if (entries.length === 0) {
        applySources(normalized);
        return;
      }

      busyRef.current = true;
      setBusy(true);
      applySources(normalized);

      try {
        await updateSourceWeights(entries);
      } catch (saveError) {
        applySources(previous);
        Alert.alert('保存排序失败', getErrorMessage(saveError));
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [applySources],
  );

  const move = useCallback(
    async (index: number, offset: -1 | 1) => {
      if (busyRef.current || dragInfoRef.current) {
        return;
      }

      const target = index + offset;
      const current = sourcesRef.current;
      const first = current[index];
      const second = current[target];

      if (!first || !second) {
        return;
      }

      const next = [...current];
      next[index] = second;
      next[target] = first;

      await persistOrder(current, next);
    },
    [persistOrder],
  );

  const handleQuickSort = useCallback(
    async (mode: QuickSortMode) => {
      if (busyRef.current || dragInfoRef.current) {
        return;
      }

      const current = sourcesRef.current;

      if (current.length < 2) {
        return;
      }

      // 同权重沿用数据库给出的顺序，避免用本地化名称比较重新排列刚导入的书源。
      const next = [...current].sort(
        mode === 'weight'
          ? (a, b) => b.weight - a.weight
          : (a, b) => a.name.localeCompare(b.name) || b.weight - a.weight,
      );

      if (next.every((source, index) => source === current[index])) {
        Alert.alert(
          mode === 'weight' ? '已是权重顺序' : '已是名称顺序',
          mode === 'weight' ? '当前书源已按权重从高到低排列。' : '当前书源已按名称升序排列。',
        );
        return;
      }

      await persistOrder(current, next);
    },
    [persistOrder],
  );

  const startDrag = useCallback(
    (index: number) => {
      if (busyRef.current || dragInfoRef.current) {
        return;
      }

      const current = sourcesRef.current;
      const item = current[index];

      if (!item) {
        return;
      }

      dragInfoRef.current = { fromIndex: index, currentTarget: index };
      dragTranslateY.setValue(0);
      setDrag({
        item,
        fromIndex: index,
        targetIndex: index,
        baseTop: index * ROW_HEIGHT - scrollOffsetRef.current,
      });
    },
    [dragTranslateY],
  );

  const updateDrag = useCallback(
    (dy: number) => {
      const info = dragInfoRef.current;

      if (!info) {
        return;
      }

      dragTranslateY.setValue(dy);
      const total = sourcesRef.current.length;
      const target = Math.min(Math.max(Math.round(info.fromIndex + dy / ROW_HEIGHT), 0), total - 1);

      if (target === info.currentTarget) {
        return;
      }

      info.currentTarget = target;
      setDrag((previous) => (previous ? { ...previous, targetIndex: target } : previous));
    },
    [dragTranslateY],
  );

  const finishDrag = useCallback(() => {
    const info = dragInfoRef.current;
    dragInfoRef.current = null;
    dragTranslateY.setValue(0);
    setDrag(null);

    if (!info || info.currentTarget === info.fromIndex) {
      return;
    }

    const current = sourcesRef.current;
    const next = moveItem(current, info.fromIndex, info.currentTarget);
    void persistOrder(current, next);
  }, [dragTranslateY, persistOrder]);

  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollOffsetRef.current = event.nativeEvent.contentOffset.y;
  }, []);

  const activeIndex = drag?.fromIndex;
  const controlsDisabled = busy || drag !== null;
  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<BookSourceOrderItem>) => (
      <OrderRow
        item={item}
        index={index}
        last={index === sources.length - 1}
        groupName={item.groupId ? (groupNames.get(item.groupId) ?? '未分组') : '未分组'}
        active={index === activeIndex}
        controlsDisabled={controlsDisabled}
        onMove={move}
        onDragStart={startDrag}
        onDragMove={updateDrag}
        onDragEnd={finishDrag}
      />
    ),
    [
      activeIndex,
      controlsDisabled,
      finishDrag,
      groupNames,
      move,
      sources.length,
      startDrag,
      updateDrag,
    ],
  );

  const dragGroupName =
    drag && drag.item.groupId ? (groupNames.get(drag.item.groupId) ?? '未分组') : '未分组';

  return (
    <Screen>
      <View style={[styles.headerRow, { paddingTop: theme.spacing.md }]}>
        <SourceGlassIconButton symbol="chevron.left" label="返回" onPress={goBack} />

        <OrderHeaderMenu
          onSort={handleQuickSort}
          unavailable={controlsDisabled || sources.length < 2}
        />
      </View>

      <AppText variant="largeTitle" style={{ marginTop: theme.spacing.md }}>
        排序管理
      </AppText>

      <AppText
        variant="footnote"
        color="tertiaryLabel"
        style={{
          marginTop: theme.spacing.sm,
          marginBottom: theme.spacing.lg,
          marginHorizontal: theme.spacing.xs,
        }}
      >
        拖动右侧手柄或使用上下箭头调整顺序，越靠前的书源越优先使用。
      </AppText>

      {status === 'error' ? (
        <BookshelfEmptyState
          symbol="exclamationmark.triangle"
          title="书源加载失败"
          description={error ?? '请稍后重试'}
          actionLabel="重试"
          onAction={() => void load()}
        />
      ) : status !== 'success' ? (
        <View style={[styles.loading, { paddingVertical: theme.spacing.huge }]}>
          <ActivityIndicator color={theme.colors.secondaryLabel} />
          <AppText variant="footnote" color="secondaryLabel">
            正在读取书源
          </AppText>
        </View>
      ) : sources.length === 0 ? (
        <BookshelfEmptyState
          symbol="antenna.radiowaves.left.and.right"
          title="还没有书源"
          description="导入书源后即可调整搜索顺序"
        />
      ) : (
        <>
          <View
            style={[
              styles.sectionHeader,
              { marginBottom: theme.spacing.md, marginHorizontal: theme.spacing.xs },
            ]}
          >
            <View style={[styles.sectionTitle, { gap: theme.spacing.sm }]}>
              <AppText variant="title3">书源顺序</AppText>
              <AppText variant="footnote" color="secondaryLabel">
                {sources.length} 个
              </AppText>
            </View>
            {busy ? (
              <ActivityIndicator
                color={theme.colors.secondaryLabel}
                accessibilityLabel="正在保存排序"
              />
            ) : null}
          </View>

          <Card padded={false} style={[styles.listWrapper, { marginBottom: theme.spacing.lg }]}>
            {/* 落点在透明列表下方独立移动，跨行时无需更新列表项。 */}
            {drag && drag.targetIndex !== drag.fromIndex ? (
              <View
                pointerEvents="none"
                style={[
                  styles.dropTarget,
                  {
                    top: drag.baseTop + (drag.targetIndex - drag.fromIndex) * ROW_HEIGHT,
                    backgroundColor: theme.colors.fill,
                  },
                ]}
              />
            ) : null}
            <FlatList
              data={sources}
              keyExtractor={orderKey}
              renderItem={renderItem}
              getItemLayout={getItemLayout}
              initialNumToRender={12}
              maxToRenderPerBatch={8}
              windowSize={7}
              style={styles.list}
              onScroll={handleScroll}
              scrollEventThrottle={16}
              scrollEnabled={drag === null}
              showsVerticalScrollIndicator={false}
            />

            {drag ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.overlayRow,
                  {
                    top: drag.baseTop,
                    paddingHorizontal: theme.layout.cardPadding,
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.accent,
                    borderRadius: theme.radius.md,
                    shadowColor: theme.colors.shadow,
                    transform: [{ translateY: dragTranslateY }],
                  },
                ]}
              >
                <AppText variant="footnote" color="accent" style={styles.orderIndex}>
                  {drag.targetIndex + 1}
                </AppText>

                <OrderLabel item={drag.item} groupName={dragGroupName} />

                <View style={styles.control}>
                  <SymbolView name={DRAG_ICON} size={18} tintColor={theme.colors.accent} />
                </View>
              </Animated.View>
            ) : null}
          </Card>
        </>
      )}
    </Screen>
  );
}

interface OrderHeaderMenuProps {
  onSort: (mode: QuickSortMode) => void;
  unavailable: boolean;
}

/** 排序管理右上角的玻璃菜单：按权重排序、按名称排序 */
const OrderHeaderMenu = memo(function OrderHeaderMenu({
  onSort,
  unavailable,
}: OrderHeaderMenuProps) {
  const theme = useAppTheme();

  return (
    <BookshelfGlass style={styles.actionCapsule}>
      <Host matchContents colorScheme={theme.scheme}>
        <Menu
          label={
            <Image
              systemName="arrow.up.arrow.down"
              color={theme.colors.label}
              modifiers={[
                font({ size: ICON_POINT_SIZE, weight: 'medium' }),
                frame({ width: CONTROL_SIZE, height: CONTROL_SIZE }),
                contentShape(shapes.rectangle()),
              ]}
            />
          }
          modifiers={[disabled(unavailable), accessibilityLabel('排序方式')]}
        >
          <Button
            label="按权重排序"
            systemImage="arrow.up.arrow.down"
            onPress={() => onSort('weight')}
          />
          <Button label="按名称排序" systemImage="textformat" onPress={() => onSort('name')} />
        </Menu>
      </Host>
    </BookshelfGlass>
  );
});

interface OrderRowProps {
  item: BookSourceOrderItem;
  index: number;
  last: boolean;
  groupName: string;
  active: boolean;
  controlsDisabled: boolean;
  onMove: (index: number, offset: -1 | 1) => void;
  onDragStart: (index: number) => void;
  onDragMove: (dy: number) => void;
  onDragEnd: () => void;
}

const OrderRow = memo(function OrderRow({
  item,
  index,
  last,
  groupName,
  active,
  controlsDisabled,
  onMove,
  onDragStart,
  onDragMove,
  onDragEnd,
}: OrderRowProps) {
  const theme = useAppTheme();
  const startPageYRef = useRef(0);

  return (
    <View
      style={[
        styles.row,
        { paddingHorizontal: theme.layout.cardPadding, opacity: active ? 0.25 : 1 },
      ]}
    >
      <AppText variant="footnote" color="tertiaryLabel" style={styles.orderIndex}>
        {index + 1}
      </AppText>

      <OrderLabel item={item} groupName={groupName} />

      <View style={styles.arrows}>
        <MoveButton
          up
          name={item.name}
          disabled={controlsDisabled || index === 0}
          onPress={() => onMove(index, -1)}
        />
        <MoveButton
          name={item.name}
          disabled={controlsDisabled || last}
          onPress={() => onMove(index, 1)}
        />
      </View>

      <View
        onStartShouldSetResponder={() => !controlsDisabled}
        onMoveShouldSetResponder={() => !controlsDisabled}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(event) => {
          startPageYRef.current = event.nativeEvent.pageY;
          onDragStart(index);
        }}
        onResponderMove={(event) => {
          onDragMove(event.nativeEvent.pageY - startPageYRef.current);
        }}
        onResponderRelease={onDragEnd}
        onResponderTerminate={onDragEnd}
        accessible
        accessibilityRole="button"
        accessibilityLabel={`拖动排序 ${item.name}`}
        accessibilityState={{ disabled: controlsDisabled }}
        style={[styles.control, controlsDisabled && styles.dimmed]}
      >
        <SymbolView name={DRAG_ICON} size={18} tintColor={theme.colors.tertiaryLabel} />
      </View>

      {!last ? (
        <View
          pointerEvents="none"
          style={[
            styles.divider,
            {
              left: theme.layout.cardPadding,
              height: theme.layout.hairline,
              backgroundColor: theme.colors.separator,
            },
          ]}
        />
      ) : null}
    </View>
  );
});

function OrderLabel({ item, groupName }: { item: BookSourceOrderItem; groupName: string }) {
  return (
    <View style={styles.rowText}>
      <AppText variant="body" numberOfLines={1}>
        {item.name}
      </AppText>
      <AppText variant="footnote" color="secondaryLabel" numberOfLines={1} style={styles.meta}>
        {groupName}
        {item.enabled ? '' : ' · 已停用'}
      </AppText>
    </View>
  );
}

function MoveButton({
  up = false,
  name,
  disabled,
  onPress,
}: {
  up?: boolean;
  name: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${up ? '上移' : '下移'} ${name}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.control, pressed && styles.dimmed]}
    >
      <SymbolView
        name={up ? UP_ICON : DOWN_ICON}
        size={14}
        weight="semibold"
        tintColor={disabled ? theme.colors.tertiaryLabel : theme.colors.label}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actionCapsule: {
    borderRadius: CONTROL_SIZE / 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexShrink: 1,
  },
  loading: {
    alignItems: 'center',
    gap: 8,
  },
  listWrapper: {
    flex: 1,
  },
  list: {
    flex: 1,
  },
  row: {
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  orderIndex: {
    width: 22,
    textAlign: 'center',
  },
  rowText: {
    flex: 1,
  },
  meta: {
    marginTop: 2,
  },
  arrows: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  control: {
    width: 34,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimmed: {
    opacity: 0.35,
  },
  dropTarget: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: ROW_HEIGHT,
  },
  divider: {
    position: 'absolute',
    right: 0,
    bottom: 0,
  },
  overlayRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
    zIndex: 10,
  },
});
