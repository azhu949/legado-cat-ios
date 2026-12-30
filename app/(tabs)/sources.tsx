import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { useFocusEffect, useIsFocused, useRouter, useScrollToTop } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  type ListRenderItemInfo,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { TextButton } from '@/components/ui/TextButton';
import { BookshelfEmptyState } from '@/features/bookshelf/components/BookshelfEmptyState';
import { BookshelfSearchBar } from '@/features/bookshelf/components/BookshelfSearchBar';
import { decodeTextFile } from '@/features/local-books/txt/decoding';
import { SourceListItem } from '@/features/source/components/SourceListItem';
import { SourceRowMenu } from '@/features/source/components/SourceRowMenu';
import {
  SOURCE_GROUP_ALL,
  SOURCE_GROUP_UNGROUPED,
  SourcesHeaderActions,
} from '@/features/source/components/SourcesHeaderActions';
import {
  SOURCE_SELECTION_TOOLBAR_HEIGHT,
  SourcesSelectionToolbar,
} from '@/features/source/components/SourcesSelectionToolbar';
import { useSourcesData } from '@/features/sources/hooks/useSourcesData';
import { useStartupTabReady } from '@/hooks/useStartupSplash';
import {
  PRESERVE_LOCAL_SOURCE_STATE,
  SOURCE_FILE_MAX_BYTES,
  buildLegadoExport,
  deleteSources,
  importLegadoSources,
  moveSourcesToGroup,
  setSourcesEnabled,
  type BookSourceSortDirection,
  type BookSourceSortKey,
  type BookSourceSummary,
} from '@/services/bookSources';
import {
  defaultBookSourceSortDirection,
  loadBookSourceSortPreferences,
  queueBookSourceSortPreferencesSave,
} from '@/services/bookSourcePreferences';
import type { SourceHealthRecord } from '@/services/sourceHealth';
import { useAppStore } from '@/stores/appStore';
import { useAppTheme } from '@/theme';
import { getErrorMessage } from '@/utils/errors';

/**
 * 书源。
 *
 * 版式对齐书架：大标题与右上角玻璃胶囊随内容一起滚动，搜索收在胶囊里，
 * 列表标题旁可直接全选或多选，选取和批量操作共用底部悬浮工具栏。
 */
export default function SourcesScreen() {
  const theme = useAppTheme();
  const bootstrapStatus = useAppStore((state) => state.bootstrapStatus);
  const router = useRouter();
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const sourcesListRef = useRef<FlatList<BookSourceSummary>>(null);

  // 再次点击当前原生 Tab 时，按 iOS 列表的原生行为回到顶部。
  useScrollToTop(sourcesListRef);

  const [keyword, setKeyword] = useState('');
  const [sort, setSort] = useState<BookSourceSortKey>('weight');
  const [sortDirection, setSortDirection] = useState<BookSourceSortDirection>('desc');
  const [sortReady, setSortReady] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeGroup, setActiveGroup] = useState<string>(SOURCE_GROUP_ALL);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [actionBusy, setActionBusy] = useState(false);
  const pendingFileImportRef = useRef(false);
  const pendingImportTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const groupFilter =
    activeGroup === SOURCE_GROUP_ALL
      ? undefined
      : activeGroup === SOURCE_GROUP_UNGROUPED
        ? null
        : activeGroup;

  const { status, sources, groups, total, enabledCount, health, error, reload, setEnabled } =
    useSourcesData({
      ready: bootstrapStatus === 'ready' && sortReady,
      keyword,
      groupId: groupFilter,
      sort,
      sortDirection,
    });

  const groupNames = useMemo(() => {
    const map = new Map<string, string>();
    groups.forEach((group) => map.set(group.id, group.name));
    return map;
  }, [groups]);

  // 从测源等页面返回时列表可能已变化，只对当前结果中的书源执行操作。
  const selectedSourceIds = useMemo(
    () => (selectedIds.size ? sources.filter((s) => selectedIds.has(s.id)).map((s) => s.id) : []),
    [selectedIds, sources],
  );
  const canSelect = status === 'success' && sources.length > 0 && !actionBusy && !importing;
  const allSelected = sources.length > 0 && selectedSourceIds.length === sources.length;
  const hasFilters = keyword.trim().length > 0 || activeGroup !== SOURCE_GROUP_ALL;
  const isInitialLoading = status === 'idle' || (status === 'loading' && sources.length === 0);
  useStartupTabReady(!isInitialLoading);

  const activeGroupName =
    activeGroup === SOURCE_GROUP_UNGROUPED ? '未分组' : groupNames.get(activeGroup);
  const sectionTitle = keyword.trim().length > 0 ? '搜索结果' : (activeGroupName ?? '全部书源');

  const contentWidth =
    Math.min(width, theme.layout.maxContentWidth) - theme.layout.screenPadding * 2;

  const clearFilters = () => {
    setKeyword('');
    setActiveGroup(SOURCE_GROUP_ALL);
    setSelectedIds(new Set());
  };

  const handleKeywordChange = (value: string) => {
    setKeyword(value);
    setSelectedIds(new Set());
  };

  const handleGroupChange = (value: string) => {
    setActiveGroup(value);
    setSelectedIds(new Set());
  };

  const handleSortChange = (nextSort: BookSourceSortKey) => {
    const nextDirection = defaultBookSourceSortDirection(nextSort);
    setSort(nextSort);
    setSortDirection(nextDirection);
    queueBookSourceSortPreferencesSave({ sortKey: nextSort, sortDirection: nextDirection });
  };

  const handleSortDirectionChange = (nextDirection: BookSourceSortDirection) => {
    setSortDirection(nextDirection);
    queueBookSourceSortPreferencesSave({ sortKey: sort, sortDirection: nextDirection });
  };

  const closeSearch = () => {
    setSearchOpen(false);
    handleKeywordChange('');
  };

  const toggleSearch = () => {
    if (searchOpen) {
      closeSearch();
      return;
    }

    setSearchOpen(true);
  };

  const exitSelectMode = useCallback(() => {
    setSelectMode(false);
    setSelectedIds(new Set());
  }, []);

  const handleSourcePress = useCallback(
    (id: string) => {
      if (!selectMode) {
        router.push({ pathname: '/source/[id]', params: { id } });
        return;
      }

      setSelectedIds((previous) => {
        const next = new Set(previous);

        if (next.has(id)) {
          next.delete(id);
        } else {
          next.add(id);
        }

        return next;
      });
    },
    [router, selectMode],
  );

  const enterSelectMode = () => {
    Keyboard.dismiss();
    setSelectMode(true);
  };

  const toggleSelectAll = () => {
    enterSelectMode();
    setSelectedIds(allSelected ? new Set() : new Set(sources.map((source) => source.id)));
  };

  const invertSelection = () => {
    setSelectedIds((previous) => {
      const next = new Set<string>();
      for (const { id } of sources) {
        if (!previous.has(id)) {
          next.add(id);
        }
      }
      return next;
    });
  };

  const runSourceAction = useCallback(
    async (ids: string[], action: (ids: string[]) => Promise<void>) => {
      if (!canSelect || ids.length === 0) {
        return;
      }

      setActionBusy(true);
      try {
        await action(ids);
        await reload();
        exitSelectMode();
      } catch (error) {
        Alert.alert('操作失败', getErrorMessage(error));
      } finally {
        setActionBusy(false);
      }
    },
    [canSelect, exitSelectMode, reload],
  );

  const confirmDelete = useCallback(
    (ids: string[], name?: string) => {
      const target = name ? `「${name}」` : `选中的 ${ids.length} 个书源`;
      Alert.alert(
        '删除书源',
        `确定删除${target}？关联书籍会保留，但将解除与书源的关联。此操作不可撤销。`,
        [
          { text: '取消', style: 'cancel' },
          {
            text: '删除',
            style: 'destructive',
            onPress: () => void runSourceAction(ids, deleteSources),
          },
        ],
      );
    },
    [runSourceAction],
  );

  const handleImport = useCallback(async () => {
    if (importing) {
      return;
    }

    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (result.canceled) {
        return;
      }

      const asset = result.assets[0];

      if (!asset) {
        return;
      }

      if (Number.isFinite(asset.size) && (asset.size ?? 0) > SOURCE_FILE_MAX_BYTES) {
        Alert.alert(
          '书源文件过大',
          `单个书源文件不能超过 ${SOURCE_FILE_MAX_BYTES / 1024 / 1024}MB，请拆分文件后再导入。`,
        );
        return;
      }

      const lowerName = asset.name.toLowerCase();

      if (
        !lowerName.endsWith('.json') &&
        !lowerName.endsWith('.txt') &&
        !lowerName.endsWith('.js')
      ) {
        Alert.alert('暂不支持该格式', '请选择 Legado 导出的 JSON 书源文件或 JS 单文件书源。');
        return;
      }

      setImporting(true);
      const bytes = new Uint8Array(await new File(asset.uri).arrayBuffer());
      const decoded = decodeTextFile(bytes);
      const imported = await importLegadoSources(decoded.text, PRESERVE_LOCAL_SOURCE_STATE);

      setKeyword('');
      setActiveGroup(SOURCE_GROUP_ALL);
      // 清除筛选会自动重新查询，避免导入后再读取一次旧筛选结果。
      if (!hasFilters) {
        await reload();
      }

      Alert.alert(
        '导入完成',
        `新增 ${imported.imported} 个 · 更新 ${imported.updated} 个 · 跳过 ${imported.skipped} 个\n新建分组 ${imported.groupsCreated} 个`,
      );
    } catch (importError) {
      Alert.alert('导入失败', getErrorMessage(importError));
    } finally {
      setImporting(false);
    }
  }, [hasFilters, importing, reload]);

  useFocusEffect(
    useCallback(() => {
      if (bootstrapStatus !== 'ready' || sortReady) {
        return;
      }

      let active = true;
      void loadBookSourceSortPreferences().then((preferences) => {
        if (!active) {
          return;
        }

        setSort(preferences.sortKey);
        setSortDirection(preferences.sortDirection);
        setSortReady(true);
      });

      return () => {
        active = false;
      };
    }, [bootstrapStatus, sortReady]),
  );

  useFocusEffect(
    useCallback(
      () => () => {
        // 离开页面时取消尚未执行的选文件动作
        pendingFileImportRef.current = false;

        if (pendingImportTimerRef.current) {
          clearTimeout(pendingImportTimerRef.current);
          pendingImportTimerRef.current = null;
        }
      },
      [],
    ),
  );

  const handleImportOption = (option: 'file' | 'clipboard' | 'url' | 'scan') => {
    if (importing) {
      Alert.alert('正在导入', '请等待当前书源导入完成后再试。');
      return;
    }

    if (option === 'file') {
      if (pendingImportTimerRef.current) {
        clearTimeout(pendingImportTimerRef.current);
      }

      pendingFileImportRef.current = true;

      // 等原生菜单收起后再拉起系统文件选择器，避免在 iOS 上被关闭中的菜单抢占
      pendingImportTimerRef.current = setTimeout(() => {
        pendingImportTimerRef.current = null;

        if (!pendingFileImportRef.current) {
          return;
        }

        pendingFileImportRef.current = false;
        void handleImport();
      }, 350);
      return;
    }

    if (option === 'clipboard') {
      router.push({ pathname: '/source/import', params: { mode: 'clipboard' } });
      return;
    }

    if (option === 'url') {
      router.push('/source/import');
      return;
    }

    router.push('/source/scan');
  };

  const handleExport = useCallback(async () => {
    if (exporting) {
      return;
    }

    setExporting(true);

    try {
      const available = await Sharing.isAvailableAsync();

      if (!available) {
        Alert.alert('无法导出', '当前设备不支持系统分享');
        return;
      }

      const result = await buildLegadoExport();

      if (result.count === 0) {
        Alert.alert('没有可导出的书源');
        return;
      }

      const file = new File(Paths.cache, `legadocat-sources-${Date.now()}.json`);
      file.create({ overwrite: true });
      await file.write(result.json);

      await Sharing.shareAsync(file.uri, { mimeType: 'application/json' });
    } catch (exportError) {
      Alert.alert('导出失败', getErrorMessage(exportError));
    } finally {
      setExporting(false);
    }
  }, [exporting]);

  const handleToggle = useCallback(
    async (id: string, enabled: boolean) => {
      try {
        await setEnabled(id, enabled);
      } catch (toggleError) {
        Alert.alert('更新失败', getErrorMessage(toggleError));
      }
    },
    [setEnabled],
  );

  const renderSource = useCallback(
    ({ item, index }: ListRenderItemInfo<BookSourceSummary>) => (
      <SourceRow
        source={item}
        health={health[item.id]}
        groupName={item.groupId ? (groupNames.get(item.groupId) ?? null) : null}
        first={index === 0}
        last={index === sources.length - 1}
        selectable={selectMode}
        selected={selectedIds.has(item.id)}
        disabled={!canSelect}
        onPress={handleSourcePress}
        onToggle={handleToggle}
        onDelete={confirmDelete}
      />
    ),
    [
      canSelect,
      confirmDelete,
      groupNames,
      handleSourcePress,
      handleToggle,
      health,
      selectMode,
      selectedIds,
      sources.length,
    ],
  );

  const listHeader = (
    <View>
      <View style={[styles.header, { paddingTop: theme.spacing.md }]}>
        <AppText
          variant="largeTitle"
          numberOfLines={1}
          style={[styles.title, { marginRight: theme.spacing.md }]}
        >
          书源
        </AppText>

        {!selectMode ? (
          <SourcesHeaderActions
            groups={groups}
            activeGroup={activeGroup}
            onGroupChange={handleGroupChange}
            sortKey={sort}
            sortDirection={sortDirection}
            onSearch={toggleSearch}
            onImport={handleImportOption}
            onSortKeyChange={handleSortChange}
            onSortDirectionChange={handleSortDirectionChange}
            onExport={handleExport}
            onBatchTest={() => router.push('/source/batch-test')}
            onManageGroups={() => router.push('/source/groups')}
            onManageSubscriptions={() => router.push('/source/subscriptions')}
            onManageOrder={() => router.push('/source/order')}
          />
        ) : null}
      </View>

      {searchOpen ? (
        <View style={{ marginTop: theme.spacing.md }}>
          <BookshelfSearchBar
            value={keyword}
            onChangeText={handleKeywordChange}
            onCancel={closeSearch}
            placeholder="搜索书源名称、地址或注释"
            accessibilityLabel="搜索书源名称、地址或注释"
          />
        </View>
      ) : null}

      {importing ? (
        <View
          style={[
            styles.importing,
            {
              marginTop: theme.spacing.md,
              paddingHorizontal: theme.spacing.md,
              paddingVertical: theme.spacing.sm,
              borderRadius: theme.radius.sm,
              backgroundColor: theme.colors.accentSoft,
            },
          ]}
        >
          <ActivityIndicator size="small" color={theme.colors.accent} />
          <AppText variant="footnote" color="accent">
            正在解析并写入书源
          </AppText>
        </View>
      ) : null}

      <View
        style={[
          styles.sectionHeader,
          { marginTop: theme.spacing.sm, paddingLeft: theme.spacing.xs, gap: theme.spacing.sm },
        ]}
      >
        <AppText variant="footnote" color="secondaryLabel" style={styles.summary}>
          书源总数 {total} · 已启用 {enabledCount} · 分组 {groups.length}
        </AppText>
        {hasFilters && sources.length > 0 ? (
          <TextButton label="清除筛选" onPress={clearFilters} disabled={actionBusy} />
        ) : null}
      </View>

      {status === 'error' ? (
        <BookshelfEmptyState
          symbol="exclamationmark.triangle"
          title="书源加载失败"
          description={error ?? '请稍后重试'}
          actionLabel="重试"
          onAction={() => void reload()}
        />
      ) : isInitialLoading ? (
        <View style={[styles.loading, { paddingVertical: theme.spacing.huge }]}>
          <ActivityIndicator color={theme.colors.secondaryLabel} />
          <AppText variant="footnote" color="secondaryLabel">
            正在读取书源
          </AppText>
        </View>
      ) : sources.length === 0 ? (
        hasFilters ? (
          <BookshelfEmptyState
            symbol="magnifyingglass"
            title="没有符合条件的书源"
            description="换个关键词或分组再试试"
            actionLabel="清除筛选"
            onAction={clearFilters}
          />
        ) : (
          <BookshelfEmptyState
            symbol="antenna.radiowaves.left.and.right"
            title="还没有书源"
            description="导入 Legado 书源 JSON 后，可在这里搜索、分组与启停"
            actionLabel="导入书源"
            onAction={() => void handleImport()}
          />
        )
      ) : (
        <View
          style={[
            styles.sectionHeader,
            { marginTop: theme.spacing.md, marginBottom: theme.spacing.xs, gap: theme.spacing.sm },
          ]}
        >
          <View style={[styles.sectionTitle, { gap: theme.spacing.sm }]}>
            <AppText variant="title3" numberOfLines={1} style={styles.sectionTitleText}>
              {sectionTitle}
            </AppText>

            <AppText variant="footnote" color="secondaryLabel" numberOfLines={1}>
              {sources.length} 个
            </AppText>
          </View>

          {!selectMode ? (
            <View style={[styles.listActions, { gap: theme.spacing.sm }]}>
              <TextButton label="全选" onPress={toggleSelectAll} disabled={!canSelect} />
              <TextButton label="多选" onPress={enterSelectMode} disabled={!canSelect} />
            </View>
          ) : null}
        </View>
      )}
    </View>
  );

  const listFooter = (
    <View>
      {sources.length > 0 ? (
        <AppText
          variant="footnote"
          color="tertiaryLabel"
          style={{ marginTop: theme.spacing.sm, textAlign: 'center' }}
        >
          当前显示 {sources.length} 个 · 原始书源配置完整保留
        </AppText>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <FlatList
        ref={sourcesListRef}
        data={sources}
        keyExtractor={sourceKey}
        renderItem={renderSource}
        extraData={selectedIds}
        ListHeaderComponent={listHeader}
        ListFooterComponent={listFooter}
        initialNumToRender={12}
        maxToRenderPerBatch={8}
        windowSize={7}
        style={styles.root}
        // iOS 点按状态栏会把唯一启用的滚动列表滚到顶部。
        scrollsToTop={isFocused}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          styles.body,
          {
            maxWidth: theme.layout.maxContentWidth,
            paddingHorizontal: theme.layout.screenPadding,
            paddingTop: theme.spacing.xs,
            // 选择模式下底部多出悬浮工具栏，留够空间让最后一行能滚到它上方
            paddingBottom:
              theme.spacing.huge +
              (selectMode ? SOURCE_SELECTION_TOOLBAR_HEIGHT + theme.spacing.sm : 0),
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      />

      {selectMode ? (
        <View
          pointerEvents="box-none"
          // 悬浮 Tab 栏盖在页面底部；Tab 页的底部安全区已包含它的高度，工具栏整体浮在它上方
          style={[styles.toolbarDock, { bottom: insets.bottom + theme.spacing.sm }]}
        >
          <View style={{ width: contentWidth }}>
            <SourcesSelectionToolbar
              groups={groups}
              selectedCount={selectedSourceIds.length}
              canSelect={canSelect}
              allSelected={allSelected}
              busyLabel={actionBusy ? '正在处理' : null}
              onToggleAll={toggleSelectAll}
              onInvert={invertSelection}
              onDone={exitSelectMode}
              onEnable={() =>
                void runSourceAction(selectedSourceIds, (ids) => setSourcesEnabled(ids, true))
              }
              onDisable={() =>
                void runSourceAction(selectedSourceIds, (ids) => setSourcesEnabled(ids, false))
              }
              onTest={() =>
                router.push({
                  pathname: '/source/batch-test',
                  params: { ids: selectedSourceIds.join(',') },
                })
              }
              onMoveToGroup={(groupId) =>
                void runSourceAction(selectedSourceIds, (ids) => moveSourcesToGroup(ids, groupId))
              }
              onDelete={() => confirmDelete(selectedSourceIds)}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function sourceKey(source: BookSourceSummary) {
  return source.id;
}

interface SourceRowProps {
  source: BookSourceSummary;
  health?: SourceHealthRecord;
  groupName: string | null;
  first: boolean;
  last: boolean;
  selectable: boolean;
  selected: boolean;
  disabled: boolean;
  onPress: (id: string) => void;
  onToggle: (id: string, enabled: boolean) => void;
  onDelete: (ids: string[], name: string) => void;
}

// 把行内回调留在记忆化组件里，单项勾选或启停时复用其余可见行。
const SourceRow = memo(function SourceRow({
  source,
  health,
  groupName,
  first,
  last,
  selectable,
  selected,
  disabled,
  onPress,
  onToggle,
  onDelete,
}: SourceRowProps) {
  const theme = useAppTheme();
  return (
    <View
      style={{
        backgroundColor: theme.colors.surface,
        overflow: 'hidden',
        borderTopLeftRadius: first ? theme.radius.card : 0,
        borderTopRightRadius: first ? theme.radius.card : 0,
        borderBottomLeftRadius: last ? theme.radius.card : 0,
        borderBottomRightRadius: last ? theme.radius.card : 0,
      }}
    >
      <SourceListItem
        source={source}
        health={health}
        groupName={groupName}
        showDivider={!last}
        selectable={selectable}
        selected={selected}
        disabled={disabled}
        onPress={() => onPress(source.id)}
        onToggle={selectable ? undefined : (enabled) => onToggle(source.id, enabled)}
        trailingAction={
          <SourceRowMenu source={source} onDelete={() => onDelete([source.id], source.name)} />
        }
      />
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  body: {
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    flexShrink: 1,
  },
  summary: {
    flexShrink: 1,
  },
  listActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  importing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
  sectionTitleText: {
    flexShrink: 1,
  },
  loading: {
    alignItems: 'center',
    gap: 8,
  },
  toolbarDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
});
