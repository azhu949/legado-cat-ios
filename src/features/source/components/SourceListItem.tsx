import { Host, HStack, Toggle } from '@expo/ui/swift-ui';
import {
  disabled as disabledModifier,
  labelsHidden,
  toggleStyle,
} from '@expo/ui/swift-ui/modifiers';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type { BookSource } from '@/domain';
import {
  BOOK_SELECTION_MARK_SIZE,
  BookSelectionMark,
} from '@/features/bookshelf/components/BookSelectionMark';
import {
  describeSourceHealthLevel,
  getSourceHealthLevel,
  type SourceHealthRecord,
} from '@/services/sourceHealth';
import { removeErrorCommentSegments } from '@/services/bookSources';
import { useAppTheme } from '@/theme';
import { withReaderColorAlpha } from '@/theme/readerTheme';
import { normalizeRespondTime } from '@/utils/timestamp';

interface SourceListItemProps {
  /** 只用到名称、地址、启用状态与最近错误，轻量选择列表的书源投影也能直接传入 */
  source: Pick<BookSource, 'id' | 'name' | 'url' | 'enabled'> & {
    lastError?: string | null;
    respondTime?: number | null;
    bookSourceComment?: string | null;
  };
  /** 连续失败次数与自动停用标记；不传时只按最近错误显示等级 */
  health?: SourceHealthRecord | null;
  groupName: string | null;
  showDivider?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  onToggle?: (enabled: boolean) => void;
  /** 与系统开关并排显示的 SwiftUI 菜单。 */
  trailingAction?: ReactNode;
  /** 选择模式下显示勾选标记并隐藏单行操作 */
  selectable?: boolean;
  selected?: boolean;
}

function stripScheme(url: string): string {
  return url.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, '');
}

/**
 * 书源列表项，版式对齐书架的列表项：
 * 书源信息、启用开关和行尾菜单各自响应点击，选择模式下整行用于勾选。
 * 自带左右内边距，放在无内边距的卡片里可直接铺满整行。
 */
export function SourceListItem({
  source,
  health = null,
  groupName,
  showDivider = false,
  disabled = false,
  onPress,
  onToggle,
  trailingAction,
  selectable = false,
  selected = false,
}: SourceListItemProps) {
  const theme = useAppTheme();
  const respondTime = normalizeRespondTime(source.respondTime);
  const respondText = respondTime !== null ? `${respondTime} ms` : null;
  const comment = removeErrorCommentSegments(source.bookSourceComment);
  const subtitle = [stripScheme(source.url), groupName ?? '未分组', respondText]
    .filter((item): item is string => Boolean(item))
    .join(' · ');
  const healthLevel = getSourceHealthLevel(
    { lastError: source.lastError ?? null },
    health ?? undefined,
  );
  const healthLabel = healthLevel === 'healthy' ? null : describeSourceHealthLevel(healthLevel);
  const healthColor = healthLevel === 'failed' ? 'danger' : 'warning';
  const isAutoDisabled = Boolean(health?.autoDisabled) && !source.enabled;
  // 分隔线与 iOS 列表一样从文字起始处开始，选择模式下行首多出勾选标记
  const markInset = selectable ? BOOK_SELECTION_MARK_SIZE + theme.spacing.md : 0;
  const dividerInset = theme.layout.cardPadding + markInset;

  return (
    <View style={styles.container}>
      <Pressable
        disabled={disabled || !onPress}
        onPress={onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={`${source.name}，${source.enabled ? '已启用' : '已停用'}${
          healthLabel ? `，状态${healthLabel}` : ''
        }${isAutoDisabled ? '，已自动停用' : ''}`}
        accessibilityState={selectable ? { selected } : undefined}
        style={({ pressed }) => [
          styles.rowMain,
          {
            gap: theme.spacing.md,
            paddingHorizontal: theme.layout.cardPadding,
            paddingVertical: theme.spacing.md,
            backgroundColor: pressed && onPress ? theme.colors.fill : 'transparent',
          },
        ]}
      >
        {selectable ? <BookSelectionMark selected={selected} /> : null}

        <View style={styles.info}>
          <View style={styles.nameRow}>
            <AppText variant="headline" numberOfLines={1} style={styles.name}>
              {source.name}
            </AppText>

            {healthLabel ? (
              <View
                style={[
                  styles.healthTag,
                  {
                    backgroundColor: withReaderColorAlpha(theme.colors[healthColor], 0.14),
                    borderRadius: theme.radius.pill,
                  },
                ]}
              >
                <AppText variant="caption2" color={healthColor}>
                  {healthLabel}
                </AppText>
              </View>
            ) : null}
          </View>

          <AppText
            variant="subheadline"
            color="secondaryLabel"
            numberOfLines={1}
            style={styles.meta}
          >
            {subtitle}
          </AppText>

          {comment ? (
            <AppText variant="footnote" color="tertiaryLabel" numberOfLines={1} style={styles.meta}>
              {comment}
            </AppText>
          ) : null}

          {isAutoDisabled ? (
            <AppText variant="footnote" color="danger" numberOfLines={1} style={styles.meta}>
              已自动停用，可手动重新启用
            </AppText>
          ) : null}
        </View>
      </Pressable>

      {!selectable ? (
        <Host
          matchContents
          ignoreSafeArea="container"
          colorScheme={theme.scheme}
          seedColor={theme.colors.accent}
          alignment="trailing"
          style={{ marginRight: trailingAction ? theme.spacing.xs : theme.layout.cardPadding }}
        >
          <HStack spacing={theme.spacing.xs} modifiers={[disabledModifier(disabled)]}>
            <Toggle
              label={`${source.name} 启用开关`}
              isOn={source.enabled}
              onIsOnChange={onToggle}
              modifiers={[toggleStyle('switch'), labelsHidden(), disabledModifier(!onToggle)]}
            />
            {trailingAction}
          </HStack>
        </Host>
      ) : null}

      {showDivider ? (
        <View
          pointerEvents="none"
          style={[
            styles.divider,
            {
              left: dividerInset,
              height: theme.layout.hairline,
              backgroundColor: theme.colors.separator,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  info: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    flexShrink: 1,
  },
  meta: {
    marginTop: 2,
  },
  healthTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  divider: {
    position: 'absolute',
    right: 0,
    bottom: 0,
  },
});
