import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Linking, View } from 'react-native';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import {
  APP_VERSION,
  fetchAppUpdateNotes,
  fetchAppUpdateVersions,
  getReleasePageUrl,
  type AppUpdateNotes,
  type AppUpdateVersion,
} from '@/services/appUpdate';
import { getErrorMessage } from '@/utils/errors';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';

interface UpdateLoadState {
  version: string;
  attempt: number;
  notes: AppUpdateNotes | null;
  error: string | null;
}

interface HistoryLoadState {
  attempt: number;
  versions: readonly AppUpdateVersion[];
  error: string | null;
}

export default function AboutUpdateScreen() {
  return (
    <MainPageTheme>
      <AboutUpdateContent />
    </MainPageTheme>
  );
}

function AboutUpdateContent() {
  const theme = useAppTheme();
  const { version: versionParam } = useLocalSearchParams<{ version?: string }>();
  const version = Array.isArray(versionParam) ? versionParam[0] : versionParam;
  const targetVersion = version || APP_VERSION;
  const [manuallySelectedVersion, setManuallySelectedVersion] = useState<string | null>(null);
  const selectedVersion = manuallySelectedVersion ?? targetVersion;
  const [loadState, setLoadState] = useState<UpdateLoadState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const [historyLoad, setHistoryLoad] = useState<HistoryLoadState>({
    attempt: 0,
    versions: [],
    error: null,
  });

  useEffect(() => {
    let active = true;

    void fetchAppUpdateNotes(selectedVersion)
      .then((result) => {
        if (active) setLoadState({ version: selectedVersion, attempt, notes: result, error: null });
      })
      .catch((reason: unknown) => {
        if (active) {
          setLoadState({
            version: selectedVersion,
            attempt,
            notes: null,
            error: getErrorMessage(reason),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [attempt, selectedVersion]);

  useEffect(() => {
    let active = true;

    void fetchAppUpdateVersions()
      .then((versions) => {
        if (active) setHistoryLoad({ attempt: historyAttempt, versions, error: null });
      })
      .catch((reason: unknown) => {
        if (active) {
          setHistoryLoad({ attempt: historyAttempt, versions: [], error: getErrorMessage(reason) });
        }
      });

    return () => {
      active = false;
    };
  }, [historyAttempt]);

  const currentLoad =
    loadState !== null && loadState.version === selectedVersion && loadState.attempt === attempt
      ? loadState
      : null;
  const notes = currentLoad?.notes ?? null;
  const error = currentLoad?.error ?? null;

  const openReleasePage = () => {
    void Linking.openURL(getReleasePageUrl(selectedVersion)).catch(() => {
      Alert.alert('无法打开发布页', '请检查网络或稍后重试。');
    });
  };

  const currentHistoryLoad =
    historyLoad.attempt === historyAttempt
      ? historyLoad
      : { attempt: historyAttempt, versions: [], error: null };

  return (
    <>
      <Stack.Screen
        options={{
          title: notes ? `v${notes.version} 更新日志` : '更新日志',
          ...mainPageStackOptions(theme),
        }}
      />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu
          icon="list.bullet"
          accessibilityLabel="版本目录"
          disabled={!currentHistoryLoad.error && currentHistoryLoad.versions.length === 0}
        >
          {currentHistoryLoad.error ? (
            <Stack.Toolbar.MenuAction
              icon="arrow.clockwise"
              onPress={() => setHistoryAttempt((value) => value + 1)}
            >
              重试读取版本目录
            </Stack.Toolbar.MenuAction>
          ) : (
            currentHistoryLoad.versions.map((entry) => (
              <Stack.Toolbar.MenuAction
                key={entry.version}
                icon={entry.version === selectedVersion ? 'checkmark' : undefined}
                onPress={() => {
                  if (entry.version === selectedVersion) return;
                  setManuallySelectedVersion(entry.version);
                  setAttempt(0);
                }}
              >
                {[`v${entry.version}`, entry.date].filter(Boolean).join(' · ')}
              </Stack.Toolbar.MenuAction>
            ))
          )}
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <Screen scroll topInset={false} contentStyle={{ gap: theme.layout.sectionGap }}>
        {error ? (
          <Card style={{ gap: theme.spacing.md }}>
            <AppText variant="title2" accessibilityRole="header">
              无法读取更新日志
            </AppText>
            <AppText selectable color="secondaryLabel">
              {error}
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
              <AppButton label="重试" onPress={() => setAttempt((value) => value + 1)} />
              <AppButton label="前往发布页" variant="secondary" onPress={openReleasePage} />
            </View>
          </Card>
        ) : notes ? (
          <>
            <Card
              style={{
                gap: theme.spacing.sm,
                backgroundColor: theme.colors.accentSoft,
              }}
            >
              <AppText variant="title2" accessibilityRole="header">
                {`v${notes.version} 更新日志`}
              </AppText>
              <AppText variant="footnote" color="secondaryLabel">
                {[
                  notes.date,
                  notes.source === 'fallback' ? '通过内置回退地址获取' : 'GitHub CHANGELOG.md',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </AppText>
            </Card>

            {notes.sections.length > 0 ? (
              notes.sections.map(({ title, items }) => (
                <Card
                  key={title}
                  style={{
                    gap: theme.spacing.md,
                    borderLeftWidth: 3,
                    borderLeftColor: theme.colors.accent,
                  }}
                >
                  <AppText variant="headline" accessibilityRole="header">
                    {title}
                  </AppText>
                  {items.length > 0 ? (
                    items.map((item) => (
                      <View key={item} style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
                        <AppText variant="body" color="accent" accessible={false}>
                          {'•'}
                        </AppText>
                        <AppText
                          selectable
                          style={{ flex: 1, lineHeight: theme.typography.body.lineHeight }}
                        >
                          {item}
                        </AppText>
                      </View>
                    ))
                  ) : (
                    <AppText color="secondaryLabel">无</AppText>
                  )}
                </Card>
              ))
            ) : (
              <Card>
                <AppText color="secondaryLabel">此版本没有提供更新日志。</AppText>
              </Card>
            )}
          </>
        ) : (
          <Card style={{ gap: theme.spacing.md }}>
            <AppText variant="title2" accessibilityRole="header">
              正在读取更新日志
            </AppText>
            <AppText color="secondaryLabel">正在从 GitHub CHANGELOG.md 获取内容。</AppText>
          </Card>
        )}
      </Screen>
    </>
  );
}
