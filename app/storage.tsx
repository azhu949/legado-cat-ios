import {
  BookOpen,
  ChevronLeft,
  Database,
  Download,
  Eraser,
  FileArchive,
  FileImage,
  Globe,
  Layers,
  Music,
  Trash2,
  Type,
  Wrench,
} from 'lucide-react-native';
import { useRef, type ComponentType, type Ref } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import RawWebView from 'react-native-webview';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { IconButton } from '@/components/ui/IconButton';
import { ListRow } from '@/components/ui/ListRow';
import { MessageDialog } from '@/components/ui/MessageDialog';
import { Screen } from '@/components/ui/Screen';
import {
  LIMIT_DEFAULT_NOTE,
  LIMIT_NOTE,
  STORAGE_NOTE,
  USER_DATA_NOTE,
  useStorageScreen,
} from '@/features/storage/useStorageScreen';
import { CHAPTER_CACHE_LIMIT_OPTIONS } from '@/services/chapterCacheLimit';
import { useAppTheme } from '@/theme';
import { formatFileSize } from '@/utils/format';

const usageIcons = {
  database: Database,
  bookFiles: BookOpen,
  covers: FileImage,
  fonts: Type,
  tts: Music,
  sourceFiles: Download,
  backups: FileArchive,
  web: Globe,
};

const cleanupIcons = {
  chapter: Layers,
  tts: Music,
  sourceFiles: Download,
  backups: Trash2,
  web: Eraser,
};

interface StorageWebViewHandle {
  clearCache: (includeDiskFiles: boolean) => void;
}

interface StorageWebViewProps {
  ref?: Ref<StorageWebViewHandle>;
  source?: { html: string };
  style?: StyleProp<ViewStyle>;
  onLoadEnd?: () => void;
}

/**
 * Android 的 WebView 缓存位于应用私有数据目录，只能通过 clearCache 清理；
 * iOS 没有该接口，改为删除缓存目录。
 */
const WebView = RawWebView as unknown as ComponentType<StorageWebViewProps>;

export default function StorageScreen() {
  const theme = useAppTheme();
  const webRef = useRef<StorageWebViewHandle | null>(null);
  /** Android 上 WebView 尚未就绪时的排队标记，由 onLoadEnd 补执行 */
  const pendingWebClearRef = useRef(false);

  /** 请求 WebView 清理缓存；实例还没就绪时返回 false，由 onLoadEnd 补执行 */
  const requestWebCacheClear = (): boolean => {
    const handle = webRef.current;

    if (!handle) {
      pendingWebClearRef.current = true;
      return false;
    }

    handle.clearCache(true);
    return true;
  };

  const {
    goBack,
    overview,
    loadError,
    refresh,
    busy,
    usageRows,
    cleanupRows,
    cacheLimitBytes,
    handleSelectCacheLimit,
    handleClearAll,
    tablesOpen,
    setTablesOpen,
    tablesMessage,
    handleVacuum,
  } = useStorageScreen(Platform.OS === 'android' ? requestWebCacheClear : undefined);

  return (
    <Screen scroll>
      <View style={[styles.header, { paddingTop: theme.spacing.sm }]}>
        <View style={styles.headerSide}>
          <IconButton icon={ChevronLeft} label="返回" onPress={goBack} />
        </View>

        <AppText variant="headline">存储管理</AppText>

        <View style={styles.headerSide} />
      </View>

      <Card style={{ marginTop: theme.spacing.md }}>
        <AppText variant="caption1" color="secondaryLabel">
          应用已用空间
        </AppText>

        <AppText variant="largeTitle" style={{ marginTop: 2 }}>
          {overview ? formatFileSize(overview.totalBytes) : '—'}
        </AppText>

        <AppText variant="footnote" color="secondaryLabel" style={{ marginTop: theme.spacing.xs }}>
          {loadError ?? STORAGE_NOTE}
        </AppText>

        {loadError ? (
          <View style={{ marginTop: theme.spacing.sm }}>
            <AppButton label="重试" variant="secondary" onPress={() => void refresh()} />
          </View>
        ) : null}
      </Card>

      {overview ? (
        <View style={{ marginTop: theme.layout.sectionGap }}>
          <AppText
            variant="footnote"
            color="secondaryLabel"
            style={{ marginBottom: theme.spacing.sm, marginLeft: theme.spacing.xs }}
          >
            占用明细
          </AppText>

          <Card padded={false}>
            {usageRows.map(({ id, title, subtitle, trailing }, index) => (
              <ListRow
                key={id}
                icon={usageIcons[id]}
                title={title}
                subtitle={subtitle}
                trailing={trailing}
                showDivider={index < usageRows.length - 1}
              />
            ))}
          </Card>
        </View>
      ) : null}

      <View style={{ marginTop: theme.layout.sectionGap }}>
        <AppText
          variant="footnote"
          color="secondaryLabel"
          style={{ marginBottom: theme.spacing.sm, marginLeft: theme.spacing.xs }}
        >
          自动清理
        </AppText>

        <Card style={{ gap: theme.spacing.sm }}>
          <AppText variant="subheadline">正文缓存上限</AppText>

          <View style={[styles.limitOptions, { gap: theme.spacing.sm }]}>
            {CHAPTER_CACHE_LIMIT_OPTIONS.map((option) => (
              <Chip
                key={option.label}
                label={option.label}
                selected={option.bytes === cacheLimitBytes}
                onPress={busy ? undefined : () => handleSelectCacheLimit(option.bytes)}
              />
            ))}
          </View>

          <AppText variant="caption1" color="tertiaryLabel">
            {LIMIT_DEFAULT_NOTE}
          </AppText>
          <AppText variant="footnote" color="secondaryLabel">
            {LIMIT_NOTE}
          </AppText>
        </Card>
      </View>

      <View style={{ marginTop: theme.layout.sectionGap }}>
        <AppText
          variant="footnote"
          color="secondaryLabel"
          style={{ marginBottom: theme.spacing.sm, marginLeft: theme.spacing.xs }}
        >
          清理
        </AppText>

        <Card padded={false}>
          {cleanupRows.map(({ id, title, subtitle, trailing, onPress }, index) => (
            <ListRow
              key={id}
              icon={cleanupIcons[id]}
              title={title}
              subtitle={subtitle}
              trailing={busy === id ? '处理中' : trailing}
              showDivider={index < cleanupRows.length - 1}
              onPress={busy ? undefined : onPress}
            />
          ))}
        </Card>

        <View style={{ marginTop: theme.spacing.sm }}>
          <AppButton
            label={busy === 'all' ? '正在清理' : '一键清理'}
            icon={Eraser}
            variant="secondary"
            fullWidth
            disabled={busy !== null || !overview}
            onPress={handleClearAll}
          />
        </View>
      </View>

      <View style={{ marginTop: theme.layout.sectionGap }}>
        <AppText
          variant="footnote"
          color="secondaryLabel"
          style={{ marginBottom: theme.spacing.sm, marginLeft: theme.spacing.xs }}
        >
          数据库
        </AppText>

        <Card padded={false}>
          <ListRow
            icon={Database}
            title="数据表行数"
            subtitle="查看各表当前的记录数"
            trailing={overview ? `${overview.database.tables.length} 项` : '—'}
            showDivider
            onPress={overview ? () => setTablesOpen(true) : undefined}
          />
          <ListRow
            icon={Wrench}
            title={busy === 'vacuum' ? '正在整理数据库' : '整理数据库'}
            subtitle="VACUUM 回收删除数据后的空闲页"
            onPress={busy ? undefined : handleVacuum}
          />
        </Card>
      </View>

      <AppText
        variant="footnote"
        color="tertiaryLabel"
        style={{ marginTop: theme.spacing.lg, marginHorizontal: theme.spacing.xs }}
      >
        {USER_DATA_NOTE}
      </AppText>

      {Platform.OS === 'android' ? (
        <View style={styles.hiddenWeb} pointerEvents="none">
          <WebView
            ref={webRef}
            source={{ html: '<html><body></body></html>' }}
            onLoadEnd={() => {
              if (!pendingWebClearRef.current) {
                return;
              }

              pendingWebClearRef.current = false;
              requestWebCacheClear();
            }}
          />
        </View>
      ) : null}

      <MessageDialog
        visible={tablesOpen}
        title="数据表行数"
        message={tablesMessage}
        onClose={() => setTablesOpen(false)}
      />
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
  limitOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  hiddenWeb: {
    position: 'absolute',
    left: -200,
    top: -200,
    width: 1,
    height: 1,
    opacity: 0,
  },
});
