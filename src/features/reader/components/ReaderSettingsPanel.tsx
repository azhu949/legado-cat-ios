import { SymbolView } from 'expo-symbols';
import { useRef, useState, type ComponentRef } from 'react';
import {
  ActionSheetIOS,
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  useColorScheme,
  View,
} from 'react-native';

import { AppText } from '@/components/ui/AppText';
import {
  ReaderMoreSettings,
  ReaderPageModeSettings,
  type MorePage,
} from '@/features/reader/components/ReaderMoreSettings';
import { ReaderSectionReset } from '@/features/reader/components/ReaderSectionReset';
import {
  ReaderTypographySettings,
  TYPOGRAPHY_SECTIONS,
} from '@/features/reader/components/ReaderTypographySettings';
import { ReaderFontSettings } from '@/features/reader/components/ReaderFontSettings';
import { ReaderFontLicense } from '@/features/reader/components/ReaderFontLicense';
import {
  ReaderSettingsSheet,
  useReaderSettingsPages,
  type ReaderSettingsLayout,
} from '@/features/reader/components/ReaderSettingsSheet';
import {
  PanelIconButton,
  ReaderPanelSlider,
  ReaderSegmentedControl,
  SettingsGroup,
  SettingsRow,
  SettingsSliderRow,
  SettingsSwitchRow,
  useReaderPanelColors,
  useSliderDraft,
  type ReaderPanelColors,
  type ReaderSegmentOption,
} from '@/features/reader/components/ReaderSettingsControls';
import { useSystemBrightness } from '@/features/reader/useReaderBrightness';
import { useAppTheme } from '@/theme';
import {
  deleteReaderBackgroundFile,
  pickReaderBackgroundFromLibrary,
} from '@/services/readerBackgroundImage';
import {
  BRIGHTNESS_RANGE,
  EYE_CARE_RANGE,
  FONT_SIZE_RANGE,
  READER_THEME_LABELS,
  READER_THEME_ORDER,
  SYSTEM_BRIGHTNESS,
  getActiveReaderFont,
  useReaderSettingsStore,
  type ReaderThemeKey,
} from '@/stores/readerSettingsStore';
import {
  READER_BACKGROUND_SWATCHES,
  READER_CUSTOM_COLORS_DEFAULT,
  READER_CUSTOM_THEME_LIMIT,
  resolveEffectiveReaderTheme,
  resolveReaderPalette,
  type ReaderCustomThemeRecord,
  type ReaderPalette,
} from '@/theme/readerTheme';
import {
  READER_CLICK_ACTION_IDS,
  READER_CLICK_ACTION_LABELS,
  READER_CLICK_ZONE_LABELS,
} from '@/theme/readerClickActions';
import {
  READER_LONG_PRESS_ACTION_OPTIONS,
  getReaderLongPressActionLabel,
} from '@/theme/readerGestureActions';
import { PAGE_ANIMATION_DURATION_RANGE } from '@/theme/readerPageAnimation';
import { SWIPE_DISTANCE_RATIO_RANGE, SWIPE_VELOCITY_RANGE } from '@/theme/readerGestureThresholds';
import {
  READER_SCREEN_ORIENTATION_LABELS,
  READER_SCREEN_ORIENTATION_ORDER,
} from '@/theme/readerScreenOrientation';
import {
  READER_BOTTOM_TOOLBAR_ACTIONS,
  READER_FIXED_BOTTOM_TOOLBAR_ACTIONS,
  READER_TOP_TOOLBAR_ACTIONS,
  READER_TOOLBAR_ACTION_LABELS,
  getReaderMoreActions,
  type ReaderToolbarAction,
  type ReaderToolbarGroup,
} from '@/theme/readerToolbar';

interface SharedSettingsProps {
  active: boolean;
  palette: ReaderPalette;
  eyeCareStrength: number;
  onEyeCareChange: (value: number) => void;
  onOpenAutoReadSettings: () => void;
}

interface ReaderSettingsPanelProps extends SharedSettingsProps {
  reduceMotion: boolean;
  autoReadActive: boolean;
  onToggleAutoRead: () => void;
}

type SheetRoot = 'more' | 'pageMode' | 'fonts';
type SheetPage =
  | { name: SheetRoot }
  | { name: 'fontLicense' }
  | MorePage
  | { name: 'customThemes' }
  | { name: 'clickZones' }
  | { name: 'clickZone'; zone: number }
  | { name: 'doubleTap' }
  | { name: 'longPress' }
  | { name: 'swipe' }
  | { name: 'orientation' };

const THEME_OPTION_WIDTH = 60;
const THEME_ROW_INSET = 12;

const MAIN_MENU_ENTRIES = [
  { name: 'autoRead', label: '自动阅读', symbol: 'play.circle' },
  { name: 'pageMode', label: '翻页方式', symbol: 'book' },
  { name: 'more', label: '更多设置', symbol: 'slider.horizontal.3' },
] as const;

const APPEARANCE_SECTIONS = [
  { value: 'theme', label: '主题' },
  { value: 'page', label: '页面' },
  { value: 'screen', label: '屏幕' },
] as const;
const PAGE_TURN_SECTIONS = [
  { value: 'turn', label: '翻页' },
  { value: 'gesture', label: '手势' },
] as const;
const TOOLBAR_SECTIONS = [
  { value: 'top', label: '顶栏与菜单' },
  { value: 'bottom', label: '底栏' },
] as const;

/** 九宫格的行、列下标 */
const CLICK_GRID_INDEXES = [0, 1, 2] as const;

/** 底栏固定保留的按钮，放宽成全部按钮类型便于判断 */
const FIXED_BOTTOM_ACTIONS: readonly ReaderToolbarAction[] = READER_FIXED_BOTTOM_TOOLBAR_ACTIONS;

const DISPLAY_FOOTER = '状态栏与底部横条只在收起工具栏时隐藏';
const VOLUME_KEY_FOOTER = '音量键翻页：加键上一页、减键下一页，开启期间系统音量固定在中档';
const SWIPE_FOOTER = '横向滑动松手时，位移超过屏宽比例或速度超过阈值即翻页；仅作用于分页模式';
const CLICK_ZONE_FOOTER =
  '分页模式下点击九宫格的不同区域执行对应动作，滚动模式点击仍呼出菜单；点按格子修改动作';
const DOUBLE_TAP_FOOTER =
  '默认无动作；选择具体动作后，单击会延迟约 0.3 秒等待判定双击，分页与滚动模式均生效';
const LONG_PRESS_FOOTER =
  '默认「选词」保留长按选词、复制与词典；改为其他动作后长按不再触发选词，分页与滚动模式均生效';
const ORIENTATION_FOOTER =
  '仅在阅读页生效，离开阅读页恢复竖屏；反向竖屏在不支持倒置的设备上不会生效';
const CUSTOM_COLOR_FOOTER = '修改当前自定义主题的背景色，正文颜色按背景明暗自动适配';
const TOP_TOOLBAR_FOOTER = '换源仅适用于在线书籍。有可搜索的正文时，顶栏会显示搜索按钮。';
const BOTTOM_TOOLBAR_FOOTER = '「外观」固定在底栏最右侧';

function shouldSlide(from: SheetPage, to: SheetPage) {
  return getPageLayout(from) === 'list' && getPageLayout(to) === 'list';
}

function getPageLayout(page: SheetPage): ReaderSettingsLayout {
  switch (page.name) {
    case 'pageMode':
    case 'more':
      return 'menu';
    case 'typography':
    case 'appearance':
    case 'pageTurn':
    case 'toolbar':
      return 'sections';
    default:
      return 'list';
  }
}

/** 滚动视图的 key：切换页面时重建，滚动位置回到顶部 */
function getPageKey(page: SheetPage): string {
  if (page.name === 'clickZone') {
    return `clickZone-${page.zone}`;
  }

  return page.name;
}

function getPageTitle(page: SheetPage): string {
  switch (page.name) {
    case 'pageMode':
      return '翻页方式';
    case 'more':
      return '更多设置';
    case 'typography':
      return '排版';
    case 'appearance':
      return '主题与显示';
    case 'pageTurn':
      return '翻页与手势';
    case 'toolbar':
      return '工具栏';
    case 'fonts':
      return '字体';
    case 'fontLicense':
      return '字体许可';
    case 'customThemes':
      return '自定义主题';
    case 'clickZones':
      return '点击区域';
    case 'clickZone':
      return `${READER_CLICK_ZONE_LABELS[page.zone]}区域`;
    case 'doubleTap':
      return '双击动作';
    case 'longPress':
      return '长按动作';
    case 'swipe':
      return '滑动翻页';
    case 'orientation':
      return '屏幕方向';
  }
}

/** 分区保持在面板内。从更深层的选择页返回时回到原分区。 */
function useSection<T extends string>(
  colors: ReaderPanelColors,
  label: string,
  options: readonly ReaderSegmentOption<T>[],
) {
  const [value, select] = useState<T>(options[0].value);
  return {
    value,
    bar: (
      <ReaderSegmentedControl
        accessibilityLabel={label}
        colors={colors}
        options={options}
        value={value}
        onChange={select}
      />
    ),
  };
}

function useThemeSelection() {
  const readerTheme = useReaderSettingsStore((state) => state.theme);
  const setTheme = useReaderSettingsStore((state) => state.setTheme);
  const customThemes = useReaderSettingsStore((state) => state.customThemes);
  const activeCustomThemeId = useReaderSettingsStore((state) => state.activeCustomThemeId);
  const activeCustomTheme =
    customThemes.find((item) => item.id === activeCustomThemeId) ?? customThemes[0];
  const activeCustomBackground =
    activeCustomTheme?.background ?? READER_CUSTOM_COLORS_DEFAULT.background;
  return { readerTheme, setTheme, customThemes, activeCustomTheme, activeCustomBackground };
}

/**
 * 阅读设置嵌入底栏，首页提供亮度、字号与字体、主题，以及自动阅读、翻页方式和更多设置入口。
 */
export function ReaderSettingsPanel({
  reduceMotion,
  active,
  palette,
  eyeCareStrength,
  onEyeCareChange,
  autoReadActive,
  onToggleAutoRead,
  onOpenAutoReadSettings,
}: ReaderSettingsPanelProps) {
  const [sheet, setSheet] = useState<SheetRoot | null>(null);
  const colors = useReaderPanelColors(palette, 'tts');
  const { readerTheme, setTheme, activeCustomBackground } = useThemeSelection();
  const themeRowRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const brightness = useReaderSettingsStore((state) => state.brightness);
  const setBrightness = useReaderSettingsStore((state) => state.setBrightness);
  const followsSystem = brightness === SYSTEM_BRIGHTNESS;
  const systemBrightness = useSystemBrightness(active && followsSystem);
  const sliderBrightness = Math.max(
    BRIGHTNESS_RANGE.min,
    followsSystem ? systemBrightness : brightness,
  );
  const fontSize = useReaderSettingsStore((state) => state.fontSize);
  const activeFont = useReaderSettingsStore(getActiveReaderFont);
  const fontName = activeFont?.name ?? '系统字体';
  const increaseFontSize = useReaderSettingsStore((state) => state.increaseFontSize);
  const decreaseFontSize = useReaderSettingsStore((state) => state.decreaseFontSize);
  const canDecreaseFont = fontSize > FONT_SIZE_RANGE.min;
  const canIncreaseFont = fontSize < FONT_SIZE_RANGE.max;

  // 初次布局和转屏时让已选主题可见，点按换色时保持横向位置。
  const positionThemeRow = (width: number) => {
    const index = READER_THEME_ORDER.indexOf(readerTheme);
    const center = THEME_ROW_INSET + (index + 0.5) * THEME_OPTION_WIDTH;
    const contentWidth = THEME_ROW_INSET * 2 + READER_THEME_ORDER.length * THEME_OPTION_WIDTH;
    const x = Math.max(0, Math.min(center - width / 2, contentWidth - width));
    themeRowRef.current?.scrollTo({ x, animated: false });
  };

  const renderThemeOption = (key: ReaderThemeKey) => {
    const preview = resolveReaderPalette(key, { background: activeCustomBackground });
    const selected = readerTheme === key;
    const label = READER_THEME_LABELS[key];

    return (
      <Pressable
        key={key}
        onPress={() => setTheme(key)}
        accessibilityRole="button"
        accessibilityLabel={`${label}主题`}
        accessibilityState={{ selected }}
        style={({ pressed }) => [styles.themeOption, pressed && styles.pressed]}
      >
        <View
          style={[styles.themeRing, { borderColor: selected ? palette.accent : 'transparent' }]}
        >
          <View
            style={[
              styles.themeSwatch,
              { backgroundColor: preview.background, borderColor: colors.separator },
            ]}
          >
            {selected ? (
              <SymbolView name="checkmark" size={17} weight="bold" tintColor={preview.text} />
            ) : null}
          </View>
        </View>

        <AppText
          variant="caption1"
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.3}
          style={{
            color: selected ? colors.accent : colors.text,
            fontWeight: selected ? '600' : '500',
            maxWidth: '100%',
          }}
        >
          {label}
        </AppText>
      </Pressable>
    );
  };

  const renderMainPage = () => (
    <View style={styles.mainPage}>
      <View style={styles.brightnessBar}>
        <SymbolView name="sun.min" size={16} weight="medium" tintColor={colors.secondary} />
        <ReaderPanelSlider
          colors={colors}
          minHeight={44}
          value={sliderBrightness}
          min={BRIGHTNESS_RANGE.min}
          max={BRIGHTNESS_RANGE.max}
          step={BRIGHTNESS_RANGE.step}
          accessibilityLabel="亮度"
          onPreview={setBrightness}
          onCommit={setBrightness}
        />
        <SymbolView name="sun.max" size={22} weight="medium" tintColor={colors.secondary} />
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel="亮度跟随系统"
          accessibilityState={{ checked: followsSystem }}
          onPress={() => setBrightness(followsSystem ? sliderBrightness : SYSTEM_BRIGHTNESS)}
          style={({ pressed }) => [styles.followBrightness, pressed && styles.pressed]}
        >
          <SymbolView
            name={followsSystem ? 'checkmark.circle.fill' : 'circle'}
            size={18}
            tintColor={followsSystem ? colors.accent : colors.secondary}
          />
          <AppText
            variant="footnote"
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            style={{ color: colors.text }}
          >
            跟随系统
          </AppText>
        </Pressable>
      </View>

      <View style={styles.controlRow}>
        <View style={[styles.fontControl, styles.fontSizeBar, { backgroundColor: colors.group }]}>
          <Pressable
            onPress={decreaseFontSize}
            disabled={!canDecreaseFont}
            accessibilityRole="button"
            accessibilityLabel="减小字号"
            accessibilityState={{ disabled: !canDecreaseFont }}
            style={({ pressed }) => [
              styles.fontSizeButton,
              pressed && { backgroundColor: colors.control },
              !canDecreaseFont && styles.disabled,
            ]}
          >
            <SymbolView name="minus" size={18} weight="semibold" tintColor={colors.text} />
          </Pressable>

          <View style={[styles.fontSizeDivider, { backgroundColor: colors.separator }]} />

          <View style={styles.fontSizeValue} accessible accessibilityLabel={`字号 ${fontSize}`}>
            <AppText
              variant="headline"
              numberOfLines={1}
              maxFontSizeMultiplier={1.4}
              style={[styles.tabularNumber, { color: colors.text }]}
            >
              {fontSize}
            </AppText>
          </View>

          <View style={[styles.fontSizeDivider, { backgroundColor: colors.separator }]} />

          <Pressable
            onPress={increaseFontSize}
            disabled={!canIncreaseFont}
            accessibilityRole="button"
            accessibilityLabel="增大字号"
            accessibilityState={{ disabled: !canIncreaseFont }}
            style={({ pressed }) => [
              styles.fontSizeButton,
              pressed && { backgroundColor: colors.control },
              !canIncreaseFont && styles.disabled,
            ]}
          >
            <SymbolView name="plus" size={18} weight="semibold" tintColor={colors.text} />
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`字体，${fontName}`}
          onPress={() => setSheet('fonts')}
          style={({ pressed }) => [
            styles.fontControl,
            styles.fontPicker,
            { backgroundColor: pressed ? colors.control : colors.group },
          ]}
        >
          <SymbolView name="textformat" size={19} weight="medium" tintColor={colors.text} />
          <AppText
            variant="subheadline"
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            style={[styles.fontName, { color: colors.text }]}
          >
            {fontName}
          </AppText>
          <SymbolView
            name="chevron.right"
            size={12}
            weight="semibold"
            tintColor={colors.secondary}
          />
        </Pressable>
      </View>

      <ScrollView
        ref={themeRowRef}
        horizontal
        directionalLockEnabled
        showsHorizontalScrollIndicator={false}
        onLayout={({ nativeEvent }) => positionThemeRow(nativeEvent.layout.width)}
        style={styles.themeRow}
        contentContainerStyle={styles.themeList}
      >
        {READER_THEME_ORDER.map(renderThemeOption)}
      </ScrollView>

      <View style={styles.mainMenu}>
        {MAIN_MENU_ENTRIES.map(({ name, label, symbol }) => {
          const autoRead = name === 'autoRead';
          const selected = autoRead && autoReadActive;
          return (
            <Pressable
              key={name}
              accessibilityRole="button"
              accessibilityLabel={selected ? '退出自动阅读' : label}
              accessibilityState={autoRead ? { selected } : undefined}
              accessibilityHint={autoRead ? '长按打开自动阅读设置' : undefined}
              onPress={autoRead ? onToggleAutoRead : () => setSheet(name)}
              onLongPress={autoRead ? onOpenAutoReadSettings : undefined}
              style={({ pressed }) => [
                styles.menuEntry,
                { backgroundColor: pressed ? colors.control : colors.group },
              ]}
            >
              <SymbolView
                name={selected ? 'stop.circle' : symbol}
                size={18}
                weight="medium"
                tintColor={selected ? colors.accent : colors.secondary}
              />
              <AppText
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={1.3}
                style={[styles.menuLabel, { color: selected ? colors.accent : colors.text }]}
              >
                {selected ? '停止自动' : label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <>
      <ReaderSettingsSheet
        presentation="embedded"
        visible
        colors={colors}
        title={null}
        pageKey="main"
        layout="main"
      >
        {renderMainPage()}
      </ReaderSettingsSheet>

      {sheet ? (
        <ReaderOptionsPanel
          initialPage={sheet}
          active={active}
          palette={palette}
          eyeCareStrength={eyeCareStrength}
          onEyeCareChange={onEyeCareChange}
          reduceMotion={reduceMotion}
          onOpenAutoReadSettings={onOpenAutoReadSettings}
          onDismiss={() => setSheet(null)}
        />
      ) : null}
    </>
  );
}

interface ReaderOptionsPanelProps extends SharedSettingsProps {
  initialPage: SheetRoot;
  reduceMotion: boolean;
  onDismiss: () => void;
}

/** 独立导航栈随原生面板一起卸载，关闭动画期间保留最后一页和分区。 */
function ReaderOptionsPanel({
  initialPage,
  active,
  palette,
  eyeCareStrength,
  onEyeCareChange,
  reduceMotion,
  onOpenAutoReadSettings,
  onDismiss,
}: ReaderOptionsPanelProps) {
  const [dismissTo, setDismissTo] = useState<'main' | 'autoRead' | null>(null);
  const visible = active && dismissTo === null;
  const { page, pushPage, navigation } = useReaderSettingsPages<SheetPage>(
    visible,
    { name: initialPage },
    shouldSlide,
    reduceMotion,
  );
  const pageLayout = getPageLayout(page);
  const colors = useReaderPanelColors(
    palette,
    pageLayout === 'list' && initialPage !== 'fonts' ? 'default' : 'tts',
  );
  const typography = useSection(colors, '排版', TYPOGRAPHY_SECTIONS);
  const appearance = useSection(colors, '主题与显示', APPEARANCE_SECTIONS);
  const pageTurn = useSection(colors, '翻页与手势', PAGE_TURN_SECTIONS);
  const toolbar = useSection(colors, '工具栏', TOOLBAR_SECTIONS);
  const sections = { typography, appearance, pageTurn, toolbar };
  const section = page.name in sections ? sections[page.name as keyof typeof sections] : null;
  const resetSection = page.name === 'swipe' ? 'swipe' : section?.value;

  const appTheme = useAppTheme();
  const systemScheme = useColorScheme();
  const { readerTheme, setTheme, customThemes, activeCustomTheme, activeCustomBackground } =
    useThemeSelection();
  const themeOverride = useReaderSettingsStore((state) => state.themeOverride);
  const followSystemAppearance = useReaderSettingsStore((state) => state.followSystemAppearance);
  const backgroundImageUri = useReaderSettingsStore((state) => state.backgroundImageUri);
  const setBackgroundImageUri = useReaderSettingsStore((state) => state.setBackgroundImageUri);
  const setCustomColors = useReaderSettingsStore((state) => state.setCustomColors);
  const setActiveCustomTheme = useReaderSettingsStore((state) => state.setActiveCustomTheme);
  const addCustomTheme = useReaderSettingsStore((state) => state.addCustomTheme);
  const removeCustomTheme = useReaderSettingsStore((state) => state.removeCustomTheme);
  const renameCustomTheme = useReaderSettingsStore((state) => state.renameCustomTheme);
  const setFollowSystemAppearance = useReaderSettingsStore(
    (state) => state.setFollowSystemAppearance,
  );
  const clickActions = useReaderSettingsStore((state) => state.clickActions);
  const setClickAction = useReaderSettingsStore((state) => state.setClickAction);
  const resetClickActions = useReaderSettingsStore((state) => state.resetClickActions);
  const doubleTapAction = useReaderSettingsStore((state) => state.doubleTapAction);
  const setDoubleTapAction = useReaderSettingsStore((state) => state.setDoubleTapAction);
  const longPressAction = useReaderSettingsStore((state) => state.longPressAction);
  const setLongPressAction = useReaderSettingsStore((state) => state.setLongPressAction);
  const pageTurnVibration = useReaderSettingsStore((state) => state.pageTurnVibration);
  const setPageTurnVibration = useReaderSettingsStore((state) => state.setPageTurnVibration);
  const pageTurnSound = useReaderSettingsStore((state) => state.pageTurnSound);
  const setPageTurnSound = useReaderSettingsStore((state) => state.setPageTurnSound);
  const animationDuration = useReaderSettingsStore((state) => state.animationDuration);
  const setAnimationDuration = useReaderSettingsStore((state) => state.setAnimationDuration);
  const swipeDistanceRatio = useReaderSettingsStore((state) => state.swipeDistanceRatio);
  const setSwipeDistanceRatio = useReaderSettingsStore((state) => state.setSwipeDistanceRatio);
  const swipeVelocityThreshold = useReaderSettingsStore((state) => state.swipeVelocityThreshold);
  const setSwipeVelocityThreshold = useReaderSettingsStore(
    (state) => state.setSwipeVelocityThreshold,
  );
  const volumeKeyPage = useReaderSettingsStore((state) => state.volumeKeyPage);
  const setVolumeKeyPage = useReaderSettingsStore((state) => state.setVolumeKeyPage);
  const screenOrientation = useReaderSettingsStore((state) => state.screenOrientation);
  const setScreenOrientation = useReaderSettingsStore((state) => state.setScreenOrientation);
  const showPageHeader = useReaderSettingsStore((state) => state.showPageHeader);
  const setShowPageHeader = useReaderSettingsStore((state) => state.setShowPageHeader);
  const showPageFooter = useReaderSettingsStore((state) => state.showPageFooter);
  const setShowPageFooter = useReaderSettingsStore((state) => state.setShowPageFooter);
  const hideStatusBar = useReaderSettingsStore((state) => state.hideStatusBar);
  const setHideStatusBar = useReaderSettingsStore((state) => state.setHideStatusBar);
  const hideNavigationBar = useReaderSettingsStore((state) => state.hideNavigationBar);
  const setHideNavigationBar = useReaderSettingsStore((state) => state.setHideNavigationBar);
  const toolbarTopActions = useReaderSettingsStore((state) => state.toolbarTopActions);
  const toolbarBottomActions = useReaderSettingsStore((state) => state.toolbarBottomActions);
  const toggleToolbarAction = useReaderSettingsStore((state) => state.toggleToolbarAction);
  const moveToolbarAction = useReaderSettingsStore((state) => state.moveToolbarAction);

  const [displayAnimationDuration, setAnimationDurationDraft, commitAnimationDuration] =
    useSliderDraft(animationDuration, setAnimationDuration);
  const [displaySwipeDistance, setSwipeDistanceDraft, commitSwipeDistance] = useSliderDraft(
    swipeDistanceRatio,
    setSwipeDistanceRatio,
  );
  const [displaySwipeVelocity, setSwipeVelocityDraft, commitSwipeVelocity] = useSliderDraft(
    swipeVelocityThreshold,
    setSwipeVelocityThreshold,
  );
  const [backgroundBusy, setBackgroundBusy] = useState(false);

  const customThemeLimitReached = customThemes.length >= READER_CUSTOM_THEME_LIMIT;
  const effectiveReaderTheme = resolveEffectiveReaderTheme(
    readerTheme,
    appTheme.scheme,
    followSystemAppearance,
    systemScheme,
    themeOverride,
  );
  const themeNote = themeOverride
    ? `本次阅读临时使用${READER_THEME_LABELS[effectiveReaderTheme]}主题`
    : effectiveReaderTheme !== readerTheme
      ? appTheme.scheme === 'dark'
        ? '应用为深色，正在使用夜间主题'
        : '系统为深色，正在使用夜间主题'
      : null;
  const followSystemFooter =
    themeNote ??
    (followSystemAppearance
      ? '系统切为深色时自动使用夜间主题'
      : '开启后，应用或系统为深色时自动使用夜间主题');

  const handlePickBackground = async () => {
    if (backgroundBusy) {
      return;
    }

    setBackgroundBusy(true);

    try {
      const result = await pickReaderBackgroundFromLibrary();

      if (result.status === 'denied') {
        Alert.alert('无法访问相册', '请在系统设置中允许阅读喵访问照片后重试。');
        return;
      }

      if (result.status === 'too_large') {
        Alert.alert('背景图过大', '请选择 2MB 以内的图片后重试。');
        return;
      }

      if (result.status !== 'picked') {
        return;
      }

      const previousUri = backgroundImageUri;
      setBackgroundImageUri(result.uri);

      if (previousUri) {
        void deleteReaderBackgroundFile(previousUri);
      }
    } catch {
      Alert.alert('选择背景图失败', '请重试。');
    } finally {
      setBackgroundBusy(false);
    }
  };

  const handleClearBackground = () => {
    const previousUri = backgroundImageUri;
    setBackgroundImageUri('');

    if (previousUri) {
      void deleteReaderBackgroundFile(previousUri);
    }
  };

  /** 未设置时直接打开相册；已设置时弹出系统操作表，选择更换或清除 */
  const handleBackgroundPress = () => {
    if (backgroundBusy) {
      return;
    }

    if (!backgroundImageUri) {
      void handlePickBackground();
      return;
    }

    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: ['从相册更换', '清除背景图', '取消'],
        destructiveButtonIndex: 1,
        cancelButtonIndex: 2,
        userInterfaceStyle: colors.dark ? 'dark' : 'light',
      },
      (index) => {
        if (index === 0) {
          void handlePickBackground();
        }

        if (index === 1) {
          handleClearBackground();
        }
      },
    );
  };

  const handleAddCustomTheme = () => {
    if (customThemeLimitReached) {
      return;
    }

    addCustomTheme();
  };

  /** 修改的是当前自定义主题；正在用其他主题时顺带切过去，改动才看得见 */
  const handleSelectCustomColor = (color: string) => {
    setCustomColors({ background: color });

    if (readerTheme !== 'custom') {
      setTheme('custom');
    }
  };

  const handleRenameCustomTheme = (record: ReaderCustomThemeRecord) => {
    Alert.prompt(
      '重命名主题',
      undefined,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '保存',
          onPress: (value) => {
            const trimmed = (value ?? '').trim();

            if (!trimmed) {
              Alert.alert('名称不能为空', '请输入自定义主题名称。');
              return;
            }

            renameCustomTheme(record.id, trimmed);
          },
        },
      ],
      'plain-text',
      record.name,
    );
  };

  const handleRemoveCustomTheme = (record: ReaderCustomThemeRecord) => {
    if (customThemes.length <= 1) {
      Alert.alert('至少保留一套主题', '自定义主题至少需要保留一套。');
      return;
    }

    Alert.alert('删除自定义主题', `确定删除「${record.name}」吗？删除后无法恢复。`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => removeCustomTheme(record.id),
      },
    ]);
  };

  const renderChoiceRows = <T extends string | number>(
    options: readonly T[],
    current: T,
    getLabel: (option: T) => string,
    onSelect: (option: T) => void,
  ) =>
    options.map((option) => (
      <SettingsRow
        key={String(option)}
        colors={colors}
        label={getLabel(option)}
        checked={option === current}
        onPress={() => onSelect(option)}
      />
    ));

  const renderAppearancePage = () => {
    if (appearance.value === 'theme') {
      return (
        <SettingsGroup colors={colors} footer={followSystemFooter}>
          <SettingsRow
            colors={colors}
            label="自定义主题"
            value={activeCustomTheme?.name}
            chevron
            onPress={() => pushPage({ name: 'customThemes' })}
          />
          <SettingsRow
            colors={colors}
            label="背景图"
            value={backgroundImageUri ? '已设置' : '未设置'}
            disabled={backgroundBusy}
            accessory={
              backgroundBusy ? <ActivityIndicator size="small" color={colors.secondary} /> : null
            }
            onPress={handleBackgroundPress}
          />
          <SettingsSwitchRow
            colors={colors}
            label="跟随系统外观"
            value={followSystemAppearance}
            onValueChange={setFollowSystemAppearance}
          />
        </SettingsGroup>
      );
    }
    if (appearance.value === 'page') {
      return (
        <SettingsGroup colors={colors} footer={DISPLAY_FOOTER}>
          <SettingsSwitchRow
            colors={colors}
            label="显示页眉"
            value={showPageHeader}
            onValueChange={setShowPageHeader}
          />
          <SettingsSwitchRow
            colors={colors}
            label="显示页脚"
            value={showPageFooter}
            onValueChange={setShowPageFooter}
          />
          <SettingsSwitchRow
            colors={colors}
            label="隐藏状态栏"
            value={hideStatusBar}
            onValueChange={setHideStatusBar}
          />
          <SettingsSwitchRow
            colors={colors}
            label="隐藏底部横条"
            value={hideNavigationBar}
            onValueChange={setHideNavigationBar}
          />
        </SettingsGroup>
      );
    }
    return (
      <SettingsGroup colors={colors}>
        <SettingsSliderRow
          colors={colors}
          label="护眼"
          valueText={
            eyeCareStrength <= 0
              ? '关'
              : `${Math.round((eyeCareStrength / EYE_CARE_RANGE.max) * 100)}%`
          }
          value={eyeCareStrength}
          min={EYE_CARE_RANGE.min}
          max={EYE_CARE_RANGE.max}
          step={EYE_CARE_RANGE.step}
          onPreview={onEyeCareChange}
          onCommit={onEyeCareChange}
        />
        <SettingsRow
          colors={colors}
          label="屏幕方向"
          value={READER_SCREEN_ORIENTATION_LABELS[screenOrientation]}
          chevron
          onPress={() => pushPage({ name: 'orientation' })}
        />
      </SettingsGroup>
    );
  };

  const renderPageTurnPage = () =>
    pageTurn.value === 'turn' ? (
      <SettingsGroup colors={colors} footer={VOLUME_KEY_FOOTER}>
        <SettingsRow
          colors={colors}
          label="自动阅读设置"
          chevron
          onPress={() => setDismissTo('autoRead')}
        />
        <SettingsSliderRow
          colors={colors}
          label="翻页动画"
          valueText={displayAnimationDuration <= 0 ? '无动画' : `${displayAnimationDuration}ms`}
          value={displayAnimationDuration}
          min={PAGE_ANIMATION_DURATION_RANGE.min}
          max={PAGE_ANIMATION_DURATION_RANGE.max}
          step={PAGE_ANIMATION_DURATION_RANGE.step}
          onPreview={setAnimationDurationDraft}
          onCommit={commitAnimationDuration}
        />
        <SettingsSwitchRow
          colors={colors}
          label="翻页震动"
          value={pageTurnVibration}
          onValueChange={setPageTurnVibration}
        />
        <SettingsSwitchRow
          colors={colors}
          label="翻页音效"
          value={pageTurnSound}
          onValueChange={setPageTurnSound}
        />
        <SettingsSwitchRow
          colors={colors}
          label="音量键翻页"
          value={volumeKeyPage}
          onValueChange={setVolumeKeyPage}
        />
      </SettingsGroup>
    ) : (
      <SettingsGroup colors={colors}>
        <SettingsRow
          colors={colors}
          label="点击区域"
          chevron
          onPress={() => pushPage({ name: 'clickZones' })}
        />
        <SettingsRow
          colors={colors}
          label="双击动作"
          value={READER_CLICK_ACTION_LABELS[doubleTapAction]}
          chevron
          onPress={() => pushPage({ name: 'doubleTap' })}
        />
        <SettingsRow
          colors={colors}
          label="长按动作"
          value={getReaderLongPressActionLabel(longPressAction)}
          chevron
          onPress={() => pushPage({ name: 'longPress' })}
        />
        <SettingsRow
          colors={colors}
          label="滑动翻页"
          chevron
          onPress={() => pushPage({ name: 'swipe' })}
        />
      </SettingsGroup>
    );

  const renderSwipePage = () => (
    <SettingsGroup colors={colors} footer={SWIPE_FOOTER}>
      <SettingsSliderRow
        colors={colors}
        label="位移阈值"
        valueText={`${Math.round(displaySwipeDistance * 100)}%`}
        value={displaySwipeDistance}
        min={SWIPE_DISTANCE_RATIO_RANGE.min}
        max={SWIPE_DISTANCE_RATIO_RANGE.max}
        step={SWIPE_DISTANCE_RATIO_RANGE.step}
        onPreview={setSwipeDistanceDraft}
        onCommit={commitSwipeDistance}
      />
      <SettingsSliderRow
        colors={colors}
        label="速度阈值"
        valueText={`${displaySwipeVelocity.toFixed(1)} 页/秒`}
        value={displaySwipeVelocity}
        min={SWIPE_VELOCITY_RANGE.min}
        max={SWIPE_VELOCITY_RANGE.max}
        step={SWIPE_VELOCITY_RANGE.step}
        onPreview={setSwipeVelocityDraft}
        onCommit={commitSwipeVelocity}
      />
    </SettingsGroup>
  );

  const renderCustomThemesPage = () => (
    <>
      <SettingsGroup
        colors={colors}
        header={`已保存 ${customThemes.length}/${READER_CUSTOM_THEME_LIMIT}`}
      >
        {customThemes.map((item) => (
          <SettingsRow
            key={item.id}
            colors={colors}
            label={item.name}
            checked={readerTheme === 'custom' && item.id === activeCustomTheme?.id}
            leading={
              <View
                style={[
                  styles.colorDot,
                  { backgroundColor: item.background, borderColor: colors.separator },
                ]}
              />
            }
            accessibilityLabel={`使用主题 ${item.name}`}
            onPress={() => setActiveCustomTheme(item.id)}
            accessory={
              <View style={styles.rowActions}>
                <PanelIconButton
                  symbol="pencil"
                  color={colors.secondary}
                  label={`重命名主题 ${item.name}`}
                  onPress={() => handleRenameCustomTheme(item)}
                />
                <PanelIconButton
                  symbol="trash"
                  color={colors.secondary}
                  label={`删除主题 ${item.name}`}
                  onPress={() => handleRemoveCustomTheme(item)}
                />
              </View>
            }
          />
        ))}
        <SettingsRow
          colors={colors}
          label="新增主题"
          tone="accent"
          disabled={customThemeLimitReached}
          onPress={handleAddCustomTheme}
        />
      </SettingsGroup>

      <SettingsGroup colors={colors} header="背景色" footer={CUSTOM_COLOR_FOOTER}>
        <View style={styles.swatchGrid}>
          {READER_BACKGROUND_SWATCHES.map((color) => {
            const selected = activeCustomBackground.toLowerCase() === color.toLowerCase();

            return (
              <Pressable
                key={color}
                onPress={() => handleSelectCustomColor(color)}
                accessibilityRole="button"
                accessibilityLabel={`背景色 ${color}`}
                accessibilityState={{ selected }}
                style={[
                  styles.swatchRing,
                  { borderColor: selected ? colors.accent : 'transparent' },
                ]}
              >
                <View
                  style={[styles.swatch, { backgroundColor: color, borderColor: colors.separator }]}
                />
              </Pressable>
            );
          })}
        </View>
      </SettingsGroup>
    </>
  );

  const renderClickZonesPage = () => (
    <>
      <SettingsGroup colors={colors} inset={false} footer={CLICK_ZONE_FOOTER}>
        <View style={styles.clickGrid}>
          {CLICK_GRID_INDEXES.map((row) => (
            <View key={row} style={styles.clickGridRow}>
              {CLICK_GRID_INDEXES.map((column) => {
                const index = row * 3 + column;
                const zoneLabel = READER_CLICK_ZONE_LABELS[index];
                const actionLabel = READER_CLICK_ACTION_LABELS[clickActions[index]] ?? '菜单';

                return (
                  <Pressable
                    key={zoneLabel}
                    onPress={() => pushPage({ name: 'clickZone', zone: index })}
                    accessibilityRole="button"
                    accessibilityLabel={`${zoneLabel}：${actionLabel}`}
                    style={({ pressed }) => [
                      styles.clickCell,
                      { backgroundColor: pressed ? colors.control : colors.group },
                    ]}
                  >
                    <AppText variant="caption2" style={{ color: colors.secondary }}>
                      {zoneLabel}
                    </AppText>
                    <AppText
                      variant="footnote"
                      numberOfLines={2}
                      style={[styles.clickCellAction, { color: colors.text }]}
                    >
                      {actionLabel}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </SettingsGroup>

      <SettingsGroup colors={colors}>
        <SettingsRow
          colors={colors}
          label="恢复默认点击区域"
          tone="accent"
          onPress={resetClickActions}
        />
      </SettingsGroup>
    </>
  );

  const renderClickZonePage = (zone: number) => (
    <SettingsGroup colors={colors} header="点按后执行">
      {renderChoiceRows(
        READER_CLICK_ACTION_IDS,
        clickActions[zone],
        (option) => READER_CLICK_ACTION_LABELS[option],
        (option) => setClickAction(zone, option),
      )}
    </SettingsGroup>
  );

  /** 一条工具栏的编辑列表：已显示的按钮可移除、调整顺序，未显示的按钮单独一组，点按重新添加 */
  const renderToolbarGroup = (group: ReaderToolbarGroup) => {
    const actions: readonly ReaderToolbarAction[] =
      group === 'top' ? getReaderMoreActions(toolbarTopActions) : toolbarBottomActions;
    const pool: readonly ReaderToolbarAction[] =
      group === 'top'
        ? getReaderMoreActions(READER_TOP_TOOLBAR_ACTIONS)
        : READER_BOTTOM_TOOLBAR_ACTIONS;
    const hiddenActions = pool.filter((action) => !actions.includes(action));
    const groupLabel = group === 'top' ? '更多菜单' : '底栏';

    return (
      <>
        {actions.length > 0 ? (
          <SettingsGroup
            colors={colors}
            header={groupLabel}
            footer={group === 'bottom' ? BOTTOM_TOOLBAR_FOOTER : undefined}
          >
            {actions.map((action, index) => {
              const label = READER_TOOLBAR_ACTION_LABELS[action];
              const locked =
                group === 'bottom' &&
                (FIXED_BOTTOM_ACTIONS.includes(action) || actions.length <= 1);

              return (
                <SettingsRow
                  key={action}
                  colors={colors}
                  label={label}
                  leading={
                    locked ? (
                      <View
                        style={styles.iconSlot}
                        accessible
                        accessibilityLabel={`${label}固定保留`}
                      >
                        <SymbolView name="lock.fill" size={15} tintColor={colors.secondary} />
                      </View>
                    ) : (
                      <PanelIconButton
                        symbol="minus.circle.fill"
                        color={colors.danger}
                        size={20}
                        label={`移除${label}`}
                        onPress={() => toggleToolbarAction(group, action)}
                      />
                    )
                  }
                  accessory={
                    <View style={styles.rowActions}>
                      <PanelIconButton
                        symbol="chevron.up"
                        color={colors.text}
                        label={`上移${label}`}
                        disabled={locked || index === 0}
                        onPress={() => moveToolbarAction(group, action, -1)}
                      />
                      <PanelIconButton
                        symbol="chevron.down"
                        color={colors.text}
                        label={`下移${label}`}
                        disabled={
                          locked ||
                          index === actions.length - 1 ||
                          FIXED_BOTTOM_ACTIONS.includes(actions[index + 1])
                        }
                        onPress={() => moveToolbarAction(group, action, 1)}
                      />
                    </View>
                  }
                />
              );
            })}
          </SettingsGroup>
        ) : null}

        {hiddenActions.length > 0 ? (
          <SettingsGroup colors={colors} header={group === 'top' ? '未显示的菜单项' : '底栏未显示'}>
            {hiddenActions.map((action) => {
              const label = READER_TOOLBAR_ACTION_LABELS[action];

              return (
                <SettingsRow
                  key={action}
                  colors={colors}
                  label={label}
                  leading={
                    <View style={styles.iconSlot}>
                      <SymbolView name="plus.circle.fill" size={20} tintColor={colors.success} />
                    </View>
                  }
                  accessibilityLabel={`添加${label}`}
                  onPress={() => toggleToolbarAction(group, action)}
                />
              );
            })}
          </SettingsGroup>
        ) : null}
      </>
    );
  };

  const renderToolbarPage = () => (
    <>
      {toolbar.value === 'top' ? (
        <SettingsGroup colors={colors} header="顶栏" footer={TOP_TOOLBAR_FOOTER}>
          <SettingsSwitchRow
            colors={colors}
            label="显示换源按钮"
            value={toolbarTopActions.includes('switchSource')}
            onValueChange={() => toggleToolbarAction('top', 'switchSource')}
          />
        </SettingsGroup>
      ) : null}
      {renderToolbarGroup(toolbar.value)}
    </>
  );

  const renderPage = () => {
    switch (page.name) {
      case 'more':
        return <ReaderMoreSettings colors={colors} onOpen={pushPage} />;
      case 'pageMode':
        return <ReaderPageModeSettings colors={colors} />;
      case 'fonts':
        return (
          <ReaderFontSettings
            colors={colors}
            onOpenLicense={() => pushPage({ name: 'fontLicense' })}
          />
        );
      case 'fontLicense':
        return <ReaderFontLicense colors={colors} />;
      case 'typography':
        return <ReaderTypographySettings colors={colors} section={typography.value} />;
      case 'appearance':
        return renderAppearancePage();
      case 'pageTurn':
        return renderPageTurnPage();
      case 'toolbar':
        return renderToolbarPage();
      case 'customThemes':
        return renderCustomThemesPage();
      case 'clickZones':
        return renderClickZonesPage();
      case 'clickZone':
        return renderClickZonePage(page.zone);
      case 'doubleTap':
        return (
          <SettingsGroup colors={colors} footer={DOUBLE_TAP_FOOTER}>
            {renderChoiceRows(
              READER_CLICK_ACTION_IDS,
              doubleTapAction,
              (option) => READER_CLICK_ACTION_LABELS[option],
              setDoubleTapAction,
            )}
          </SettingsGroup>
        );
      case 'longPress':
        return (
          <SettingsGroup colors={colors} footer={LONG_PRESS_FOOTER}>
            {renderChoiceRows(
              READER_LONG_PRESS_ACTION_OPTIONS,
              longPressAction,
              getReaderLongPressActionLabel,
              setLongPressAction,
            )}
          </SettingsGroup>
        );
      case 'swipe':
        return renderSwipePage();
      case 'orientation':
        return (
          <SettingsGroup colors={colors} footer={ORIENTATION_FOOTER}>
            {renderChoiceRows(
              READER_SCREEN_ORIENTATION_ORDER,
              screenOrientation,
              (option) => READER_SCREEN_ORIENTATION_LABELS[option],
              setScreenOrientation,
            )}
          </SettingsGroup>
        );
    }
  };

  return (
    <ReaderSettingsSheet
      visible={visible}
      colors={colors}
      palette={palette}
      presentation="native"
      closeLabel={`关闭${getPageTitle({ name: initialPage })}`}
      backOnRight={page.name === 'fontLicense'}
      compactHeight={initialPage === 'fonts' ? 480 : undefined}
      onClose={() => setDismissTo((target) => target ?? 'main')}
      onDismiss={() => {
        onDismiss();
        if (active && dismissTo === 'autoRead') onOpenAutoReadSettings();
      }}
      title={getPageTitle(page)}
      sectionBar={section?.bar}
      pageKey={`${getPageKey(page)}-${section?.value ?? ''}`}
      layout={pageLayout}
      navigation={navigation}
    >
      {renderPage()}
      {resetSection ? <ReaderSectionReset palette={palette} section={resetSection} /> : null}
    </ReaderSettingsSheet>
  );
}

const styles = StyleSheet.create({
  mainPage: {
    paddingHorizontal: 4,
    paddingTop: 2,
    paddingBottom: 9,
  },
  controlRow: {
    flexDirection: 'row',
    marginTop: 8,
    gap: 12,
  },
  mainMenu: {
    flexDirection: 'row',
    marginTop: 5,
    gap: 8,
  },
  menuEntry: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 4,
    borderRadius: 14,
    gap: 6,
  },
  menuLabel: {
    flexShrink: 1,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  fontControl: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: 14,
    overflow: 'hidden',
  },
  fontSizeBar: {
    width: '50%',
    minWidth: 135,
  },
  fontPicker: {
    flex: 1,
    paddingHorizontal: 8,
    gap: 6,
  },
  fontName: {
    flexShrink: 1,
    fontWeight: '500',
  },
  fontSizeButton: {
    flex: 1,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fontSizeDivider: {
    width: StyleSheet.hairlineWidth,
    height: 20,
  },
  fontSizeValue: {
    width: '29%',
    alignItems: 'center',
  },
  tabularNumber: {
    fontVariant: ['tabular-nums'],
  },
  brightnessBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 50,
  },
  followBrightness: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: 5,
    marginLeft: 4,
  },
  themeRow: {
    flexGrow: 0,
    marginHorizontal: -20,
    marginTop: 10,
  },
  themeList: {
    flexGrow: 1,
    paddingHorizontal: THEME_ROW_INSET,
  },
  themeOption: {
    width: THEME_OPTION_WIDTH,
    flexGrow: 1,
    minHeight: 85,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  themeRing: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    padding: 3,
  },
  themeSwatch: {
    flex: 1,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clickGrid: {
    gap: 6,
  },
  clickGridRow: {
    flexDirection: 'row',
    gap: 6,
  },
  clickCell: {
    flex: 1,
    minHeight: 64,
    paddingHorizontal: 6,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  clickCellAction: {
    fontWeight: '600',
    textAlign: 'center',
  },
  colorDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconSlot: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 14,
  },
  swatchRing: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pressed: {
    opacity: 0.6,
  },
  disabled: {
    opacity: 0.35,
  },
});
