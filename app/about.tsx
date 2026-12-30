import { Image } from 'expo-image';
import { useFocusEffect, useNavigationContainerRef, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Switch, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { Spinner } from '@/components/ui/Spinner';
import { aboutDocuments } from '@/features/profile/aboutDocuments';
import { checkAndNotifyAppUpdate } from '@/features/profile/appUpdateAlerts';
import { APP_VERSION, loadUpdateReminder, saveUpdateReminder } from '@/services/appUpdate';
import { useAppStore } from '@/stores/appStore';
import { useAppTheme } from '@/theme';

export default function AboutScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const navigation = useNavigationContainerRef();
  const ready = useAppStore((state) => state.bootstrapStatus === 'ready');
  const [reminder, setReminder] = useState<boolean | 'loading' | 'failed'>('loading');
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const canceled = useRef(false);

  useFocusEffect(
    useCallback(() => {
      return () => {
        canceled.current = true;
      };
    }, []),
  );

  useEffect(() => {
    if (!ready || reminder !== 'loading') return;
    let active = true;
    loadUpdateReminder()
      .then((enabled) => {
        if (active) setReminder(enabled);
      })
      .catch(() => {
        if (active) setReminder('failed');
      });
    return () => {
      active = false;
    };
  }, [ready, reminder]);

  const toggleReminder = async (enabled: boolean) => {
    if (saving || typeof reminder !== 'boolean') return;
    setSaving(true);
    setReminder(enabled);
    try {
      await saveUpdateReminder(enabled);
    } catch {
      setReminder(reminder);
      Alert.alert('未能保存更新提醒', '已恢复之前的设置，请稍后重试。');
    } finally {
      setSaving(false);
    }
  };

  const checkUpdate = async () => {
    if (checking) return;
    canceled.current = false;
    setChecking(true);
    try {
      await checkAndNotifyAppUpdate('manual', () => canceled.current, navigation);
    } finally {
      setChecking(false);
    }
  };

  return (
    <Screen scroll topInset={false} contentStyle={{ gap: theme.layout.sectionGap }}>
      <View
        style={{
          alignItems: 'center',
          paddingTop: theme.spacing.xxxl,
          paddingBottom: theme.spacing.sm,
          gap: theme.spacing.xs,
        }}
      >
        <Image
          source={require('../assets/images/icon.png')}
          style={{
            width: 88,
            height: 88,
            borderRadius: theme.radius.xl,
            marginBottom: theme.spacing.sm,
          }}
        />
        <AppText variant="title2" accessibilityRole="header">
          阅读喵 · LegadoCat
        </AppText>
        <AppText variant="subheadline" color="secondaryLabel" selectable>
          {`版本 v${APP_VERSION}`}
        </AppText>
      </View>

      <Card padded={false}>
        {aboutDocuments.map(({ id, title }, index) => (
          <ListRow
            key={id}
            title={title}
            showDivider={index < aboutDocuments.length - 1}
            onPress={() => router.push({ pathname: '/about-document', params: { id } })}
          />
        ))}
      </Card>

      <Card padded={false}>
        {reminder === 'failed' ? (
          <ListRow
            title="更新提醒"
            trailing="读取失败，点此重试"
            onPress={() => setReminder('loading')}
            showDivider
          />
        ) : (
          <ListRow
            title="更新提醒"
            subtitle="启动时检查应用更新，每个新版本只提醒一次"
            showDivider
            accessory={
              reminder === 'loading' ? (
                <Spinner size="small" />
              ) : (
                <Switch
                  value={reminder}
                  disabled={saving}
                  onValueChange={toggleReminder}
                  trackColor={{ false: theme.colors.separator, true: theme.colors.accent }}
                  accessibilityLabel="更新提醒"
                  accessibilityHint="启动时检查应用更新，每个新版本只提醒一次"
                />
              )
            }
          />
        )}
        <ListRow
          title={checking ? '正在检查更新' : '检查更新'}
          onPress={checking ? undefined : checkUpdate}
          accessory={checking ? <Spinner size="small" /> : undefined}
          showDivider
        />
        <ListRow
          title="更新日志"
          subtitle={`查看 v${APP_VERSION} 的版本变更`}
          onPress={() => router.push('/about-update')}
        />
      </Card>
    </Screen>
  );
}
