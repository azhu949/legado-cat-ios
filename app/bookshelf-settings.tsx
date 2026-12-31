import {
  Form,
  Host,
  Picker,
  ProgressView,
  Section,
  Stepper,
  Text,
  Toggle,
} from '@expo/ui/swift-ui';
import {
  disabled,
  foregroundStyle,
  listRowBackground,
  listRowSeparatorTint,
  pickerStyle,
  scrollContentBackground,
  tag,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';

import { BookshelfBackgroundPicker } from '@/features/bookshelf/components/BookshelfBackgroundPicker';
import { useBookshelfSettings } from '@/features/bookshelf/hooks/useBookshelfSettings';
import { BOOKSHELF_UPDATE_COUNT_MAX, BOOKSHELF_UPDATE_COUNT_MIN } from '@/services/bookshelfUpdate';
import { STARTUP_HOME_PAGE_LABELS, STARTUP_HOME_PAGE_ORDER } from '@/services/startupSettings';
import { BOOKSHELF_SORT_LABELS, BOOKSHELF_SORT_ORDER } from '@/stores/bookshelfStore';
import { useAppTheme } from '@/theme';
import { MainPageTheme } from '@/theme/ReaderPageTheme';

export default function BookshelfSettingsScreen() {
  return (
    <MainPageTheme>
      <BookshelfSettingsForm />
    </MainPageTheme>
  );
}

function BookshelfSettingsForm() {
  const { colors, scheme } = useAppTheme();
  const { settings, change } = useBookshelfSettings();
  const row = [
    listRowBackground(colors.fill),
    listRowSeparatorTint(colors.separator),
    foregroundStyle(colors.label),
  ];
  const caption = (text: string) => (
    <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>{text}</Text>
  );

  return (
    <>
      <Stack.Screen
        options={{
          headerStyle: { backgroundColor: colors.background },
          headerTitleStyle: { color: colors.label },
          headerTintColor: colors.accent,
          contentStyle: { backgroundColor: colors.background },
        }}
      />
      <Host
        style={{ flex: 1, backgroundColor: colors.background }}
        colorScheme={scheme}
        seedColor={colors.accent}
      >
        {settings ? (
          <Form modifiers={[scrollContentBackground('hidden'), tint(colors.accent)]}>
            <BookshelfBackgroundPicker />

            <Section
              header={caption('启动与排序')}
              footer={caption('启动页在下次启动时生效。书架手动选择的排序优先。')}
            >
              <Picker
                label="启动页面"
                systemImage="house"
                selection={settings.defaultHomePage}
                onSelectionChange={(page) => change('defaultHomePage', page)}
                modifiers={[...row, pickerStyle('menu')]}
              >
                {STARTUP_HOME_PAGE_ORDER.map((page) => (
                  <Text key={page} modifiers={[tag(page)]}>
                    {STARTUP_HOME_PAGE_LABELS[page]}
                  </Text>
                ))}
              </Picker>
              <Picker
                label="默认排序"
                systemImage="arrow.up.arrow.down"
                selection={settings.defaultBookshelfSortKey}
                onSelectionChange={(key) => change('defaultBookshelfSortKey', key)}
                modifiers={[...row, pickerStyle('menu')]}
              >
                {BOOKSHELF_SORT_ORDER.map((key) => (
                  <Text key={key} modifiers={[tag(key)]}>
                    {BOOKSHELF_SORT_LABELS[key]}
                  </Text>
                ))}
              </Picker>
            </Section>

            <Section
              header={caption('更新与下载')}
              footer={caption(
                settings.autoUpdateOnLaunch && settings.autoDownloadNewChapters
                  ? '只下载本次启动时发现的新章节。下拉书架可手动检查全部在线书。'
                  : '下拉书架可手动检查全部在线书。',
              )}
            >
              <Toggle
                label="启动时自动更新"
                systemImage="arrow.triangle.2.circlepath"
                isOn={settings.autoUpdateOnLaunch}
                onIsOnChange={(on) => change('autoUpdateOnLaunch', on)}
                modifiers={row}
              />
              <Toggle
                label="仅更新已读至最新章的书"
                systemImage="checkmark.circle"
                isOn={settings.onlyUpdateRead}
                onIsOnChange={(on) => change('onlyUpdateRead', on)}
                modifiers={[...row, disabled(!settings.autoUpdateOnLaunch)]}
              />
              <Toggle
                label="自动下载新章"
                systemImage="arrow.down.circle"
                isOn={settings.autoDownloadNewChapters}
                onIsOnChange={(on) => change('autoDownloadNewChapters', on)}
                modifiers={[...row, disabled(!settings.autoUpdateOnLaunch)]}
              />
              <Stepper
                label={`每本最多下载 ${settings.autoDownloadCount} 章`}
                min={BOOKSHELF_UPDATE_COUNT_MIN}
                max={BOOKSHELF_UPDATE_COUNT_MAX}
                value={settings.autoDownloadCount}
                onValueChange={(count) => change('autoDownloadCount', count)}
                modifiers={[
                  ...row,
                  disabled(!settings.autoUpdateOnLaunch || !settings.autoDownloadNewChapters),
                ]}
              />
            </Section>
          </Form>
        ) : (
          <ProgressView modifiers={[tint(colors.accent)]}>
            <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>正在读取书架设置</Text>
          </ProgressView>
        )}
      </Host>
    </>
  );
}
