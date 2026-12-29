import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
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
import { ReaderFontDownloads } from '@/features/reader/components/ReaderFontDownloads';
import { READER_FONT_LICENSE } from '@/features/reader/fontLicenses';
import {
  ReaderSettingsSheet,
  useReaderSettingsPages,
} from '@/features/reader/components/ReaderSettingsSheet';
import {
  PanelIconButton,
  ReaderPanelSlider,
  ReaderSegmentedControl,
  SettingsGroup,
  SettingsRow,
  SettingsSegmentedRow,
  SettingsSliderRow,
  SettingsStepperRow,
  SettingsSwitchRow,
  useReaderPanelColors,
} from '@/features/reader/components/ReaderSettingsControls';
import { useSystemBrightness } from '@/features/reader/useReaderBrightness';
import { useAppTheme } from '@/theme';
import { deleteReaderFontFile, pickReaderFontFile } from '@/services/readerFonts';
import {
  deleteReaderBackgroundFile,
  pickReaderBackgroundFromLibrary,
} from '@/services/readerBackgroundImage';
import {
  BRIGHTNESS_RANGE,
  EYE_CARE_RANGE,
  FIRST_LINE_INDENT_OPTIONS,
  FONT_SIZE_RANGE,
  LETTER_SPACING_RANGE,
  LINE_HEIGHT_RANGE,
  PADDING_HORIZONTAL_RANGE,
  PARAGRAPH_SPACING_RANGE,
  READER_IMAGE_STYLE_LABELS,
  READER_IMAGE_STYLE_ORDER,
  READER_MODE_LABELS,
  READER_MODE_ORDER,
  READER_THEME_LABELS,
  READER_THEME_ORDER,
  SYSTEM_BRIGHTNESS,
  TITLE_SCALE_RANGE,
  TITLE_WEIGHT_LABELS,
  TITLE_WEIGHT_OPTIONS,
  getActiveReaderFont,
  useReaderSettingsStore,
  type ReaderThemeKey,
} from '@/stores/readerSettingsStore';
import {
  READER_FONT_LIMIT,
  READER_SYSTEM_FONT_ID,
  type ReaderFontRecord,
} from '@/theme/readerFonts';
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
  type ReaderToolbarAction,
  type ReaderToolbarGroup,
} from '@/theme/readerToolbar';

interface ReaderSettingsPanelProps {
  pages: ReturnType<typeof useReaderSettingsNavigation>;
  active: boolean;
  palette: ReaderPalette;
  eyeCareStrength: number;
  onEyeCareChange: (value: number) => void;
  autoReadActive: boolean;
  onToggleAutoRead: () => void;
  onOpenAutoReadSettings: () => void;
}

/** 步进器判断是否到达边界时的浮点容差 */
const RANGE_EPSILON = 0.001;

/** 面板内的页面：首页、翻页方式、更多设置及各级子页 */
type PanelPage =
  | { name: 'main' }
  | { name: 'pageMode' }
  | { name: 'more' }
  | { name: 'typography' }
  | { name: 'appearance' }
  | { name: 'pageTurn' }
  | { name: 'toolbar' }
  | { name: 'fonts' }
  | { name: 'fontLicense' }
  | { name: 'customThemes' }
  | { name: 'clickZones' }
  | { name: 'clickZone'; zone: number }
  | { name: 'doubleTap' }
  | { name: 'longPress' }
  | { name: 'swipe' }
  | { name: 'orientation' };

const MAIN_MENU_ENTRIES = [
  { name: 'pageMode', label: '翻页方式' },
  { name: 'more', label: '更多设置' },
] as const;

const PAGE_MODE_SEGMENTS = READER_MODE_ORDER.map((value) => ({
  value,
  label: READER_MODE_LABELS[value],
}));

const FIRST_LINE_INDENT_SEGMENTS = FIRST_LINE_INDENT_OPTIONS.map((value) => ({
  value,
  label: value === 0 ? '无' : `${value} 字`,
}));

const TEXT_ALIGN_SEGMENTS = [
  { value: 'start', label: '左对齐' },
  { value: 'justify', label: '两端对齐' },
] as const;

const TITLE_WEIGHT_SEGMENTS = TITLE_WEIGHT_OPTIONS.map((value) => ({
  value,
  label: TITLE_WEIGHT_LABELS[value],
}));

const IMAGE_STYLE_SEGMENTS = READER_IMAGE_STYLE_ORDER.map((value) => ({
  value,
  label: READER_IMAGE_STYLE_LABELS[value],
}));

/** 九宫格的行、列下标 */
const CLICK_GRID_INDEXES = [0, 1, 2] as const;

/** 底栏固定保留的按钮，放宽成全部按钮类型便于判断 */
const FIXED_BOTTOM_ACTIONS: readonly ReaderToolbarAction[] = READER_FIXED_BOTTOM_TOOLBAR_ACTIONS;

/** 「更多设置」的四个分类入口 */
const MORE_SETTINGS_CATEGORIES = [
  { page: 'typography', label: '排版', symbol: 'textformat' },
  { page: 'appearance', label: '主题与显示', symbol: 'circle.lefthalf.filled' },
  { page: 'pageTurn', label: '翻页与手势', symbol: 'hand.tap.fill' },
  { page: 'toolbar', label: '工具栏', symbol: 'menubar.dock.rectangle' },
] as const;

/**
 * 分类入口行首的图标位边长，与工具栏页的行首按钮一致。
 * expo-symbols 在 iOS 上固定按系统字号（14pt）生成图标，默认再等比缩放进方框，「Aa」这类宽图标会被压小；
 * 分类入口改为在图标位里居中、按原始尺寸绘制（大号比例），几个图标的视觉大小才一致。
 */
const CATEGORY_ICON_SLOT = 32;
/** 分类入口的分隔线从文字处开始：行内边距 16 + 图标位 + 图标与文字的间距 10 */
const CATEGORY_SEPARATOR_INSET = 16 + CATEGORY_ICON_SLOT + 10;

const CHINESE_TYPOGRAPHY_FOOTER =
  '中文排版优化：规范中文标点、避免标点落在行首，并识别 [newpage] 分页与 <usehtml> 片段';
const IMAGE_STYLE_FOOTER =
  '只作用于在线书源正文的图片：铺满让图片占满正文宽度，单图让每张图片独占一页并自动切换为覆盖翻页；跟随书源时按书源规则与图片参数显示，图片样式不影响本地书籍';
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
const TOP_TOOLBAR_FOOTER = '返回按钮与书名固定显示';
const BOTTOM_TOOLBAR_FOOTER = '「外观」固定在底栏最右侧';

export type ReaderSettingsLayout = 'main' | 'menu' | 'picker' | 'list';

export function useReaderSettingsNavigation(visible: boolean, reduceMotion = false) {
  return useReaderSettingsPages<PanelPage>(
    visible,
    { name: 'main' },
    (from, to) => getPageLayout(from) === 'list' && getPageLayout(to) === 'list',
    reduceMotion,
  );
}

function getPageLayout(page: PanelPage): ReaderSettingsLayout {
  switch (page.name) {
    case 'main':
      return 'main';
    case 'pageMode':
      return 'picker';
    case 'more':
      return 'menu';
    default:
      return 'list';
  }
}

/** 滚动视图的 key：切换页面时重建，滚动位置回到顶部 */
function getPageKey(page: PanelPage): string {
  if (page.name === 'clickZone') {
    return `clickZone-${page.zone}`;
  }

  return page.name;
}

function getPageTitle(page: PanelPage): string | null {
  switch (page.name) {
    case 'main':
      return null;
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

/** 拖动时只预览，松手时提交。若底栏在拖动中收起，卸载时保存最后一次预览。 */
function useSliderDraft(value: number, save: (next: number) => void) {
  const [draft, setDraft] = useState<number | null>(null);
  const pending = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pending.current !== null) {
        save(pending.current);
      }
    };
  }, [save]);

  const preview = (next: number) => {
    pending.current = next;
    setDraft(next);
  };

  const commit = (next: number) => {
    pending.current = null;
    setDraft(null);
    save(next);
  };

  return [draft ?? value, preview, commit] as const;
}

/**
 * 阅读设置嵌入底栏，首页提供亮度、字号与字体、主题，以及自动阅读、翻页方式和更多设置入口。
 */
export function ReaderSettingsPanel({
  pages: { page, pushPage, navigation },
  active,
  palette,
  eyeCareStrength,
  onEyeCareChange,
  autoReadActive,
  onToggleAutoRead,
  onOpenAutoReadSettings,
}: ReaderSettingsPanelProps) {
  const colors = useReaderPanelColors(palette);
  const appTheme = useAppTheme();
  const systemScheme = useColorScheme();
  const brightness = useReaderSettingsStore((state) => state.brightness);
  const setBrightness = useReaderSettingsStore((state) => state.setBrightness);
  const followsSystem = brightness === SYSTEM_BRIGHTNESS;
  const systemBrightness = useSystemBrightness(active && followsSystem);
  const sliderBrightness = Math.max(
    BRIGHTNESS_RANGE.min,
    followsSystem ? systemBrightness : brightness,
  );
  const mode = useReaderSettingsStore((state) => state.mode);
  const fontSize = useReaderSettingsStore((state) => state.fontSize);
  const lineHeight = useReaderSettingsStore((state) => state.lineHeight);
  const paragraphSpacing = useReaderSettingsStore((state) => state.paragraphSpacing);
  const paddingHorizontal = useReaderSettingsStore((state) => state.paddingHorizontal);
  const firstLineIndent = useReaderSettingsStore((state) => state.firstLineIndent);
  const fullJustify = useReaderSettingsStore((state) => state.fullJustify);
  const letterSpacing = useReaderSettingsStore((state) => state.letterSpacing);
  const chineseTypography = useReaderSettingsStore((state) => state.chineseTypography);
  const titleScale = useReaderSettingsStore((state) => state.titleScale);
  const titleWeight = useReaderSettingsStore((state) => state.titleWeight);
  const activeFont = useReaderSettingsStore(getActiveReaderFont);
  const fontName = activeFont?.name ?? '系统字体';
  const readerTheme = useReaderSettingsStore((state) => state.theme);
  const themeOverride = useReaderSettingsStore((state) => state.themeOverride);
  const setMode = useReaderSettingsStore((state) => state.setMode);
  const setFontFamily = useReaderSettingsStore((state) => state.setFontFamily);
  const setTheme = useReaderSettingsStore((state) => state.setTheme);
  const increaseFontSize = useReaderSettingsStore((state) => state.increaseFontSize);
  const decreaseFontSize = useReaderSettingsStore((state) => state.decreaseFontSize);
  const increaseLineHeight = useReaderSettingsStore((state) => state.increaseLineHeight);
  const decreaseLineHeight = useReaderSettingsStore((state) => state.decreaseLineHeight);
  const increaseParagraphSpacing = useReaderSettingsStore(
    (state) => state.increaseParagraphSpacing,
  );
  const decreaseParagraphSpacing = useReaderSettingsStore(
    (state) => state.decreaseParagraphSpacing,
  );
  const increasePaddingHorizontal = useReaderSettingsStore(
    (state) => state.increasePaddingHorizontal,
  );
  const decreasePaddingHorizontal = useReaderSettingsStore(
    (state) => state.decreasePaddingHorizontal,
  );
  const setFirstLineIndent = useReaderSettingsStore((state) => state.setFirstLineIndent);
  const setFullJustify = useReaderSettingsStore((state) => state.setFullJustify);
  const setLetterSpacing = useReaderSettingsStore((state) => state.setLetterSpacing);
  const setChineseTypography = useReaderSettingsStore((state) => state.setChineseTypography);
  const setTitleScale = useReaderSettingsStore((state) => state.setTitleScale);
  const setTitleWeight = useReaderSettingsStore((state) => state.setTitleWeight);
  const imageStyle = useReaderSettingsStore((state) => state.imageStyle);
  const setImageStyle = useReaderSettingsStore((state) => state.setImageStyle);

  const customThemes = useReaderSettingsStore((state) => state.customThemes);
  const activeCustomThemeId = useReaderSettingsStore((state) => state.activeCustomThemeId);
  const followSystemAppearance = useReaderSettingsStore((state) => state.followSystemAppearance);
  const backgroundImageUri = useReaderSettingsStore((state) => state.backgroundImageUri);
  const setBackgroundImageUri = useReaderSettingsStore((state) => state.setBackgroundImageUri);
  const customFonts = useReaderSettingsStore((state) => state.customFonts);
  const setCustomColors = useReaderSettingsStore((state) => state.setCustomColors);
  const setActiveCustomTheme = useReaderSettingsStore((state) => state.setActiveCustomTheme);
  const addCustomTheme = useReaderSettingsStore((state) => state.addCustomTheme);
  const removeCustomTheme = useReaderSettingsStore((state) => state.removeCustomTheme);
  const renameCustomTheme = useReaderSettingsStore((state) => state.renameCustomTheme);
  const setFollowSystemAppearance = useReaderSettingsStore(
    (state) => state.setFollowSystemAppearance,
  );
  const addCustomFont = useReaderSettingsStore((state) => state.addCustomFont);
  const removeCustomFont = useReaderSettingsStore((state) => state.removeCustomFont);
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
  const resetToolbarLayout = useReaderSettingsStore((state) => state.resetToolbarLayout);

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
  const [displayLetterSpacing, setLetterSpacingDraft, commitLetterSpacing] = useSliderDraft(
    letterSpacing,
    setLetterSpacing,
  );
  const [displayTitleScale, setTitleScaleDraft, commitTitleScale] = useSliderDraft(
    titleScale,
    setTitleScale,
  );
  const [fontBusy, setFontBusy] = useState(false);
  const [backgroundBusy, setBackgroundBusy] = useState(false);

  const activeCustomTheme =
    customThemes.find((item) => item.id === activeCustomThemeId) ?? customThemes[0];
  const activeCustomBackground =
    activeCustomTheme?.background ?? READER_CUSTOM_COLORS_DEFAULT.background;
  const fontLimitReached = customFonts.length >= READER_FONT_LIMIT;
  const customThemeLimitReached = customThemes.length >= READER_CUSTOM_THEME_LIMIT;
  const canDecreaseFont = fontSize > FONT_SIZE_RANGE.min;
  const canIncreaseFont = fontSize < FONT_SIZE_RANGE.max;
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

  const handlePickFont = async () => {
    if (fontBusy || fontLimitReached) {
      return;
    }

    setFontBusy(true);

    try {
      const result = await pickReaderFontFile();

      if (result.status === 'error') {
        Alert.alert('字体导入失败', result.message);
        return;
      }

      if (result.status === 'cancelled') {
        return;
      }

      addCustomFont(result.font);
    } finally {
      setFontBusy(false);
    }
  };

  const handleRemoveFont = (font: ReaderFontRecord) => {
    Alert.alert('删除字体', `删除「${font.name}」后需要重新导入字体文件。`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          void deleteReaderFontFile(font.uri);
          removeCustomFont(font.id);
        },
      },
    ]);
  };

  const handlePickBackground = async () => {
    if (backgroundBusy) {
      return;
    }

    setBackgroundBusy(true);

    try {
      const result = await pickReaderBackgroundFromLibrary();

      if (result.status === 'denied') {
        Alert.alert('无法访问相册', '请在系统设置中允许 ReadFlow 访问照片后重试。');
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

  const renderThemeOption = (key: ReaderThemeKey) => {
    const preview =
      key === 'custom'
        ? resolveReaderPalette('custom', { background: activeCustomBackground })
        : resolveReaderPalette(key);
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
        <View style={[styles.themeRing, { borderColor: selected ? colors.accent : 'transparent' }]}>
          <View
            style={[
              styles.themeSwatch,
              { backgroundColor: preview.background, borderColor: colors.separator },
            ]}
          >
            <AppText style={[styles.themeSample, { color: preview.text }]}>Aa</AppText>
          </View>
        </View>

        <AppText
          variant="caption2"
          numberOfLines={1}
          style={{
            color: selected ? colors.text : colors.secondary,
            fontWeight: selected ? '600' : '400',
          }}
        >
          {label}
        </AppText>
      </Pressable>
    );
  };

  const renderMainPage = () => (
    <>
      <View style={[styles.brightnessBar, { backgroundColor: colors.group }]}>
        <SymbolView name="sun.min" size={15} weight="medium" tintColor={colors.secondary} />
        <ReaderPanelSlider
          colors={colors}
          value={sliderBrightness}
          min={BRIGHTNESS_RANGE.min}
          max={BRIGHTNESS_RANGE.max}
          step={BRIGHTNESS_RANGE.step}
          accessibilityLabel="亮度"
          onPreview={setBrightness}
          onCommit={setBrightness}
        />
        <SymbolView name="sun.max" size={20} weight="medium" tintColor={colors.secondary} />
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel="亮度跟随系统"
          accessibilityState={{ checked: followsSystem }}
          onPress={() => setBrightness(followsSystem ? sliderBrightness : SYSTEM_BRIGHTNESS)}
          style={({ pressed }) => [styles.followBrightness, pressed && styles.pressed]}
        >
          <SymbolView
            name={followsSystem ? 'checkmark.circle.fill' : 'circle'}
            size={17}
            tintColor={followsSystem ? colors.accent : colors.secondary}
          />
          <AppText variant="footnote" numberOfLines={1} style={{ color: colors.text }}>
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
            <AppText variant="headline" style={[styles.tabularNumber, { color: colors.text }]}>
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

        <View style={[styles.fontControl, styles.fontPicker, { backgroundColor: colors.group }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`字体，${fontName}`}
            onPress={() => pushPage({ name: 'fonts' })}
            style={({ pressed }) => [
              styles.fontPickerButton,
              pressed && { backgroundColor: colors.control },
            ]}
          >
            <AppText variant="subheadline" numberOfLines={1} style={{ color: colors.text }}>
              字体
            </AppText>
            <AppText
              variant="footnote"
              numberOfLines={1}
              style={[styles.fontName, { color: colors.secondary }]}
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
      </View>

      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.themeScroller}
          contentContainerStyle={styles.themeList}
        >
          {READER_THEME_ORDER.map(renderThemeOption)}
        </ScrollView>

        {themeNote ? (
          <AppText variant="footnote" style={[styles.inlineNote, { color: colors.secondary }]}>
            {themeNote}
          </AppText>
        ) : null}
      </View>

      <View style={styles.controlRow}>
        <View style={styles.menuEntry}>
          <SettingsGroup colors={colors}>
            <SettingsRow
              colors={colors}
              label={autoReadActive ? '退出自动阅读' : '自动阅读'}
              tone={autoReadActive ? 'danger' : 'default'}
              onPress={onToggleAutoRead}
              onLongPress={onOpenAutoReadSettings}
              accessibilityHint="长按打开自动阅读设置"
            />
          </SettingsGroup>
        </View>
        {MAIN_MENU_ENTRIES.map(({ name, label }) => (
          <View key={name} style={styles.menuEntry}>
            <SettingsGroup colors={colors}>
              <SettingsRow
                colors={colors}
                label={label}
                chevron
                onPress={() => pushPage({ name })}
              />
            </SettingsGroup>
          </View>
        ))}
      </View>
    </>
  );

  /** 「更多设置」只做分类入口，行首用强调色图标，具体设置在各分类页 */
  const renderMorePage = () => (
    <SettingsGroup colors={colors} separatorInset={CATEGORY_SEPARATOR_INSET}>
      {MORE_SETTINGS_CATEGORIES.map((category) => (
        <SettingsRow
          key={category.page}
          colors={colors}
          label={category.label}
          leading={
            <SymbolView
              name={category.symbol}
              size={CATEGORY_ICON_SLOT}
              scale="large"
              resizeMode="center"
              tintColor={colors.accent}
            />
          }
          chevron
          onPress={() => pushPage({ name: category.page })}
        />
      ))}
    </SettingsGroup>
  );

  const renderTypographyPage = () => (
    <>
      <SettingsGroup colors={colors} header="正文" footer={CHINESE_TYPOGRAPHY_FOOTER}>
        <SettingsStepperRow
          colors={colors}
          label="行距"
          value={lineHeight.toFixed(1)}
          canDecrease={lineHeight > LINE_HEIGHT_RANGE.min + RANGE_EPSILON}
          canIncrease={lineHeight < LINE_HEIGHT_RANGE.max - RANGE_EPSILON}
          onDecrease={decreaseLineHeight}
          onIncrease={increaseLineHeight}
        />
        <SettingsStepperRow
          colors={colors}
          label="段落间距"
          value={paragraphSpacing.toFixed(1)}
          canDecrease={paragraphSpacing > PARAGRAPH_SPACING_RANGE.min + RANGE_EPSILON}
          canIncrease={paragraphSpacing < PARAGRAPH_SPACING_RANGE.max - RANGE_EPSILON}
          onDecrease={decreaseParagraphSpacing}
          onIncrease={increaseParagraphSpacing}
        />
        <SettingsStepperRow
          colors={colors}
          label="页边距"
          value={String(paddingHorizontal)}
          canDecrease={paddingHorizontal > PADDING_HORIZONTAL_RANGE.min}
          canIncrease={paddingHorizontal < PADDING_HORIZONTAL_RANGE.max}
          onDecrease={decreasePaddingHorizontal}
          onIncrease={increasePaddingHorizontal}
        />
        <SettingsSegmentedRow
          colors={colors}
          label="首行缩进"
          options={FIRST_LINE_INDENT_SEGMENTS}
          value={firstLineIndent}
          onChange={setFirstLineIndent}
        />
        <SettingsSegmentedRow
          colors={colors}
          label="对齐"
          options={TEXT_ALIGN_SEGMENTS}
          value={fullJustify ? 'justify' : 'start'}
          onChange={(value) => setFullJustify(value === 'justify')}
        />
        <SettingsSliderRow
          colors={colors}
          label="字距"
          valueText={`${displayLetterSpacing > 0 ? '+' : ''}${displayLetterSpacing.toFixed(2)}em`}
          value={displayLetterSpacing}
          min={LETTER_SPACING_RANGE.min}
          max={LETTER_SPACING_RANGE.max}
          step={LETTER_SPACING_RANGE.step}
          onPreview={setLetterSpacingDraft}
          onCommit={commitLetterSpacing}
        />
        <SettingsSwitchRow
          colors={colors}
          label="中文排版优化"
          value={chineseTypography}
          onValueChange={setChineseTypography}
        />
      </SettingsGroup>

      <SettingsGroup colors={colors} header="图片" footer={IMAGE_STYLE_FOOTER}>
        <SettingsSegmentedRow
          colors={colors}
          label="图片样式"
          stacked
          options={IMAGE_STYLE_SEGMENTS}
          value={imageStyle}
          onChange={setImageStyle}
        />
      </SettingsGroup>

      <SettingsGroup colors={colors} header="标题">
        <SettingsSliderRow
          colors={colors}
          label="字号"
          valueText={`${displayTitleScale.toFixed(2)}×`}
          value={displayTitleScale}
          min={TITLE_SCALE_RANGE.min}
          max={TITLE_SCALE_RANGE.max}
          step={TITLE_SCALE_RANGE.step}
          onPreview={setTitleScaleDraft}
          onCommit={commitTitleScale}
        />
        <SettingsSegmentedRow
          colors={colors}
          label="字重"
          stacked
          options={TITLE_WEIGHT_SEGMENTS}
          value={titleWeight}
          onChange={setTitleWeight}
        />
      </SettingsGroup>
    </>
  );

  const renderAppearancePage = () => (
    <>
      <SettingsGroup colors={colors} header="主题" footer={followSystemFooter}>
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

      <SettingsGroup colors={colors} header="页眉与页脚">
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
      </SettingsGroup>

      <SettingsGroup colors={colors} header="显示" footer={DISPLAY_FOOTER}>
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
    </>
  );

  const renderPageTurnPage = () => (
    <>
      <SettingsGroup colors={colors} header="翻页" footer={VOLUME_KEY_FOOTER}>
        <SettingsRow
          colors={colors}
          label="自动阅读设置"
          chevron
          onPress={onOpenAutoReadSettings}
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

      <SettingsGroup colors={colors} header="手势">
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
    </>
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

  const renderFontsPage = () => (
    <>
      <SettingsGroup colors={colors}>
        <SettingsRow
          colors={colors}
          label="系统字体"
          checked={!activeFont}
          onPress={() => setFontFamily(READER_SYSTEM_FONT_ID)}
        />
      </SettingsGroup>

      <ReaderFontDownloads colors={colors} />

      <SettingsGroup
        colors={colors}
        header="本地导入"
        footer={`已导入 ${customFonts.length}/${READER_FONT_LIMIT} 个字体`}
      >
        {customFonts.map((font) => (
          <SettingsRow
            key={font.id}
            colors={colors}
            label={font.name}
            checked={activeFont?.id === font.id}
            onPress={() => setFontFamily(font.id)}
            accessory={
              <PanelIconButton
                symbol="trash"
                color={colors.secondary}
                label={`删除字体 ${font.name}`}
                onPress={() => handleRemoveFont(font)}
              />
            }
          />
        ))}
        <SettingsRow
          colors={colors}
          label={fontBusy ? '正在导入' : '导入字体'}
          tone="accent"
          disabled={fontBusy || fontLimitReached}
          accessory={fontBusy ? <ActivityIndicator size="small" color={colors.secondary} /> : null}
          onPress={() => {
            void handlePickFont();
          }}
        />
      </SettingsGroup>

      <SettingsGroup colors={colors}>
        <SettingsRow
          colors={colors}
          label="字体许可"
          value="SIL OFL 1.1"
          chevron
          onPress={() => pushPage({ name: 'fontLicense' })}
        />
      </SettingsGroup>
    </>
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
      group === 'top' ? toolbarTopActions : toolbarBottomActions;
    const pool: readonly ReaderToolbarAction[] =
      group === 'top' ? READER_TOP_TOOLBAR_ACTIONS : READER_BOTTOM_TOOLBAR_ACTIONS;
    const hiddenActions = pool.filter((action) => !actions.includes(action));
    const groupLabel = group === 'top' ? '顶栏' : '底栏';

    return (
      <>
        <SettingsGroup
          colors={colors}
          header={groupLabel}
          footer={group === 'top' ? TOP_TOOLBAR_FOOTER : BOTTOM_TOOLBAR_FOOTER}
        >
          {actions.map((action, index) => {
            const label = READER_TOOLBAR_ACTION_LABELS[action];
            const locked =
              group === 'bottom' && (FIXED_BOTTOM_ACTIONS.includes(action) || actions.length <= 1);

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

        {hiddenActions.length > 0 ? (
          <SettingsGroup colors={colors} header={`${groupLabel}未显示`}>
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
      {renderToolbarGroup('top')}
      {renderToolbarGroup('bottom')}

      <SettingsGroup colors={colors}>
        <SettingsRow
          colors={colors}
          label="恢复默认工具栏"
          tone="accent"
          onPress={resetToolbarLayout}
        />
      </SettingsGroup>
    </>
  );

  const renderPage = () => {
    switch (page.name) {
      case 'main':
        return renderMainPage();
      case 'pageMode':
        return (
          <ReaderSegmentedControl
            colors={colors}
            options={PAGE_MODE_SEGMENTS}
            value={mode}
            onChange={setMode}
            accessibilityLabel="翻页方式"
          />
        );
      case 'more':
        return renderMorePage();
      case 'typography':
        return renderTypographyPage();
      case 'appearance':
        return renderAppearancePage();
      case 'pageTurn':
        return renderPageTurnPage();
      case 'toolbar':
        return renderToolbarPage();
      case 'fonts':
        return renderFontsPage();
      case 'fontLicense':
        return (
          <AppText selectable variant="footnote" style={{ color: colors.text }}>
            {READER_FONT_LICENSE}
          </AppText>
        );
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
      visible
      colors={colors}
      presentation="embedded"
      title={getPageTitle(page)}
      pageKey={getPageKey(page)}
      layout={getPageLayout(page)}
      navigation={navigation}
    >
      {renderPage()}
    </ReaderSettingsSheet>
  );
}

const styles = StyleSheet.create({
  controlRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  menuEntry: {
    flexGrow: 1,
    flexBasis: 130,
  },
  fontControl: {
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: 14,
    overflow: 'hidden',
  },
  fontSizeBar: {
    flex: 3,
    flexDirection: 'row',
    alignItems: 'center',
  },
  fontPicker: {
    flex: 2,
  },
  fontPickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: 10,
    gap: 4,
  },
  fontName: {
    flex: 1,
    textAlign: 'right',
  },
  fontSizeButton: {
    flex: 1,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fontSizeDivider: {
    width: StyleSheet.hairlineWidth,
    height: 22,
  },
  fontSizeValue: {
    width: 44,
    alignItems: 'center',
  },
  tabularNumber: {
    fontVariant: ['tabular-nums'],
  },
  brightnessBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  followBrightness: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: 4,
  },
  themeScroller: {
    marginHorizontal: -16,
  },
  themeList: {
    gap: 6,
    paddingHorizontal: 16,
  },
  themeOption: {
    width: 58,
    alignItems: 'center',
    gap: 4,
  },
  themeRing: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeSwatch: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeSample: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
  },
  inlineNote: {
    marginTop: 4,
    paddingHorizontal: 4,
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
