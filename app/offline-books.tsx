import { ChevronLeft, Download, Share } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Screen } from '@/components/ui/Screen';
import { SearchInput } from '@/components/ui/SearchInput';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { BookCover } from '@/features/bookshelf/components/BookCover';
import { coverToneIndex } from '@/features/bookshelf/utils/coverTone';
import {
  OFFLINE_FILTER_OPTIONS,
  useOfflineBooksScreen,
} from '@/features/offline-books/useOfflineBooksScreen';
import { useAppTheme } from '@/theme';
import { formatFileSize } from '@/utils/format';

export default function OfflineBooksScreen() {
  const theme = useAppTheme();
  const {
    goBack,
    summary,
    error,
    retry,
    keyword,
    setKeyword,
    filter,
    setFilter,
    filtering,
    filteredBooks,
    getBookRow,
    busy,
    hasActiveTasks,
    cancelingAll,
    cancelAll,
    canStartAll,
    handleStartAll,
    canExportAll,
    exportingAll,
    handleExportAll,
    canClearAll,
    clearingAll,
    handleClearAll,
  } = useOfflineBooksScreen();

  return (
    <Screen scroll>
      <View style={[styles.header, { paddingTop: theme.spacing.sm }]}>
        <View style={styles.headerSide}>
          <IconButton icon={ChevronLeft} label="返回" onPress={goBack} />
        </View>

        <AppText variant="headline">离线管理</AppText>

        <View style={styles.headerSide} />
      </View>

      {summary === null && error ? (
        <EmptyState
          icon={Download}
          title="离线书籍加载失败"
          description={error}
          actionLabel="重试"
          onActionPress={retry}
        />
      ) : summary === null ? (
        <View style={styles.centered}>
          <ActivityIndicator color={theme.colors.secondaryLabel} />
        </View>
      ) : summary.totalBooks === 0 ? (
        <EmptyState
          icon={Download}
          title="还没有在线书籍"
          description="加入书架的在线书可以在这里整本离线缓存，并管理已占用的空间。"
        />
      ) : (
        <>
          <Card style={{ marginTop: theme.spacing.md }}>
            <View style={styles.summaryRow}>
              <View style={styles.summaryCell}>
                <AppText variant="caption1" color="secondaryLabel">
                  已离线
                </AppText>
                <AppText variant="subheadline" style={{ marginTop: 2 }}>
                  {`${summary.offlineBooks} / ${summary.totalBooks} 本`}
                </AppText>
              </View>

              <View style={styles.summaryCell}>
                <AppText variant="caption1" color="secondaryLabel">
                  已缓存章节
                </AppText>
                <AppText variant="subheadline" style={{ marginTop: 2 }}>
                  {`${summary.cachedChapters} / ${summary.totalChapters} 章`}
                </AppText>
              </View>

              <View style={styles.summaryCell}>
                <AppText variant="caption1" color="secondaryLabel">
                  正文占用
                </AppText>
                <AppText variant="subheadline" style={{ marginTop: 2 }}>
                  {formatFileSize(summary.cachedBytes)}
                </AppText>
              </View>
            </View>

            <AppText
              variant="footnote"
              color="secondaryLabel"
              style={{ marginTop: theme.spacing.sm }}
            >
              整书离线会逐本串行补齐未缓存章节，取消后已下载的章节会保留。
            </AppText>
          </Card>

          <View
            style={{
              marginTop: theme.spacing.md,
              gap: theme.spacing.sm,
            }}
          >
            <SearchInput value={keyword} placeholder="搜索书名或作者" onChangeText={setKeyword} />
            <SegmentedControl
              options={OFFLINE_FILTER_OPTIONS}
              value={filter}
              onChange={setFilter}
            />
          </View>

          <View style={[styles.batchRow, { marginTop: theme.spacing.md }]}>
            <View style={styles.batchButton}>
              {hasActiveTasks ? (
                <AppButton
                  label={cancelingAll ? '取消中' : '取消全部'}
                  variant="secondary"
                  fullWidth
                  disabled={cancelingAll}
                  onPress={cancelAll}
                />
              ) : (
                <AppButton
                  label="全部离线"
                  icon={Download}
                  fullWidth
                  disabled={!canStartAll}
                  onPress={handleStartAll}
                />
              )}
            </View>

            <View style={styles.batchButton}>
              <AppButton
                label={exportingAll ? '导出中' : '导出缓存'}
                icon={Share}
                fullWidth
                disabled={!canExportAll}
                onPress={handleExportAll}
              />
            </View>
          </View>

          <View style={{ marginTop: theme.spacing.sm }}>
            <AppButton
              label={clearingAll ? '清除中' : '清除全部缓存'}
              variant="secondary"
              fullWidth
              disabled={!canClearAll}
              onPress={handleClearAll}
            />
          </View>

          <View style={{ marginTop: theme.layout.sectionGap }}>
            <View style={styles.listHeader}>
              <AppText
                variant="footnote"
                color="secondaryLabel"
                style={{ marginLeft: theme.spacing.xs }}
              >
                在线书籍
              </AppText>
              {filtering ? (
                <AppText variant="caption1" color="tertiaryLabel">
                  {`匹配 ${filteredBooks.length} 本 / 共 ${summary.totalBooks} 本`}
                </AppText>
              ) : null}
            </View>

            {filteredBooks.length === 0 ? (
              <View style={styles.emptyFilter}>
                <AppText variant="footnote" color="secondaryLabel">
                  没有匹配的书籍，换个关键词或筛选条件试试
                </AppText>
              </View>
            ) : null}

            {filteredBooks.map((item) => {
              const {
                task,
                progress,
                statusLabel,
                clearing,
                exporting,
                startLabel,
                onOpen,
                onStart,
                onCancel,
                onExport,
                onClear,
              } = getBookRow(item);

              return (
                <Card key={item.bookId} style={{ marginTop: theme.spacing.sm }}>
                  <Pressable
                    onPress={onOpen}
                    accessibilityRole="button"
                    accessibilityLabel={`打开 ${item.title}`}
                    style={{ flexDirection: 'row', gap: theme.spacing.md }}
                  >
                    <BookCover
                      title={item.title}
                      author={item.author ?? undefined}
                      coverUrl={item.coverUrl}
                      toneIndex={coverToneIndex(item.bookId, theme.coverTones.length)}
                      width={44}
                      height={60}
                      borderRadius={theme.radius.sm}
                    />

                    <View style={styles.bookInfo}>
                      <AppText variant="body" numberOfLines={1}>
                        {item.title}
                      </AppText>
                      <AppText variant="caption1" color="tertiaryLabel" numberOfLines={1}>
                        {item.author ?? '未知作者'}
                      </AppText>
                      <AppText variant="caption1" color="secondaryLabel">
                        {statusLabel}
                      </AppText>
                      <AppText variant="caption1" color="tertiaryLabel">
                        {`${item.cachedChapters} / ${item.totalChapters} 章 · ${formatFileSize(item.cachedBytes)}`}
                      </AppText>
                    </View>
                  </Pressable>

                  {progress !== null ? (
                    <View style={{ marginTop: theme.spacing.sm }}>
                      <ProgressBar ratio={progress} height={4} />
                    </View>
                  ) : null}

                  {task ? (
                    <View style={{ marginTop: theme.spacing.sm }}>
                      <AppButton
                        label={task.canceling ? '取消中' : '取消'}
                        variant="secondary"
                        fullWidth
                        disabled={task.canceling}
                        onPress={onCancel}
                      />
                    </View>
                  ) : startLabel || item.cachedChapters > 0 ? (
                    <View style={{ marginTop: theme.spacing.sm, gap: theme.spacing.sm }}>
                      <View style={styles.actionRow}>
                        {startLabel ? (
                          <View style={styles.actionButton}>
                            <AppButton
                              label={startLabel}
                              fullWidth
                              disabled={busy}
                              onPress={onStart}
                            />
                          </View>
                        ) : null}
                        {item.cachedChapters > 0 ? (
                          <View style={styles.actionButton}>
                            <AppButton
                              label={exporting ? '导出中' : '导出'}
                              variant="secondary"
                              icon={Share}
                              fullWidth
                              disabled={busy}
                              onPress={onExport}
                            />
                          </View>
                        ) : null}
                      </View>
                      {item.cachedChapters > 0 ? (
                        <AppButton
                          label={clearing ? '清除中' : '清除缓存'}
                          variant="secondary"
                          fullWidth
                          disabled={busy}
                          onPress={onClear}
                        />
                      ) : null}
                    </View>
                  ) : null}
                </Card>
              );
            })}
          </View>

          <AppText
            variant="caption1"
            color="tertiaryLabel"
            style={{ marginTop: theme.spacing.lg, marginHorizontal: theme.spacing.xs }}
          >
            清除缓存只影响在线书未手动编辑的正文，导入的 TXT / EPUB 与 RSS
            文章正文不会受影响；书架、目录、阅读进度、书签与划线保持不变。导出缓存会按目录顺序生成
            TXT 或打包为 zip，未缓存章节以 [未缓存章节] 标记，导出过程不会下载新章节。
          </AppText>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerSide: {
    width: 44,
    alignItems: 'flex-start',
  },
  centered: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 12,
  },
  summaryCell: {
    flex: 1,
  },
  batchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  batchButton: {
    flex: 1,
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  emptyFilter: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  bookInfo: {
    flex: 1,
    gap: 2,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  actionButton: {
    flex: 1,
  },
});
