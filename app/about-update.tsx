import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { Screen } from '@/components/ui/Screen';
import { Spinner } from '@/components/ui/Spinner';
import { TextButton } from '@/components/ui/TextButton';
import { UpdateHeader } from '@/features/profile/components/UpdateHeader';
import { UpdateNotes } from '@/features/profile/components/UpdateNotes';
import { UpdateVersionSheet } from '@/features/profile/components/UpdateVersionSheet';
import { useAsyncResource } from '@/hooks/useAsyncResource';
import {
  APP_VERSION,
  fetchAppUpdateNotes,
  fetchAppUpdateVersions,
  getReleasePageUrl,
} from '@/services/appUpdate';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';

export default function AboutUpdateScreen() {
  const { version } = useLocalSearchParams<{ version?: string | string[] }>();
  const initialVersion = (Array.isArray(version) ? version[0] : version) || APP_VERSION;
  return (
    <MainPageTheme accentOnFill>
      <AboutUpdateContent key={initialVersion} initialVersion={initialVersion} />
    </MainPageTheme>
  );
}

function AboutUpdateContent({ initialVersion }: { initialVersion: string }) {
  const theme = useAppTheme();
  const [selectedVersion, setSelectedVersion] = useState(initialVersion);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const loadNotes = useCallback(() => fetchAppUpdateNotes(selectedVersion), [selectedVersion]);
  const { data: notes, error, retry } = useAsyncResource(loadNotes);
  const history = useAsyncResource(fetchAppUpdateVersions);
  const versions = history.data;
  const hasVersions = versions && versions.length > 0;
  const directoryMessage =
    history.error?.code === 'NOT_FOUND' || versions?.length === 0
      ? '暂无版本记录'
      : '版本目录加载失败';

  const { layout, spacing } = theme;
  const openReleasePage = () => {
    void Linking.openURL(getReleasePageUrl(selectedVersion)).catch(() => {
      Alert.alert('无法打开发布页', '请检查网络或稍后重试。');
    });
  };

  return (
    <>
      <Stack.Screen
        options={{ ...mainPageStackOptions(theme), title: '更新日志', headerShadowVisible: false }}
      />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          tintColor={theme.colors.accent}
          disabled={history.loading}
          onPress={hasVersions ? () => setDirectoryOpen(true) : history.retry}
        >
          {history.loading ? '目录加载中' : hasVersions ? '版本目录' : '重试目录'}
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      {hasVersions ? (
        <UpdateVersionSheet
          visible={directoryOpen}
          versions={versions}
          selectedVersion={selectedVersion}
          onClose={() => setDirectoryOpen(false)}
          onSelect={(version) => {
            setDirectoryOpen(false);
            setSelectedVersion(version);
          }}
        />
      ) : null}
      <Screen key={selectedVersion} scroll topInset={false} contentStyle={{ paddingHorizontal: 0 }}>
        <UpdateHeader
          version={selectedVersion}
          date={notes?.date ?? versions?.find((entry) => entry.version === selectedVersion)?.date}
          latestVersion={versions?.[0]?.version}
        />
        <View style={{ paddingHorizontal: layout.screenPadding }}>
          {!history.loading && !hasVersions ? (
            <TextButton
              fullWidth
              symbol="arrow.clockwise"
              label={`${directoryMessage}，轻点重试`}
              accessibilityLabel={`${directoryMessage}，重新读取版本目录`}
              onPress={history.retry}
            />
          ) : null}
          {error ? (
            <View style={[styles.message, { gap: spacing.md, paddingVertical: spacing.xxxl }]}>
              <AppText variant="title3" accessibilityRole="header">
                无法读取更新日志
              </AppText>
              <AppText selectable color="secondaryLabel" style={styles.reason}>
                {error.message}
              </AppText>
              <View style={[styles.actions, { gap: spacing.sm, marginTop: spacing.sm }]}>
                <AppButton label="重试" onPress={retry} />
                <AppButton label="前往发布页" variant="secondary" onPress={openReleasePage} />
              </View>
            </View>
          ) : notes ? (
            <UpdateNotes notes={notes} onOpenRelease={openReleasePage} />
          ) : (
            <View style={[styles.actions, { gap: spacing.sm, paddingVertical: spacing.xxxl }]}>
              <Spinner size="small" />
              <AppText variant="callout" color="secondaryLabel">
                正在读取更新日志
              </AppText>
            </View>
          )}
        </View>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  message: { alignItems: 'center' },
  reason: { textAlign: 'center' },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
