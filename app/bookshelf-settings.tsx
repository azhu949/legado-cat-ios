import { Button, Form, Host, Picker, ProgressView, Section, Text, Toggle } from '@expo/ui/swift-ui';
import { disabled, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import {
  BOOKSHELF_UPDATE_COUNT_DEFAULT,
  BOOKSHELF_UPDATE_COUNT_MAX,
  BOOKSHELF_UPDATE_COUNT_MIN,
  loadBookshelfUpdateSettings,
  saveBookshelfUpdateSettings,
  type BookshelfUpdateSettings,
} from '@/services/bookshelfUpdate';
import {
  STARTUP_HOME_PAGE_LABELS,
  STARTUP_HOME_PAGE_ORDER,
  loadStartupSettings,
  saveStartupSettings,
  type StartupSettings,
} from '@/services/startupSettings';
import { useAppStore } from '@/stores/appStore';
import {
  BOOKSHELF_SORT_LABELS,
  BOOKSHELF_SORT_ORDER,
  useBookshelfStore,
} from '@/stores/bookshelfStore';
import { useAppTheme } from '@/theme';
import { getErrorMessage } from '@/utils/errors';

const DOWNLOAD_COUNTS = Array.from(
  { length: BOOKSHELF_UPDATE_COUNT_MAX - BOOKSHELF_UPDATE_COUNT_MIN + 1 },
  (_, index) => BOOKSHELF_UPDATE_COUNT_MIN + index,
);

type Draft = BookshelfUpdateSettings & StartupSettings;

export default function BookshelfSettingsScreen() {
  const theme = useAppTheme();
  const ready = useAppStore((state) => state.bootstrapStatus === 'ready');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (!ready) return;
    let active = true;
    void Promise.all([loadBookshelfUpdateSettings(), loadStartupSettings()]).then(
      ([update, startup]) => {
        if (active) setDraft({ ...update, ...startup });
      },
    );
    return () => {
      active = false;
    };
  }, [ready]);

  const change = (patch: Partial<Draft>) => {
    setDraft((current) => current && { ...current, ...patch });
    setStatus('');
  };

  const handleSave = async () => {
    if (!draft || saving) return;
    setSaving(true);
    setStatus('');

    try {
      const [savedUpdate, savedStartup] = await Promise.all([
        saveBookshelfUpdateSettings({
          autoUpdateOnLaunch: draft.autoUpdateOnLaunch,
          onlyUpdateRead: draft.onlyUpdateRead,
          autoDownloadNewChapters: draft.autoDownloadNewChapters,
          autoDownloadCount: draft.autoDownloadCount,
        }),
        saveStartupSettings({
          defaultHomePage: draft.defaultHomePage,
          defaultBookshelfSortKey: draft.defaultBookshelfSortKey,
        }),
      ]);
      setDraft({ ...savedUpdate, ...savedStartup });

      // 手动排序优先，仅在用户未自行排序时立即采用新的默认值。
      if (!useBookshelfStore.getState().sortCustomized) {
        useBookshelfStore.setState({ sortKey: savedStartup.defaultBookshelfSortKey });
      }
      setStatus('已保存，启动页在下次启动生效');
    } catch (error) {
      Alert.alert('保存失败', getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Host style={{ flex: 1 }} colorScheme={theme.scheme} seedColor={theme.colors.accent}>
      {draft ? (
        <Form modifiers={[disabled(saving)]}>
          <Section title="启动行为" footer={<Text>默认排序仅在书架未手动切换过排序时生效。</Text>}>
            <Picker
              label="启动页面"
              selection={draft.defaultHomePage}
              onSelectionChange={(defaultHomePage) => change({ defaultHomePage })}
              modifiers={[pickerStyle('menu')]}
            >
              {STARTUP_HOME_PAGE_ORDER.map((page) => (
                <Text key={page} modifiers={[tag(page)]}>
                  {STARTUP_HOME_PAGE_LABELS[page]}
                </Text>
              ))}
            </Picker>
            <Picker
              label="默认书架排序"
              selection={draft.defaultBookshelfSortKey}
              onSelectionChange={(defaultBookshelfSortKey) => change({ defaultBookshelfSortKey })}
              modifiers={[pickerStyle('menu')]}
            >
              {BOOKSHELF_SORT_ORDER.map((key) => (
                <Text key={key} modifiers={[tag(key)]}>
                  {BOOKSHELF_SORT_LABELS[key]}
                </Text>
              ))}
            </Picker>
          </Section>
          <Section
            title="自动更新"
            footer={
              <Text>
                每次冷启动时在后台检查在线书的新章节。也可以随时在书架手动检查全部在线书。
              </Text>
            }
          >
            <Toggle
              label="启动时自动更新"
              isOn={draft.autoUpdateOnLaunch}
              onIsOnChange={(autoUpdateOnLaunch) => change({ autoUpdateOnLaunch })}
            />
            <Toggle
              label="仅更新已读至最新章的书"
              isOn={draft.onlyUpdateRead}
              onIsOnChange={(onlyUpdateRead) => change({ onlyUpdateRead })}
              modifiers={[disabled(!draft.autoUpdateOnLaunch)]}
            />
          </Section>
          <Section
            title="下载范围"
            footer={
              <Text>{`只缓存本次检查发现的新章节，每本默认最多下载 ${BOOKSHELF_UPDATE_COUNT_DEFAULT} 章。`}</Text>
            }
          >
            <Toggle
              label="自动下载新章"
              isOn={draft.autoDownloadNewChapters}
              onIsOnChange={(autoDownloadNewChapters) => change({ autoDownloadNewChapters })}
            />
            <Picker
              label="每本最多下载章节数"
              selection={draft.autoDownloadCount}
              onSelectionChange={(autoDownloadCount) => change({ autoDownloadCount })}
              modifiers={[pickerStyle('menu')]}
            >
              {DOWNLOAD_COUNTS.map((count) => (
                <Text key={count} modifiers={[tag(count)]}>{`${count} 章`}</Text>
              ))}
            </Picker>
          </Section>
          <Section footer={status ? <Text>{status}</Text> : undefined}>
            {saving ? (
              <ProgressView>
                <Text>正在保存</Text>
              </ProgressView>
            ) : (
              <Button label="保存" systemImage="checkmark" onPress={() => void handleSave()} />
            )}
          </Section>
        </Form>
      ) : (
        <ProgressView>
          <Text>正在读取书架设置</Text>
        </ProgressView>
      )}
    </Host>
  );
}
