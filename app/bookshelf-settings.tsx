import {
  Button,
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
import {
  BOOKSHELF_SORT_LABELS,
  BOOKSHELF_SORT_ORDER,
  useBookshelfStore,
} from '@/stores/bookshelfStore';
import { useThemeStore } from '@/stores/themeStore';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';

export default function BookshelfSettingsScreen() {
  return (
    <MainPageTheme accentOnFill>
      <BookshelfSettingsForm />
    </MainPageTheme>
  );
}

function BookshelfSettingsForm() {
  const theme = useAppTheme();
  const { colors, scheme, layout } = theme;
  const followThemeColor = useThemeStore((state) => state.followThemeColor);
  const setFollowThemeColor = useThemeStore((state) => state.setFollowThemeColor);
  const { settings, change, savingSort, applyDefaultSort } = useBookshelfSettings();
  const sortKey = useBookshelfStore((state) => state.sortKey);
  const sortCustomized = useBookshelfStore((state) => state.sortCustomized);
  const sortLabel = BOOKSHELF_SORT_LABELS[sortKey];
  const sortStatus = sortCustomized
    ? `书架已单独设为「${sortLabel}」，修改默认排序不会改变当前顺序。`
    : `书架跟随默认排序，当前按「${sortLabel}」排列。`;
  const rowColor = followThemeColor ? colors.fill : colors.surface;
  const row = [
    listRowBackground(rowColor),
    listRowSeparatorTint(colors.separator),
    foregroundStyle(colors.label),
  ];
  const caption = (text: string) => (
    <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>{text}</Text>
  );

  return (
    <>
      <Stack.Screen options={mainPageStackOptions(theme)} />
      <Host
        style={{
          flex: 1,
          alignSelf: 'center',
          width: '100%',
          maxWidth: layout.maxContentWidth,
          backgroundColor: colors.background,
        }}
        colorScheme={scheme}
        seedColor={colors.accent}
      >
        {settings ? (
          <Form modifiers={[scrollContentBackground('hidden'), tint(colors.accent)]}>
            <Section header={caption('主页外观')}>
              <BookshelfBackgroundPicker scope="bookshelf" rowColor={rowColor} />
              <BookshelfBackgroundPicker scope="profile" rowColor={rowColor} />
              <Toggle
                label="跟随阅读主题色"
                systemImage="paintpalette"
                isOn={followThemeColor}
                onIsOnChange={setFollowThemeColor}
                modifiers={row}
              />
            </Section>

            <Section
              header={caption('启动与排序')}
              footer={caption(`启动页下次启动时生效。\n${sortStatus}`)}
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
                label="书架默认排序"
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
              {sortCustomized ? (
                <Button
                  label={savingSort ? '正在保存默认排序…' : '应用并跟随默认排序'}
                  systemImage="arrow.triangle.2.circlepath"
                  onPress={applyDefaultSort}
                  modifiers={[
                    listRowBackground(rowColor),
                    listRowSeparatorTint(colors.separator),
                    disabled(savingSort),
                  ]}
                />
              ) : null}
            </Section>

            <Section
              header={caption('书架更新')}
              footer={caption(
                settings.autoUpdateOnLaunch && settings.autoDownloadNewChapters
                  ? '仅下载本次启动发现的新章。下拉书架可检查全部在线书。'
                  : '下拉书架可检查全部在线书。',
              )}
            >
              <Toggle
                label="启动时自动更新"
                systemImage="arrow.triangle.2.circlepath"
                isOn={settings.autoUpdateOnLaunch}
                onIsOnChange={(on) => change('autoUpdateOnLaunch', on)}
                modifiers={row}
              />
              {settings.autoUpdateOnLaunch ? (
                <>
                  <Toggle
                    label="仅更新已读到最新章的书"
                    systemImage="checkmark.circle"
                    isOn={settings.onlyUpdateRead}
                    onIsOnChange={(on) => change('onlyUpdateRead', on)}
                    modifiers={row}
                  />
                  <Toggle
                    label="自动下载新章"
                    systemImage="arrow.down.circle"
                    isOn={settings.autoDownloadNewChapters}
                    onIsOnChange={(on) => change('autoDownloadNewChapters', on)}
                    modifiers={row}
                  />
                  {settings.autoDownloadNewChapters ? (
                    <Stepper
                      label={`每本最多 ${settings.autoDownloadCount} 章`}
                      min={BOOKSHELF_UPDATE_COUNT_MIN}
                      max={BOOKSHELF_UPDATE_COUNT_MAX}
                      value={settings.autoDownloadCount}
                      onValueChange={(count) => change('autoDownloadCount', count)}
                      modifiers={row}
                    />
                  ) : null}
                </>
              ) : null}
            </Section>
          </Form>
        ) : (
          <ProgressView modifiers={[tint(colors.accent)]}>
            <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>正在读取主页设置</Text>
          </ProgressView>
        )}
      </Host>
    </>
  );
}
