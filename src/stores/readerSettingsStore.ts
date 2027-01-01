import { create } from 'zustand';
import { shallow } from 'zustand/shallow';

import {
  deleteDownloadedReaderFont,
  downloadReaderFont,
  getDownloadedReaderFonts,
  type CatalogFont,
} from '@/services/readerFontDownloads';
import {
  DEFAULT_AUTO_READ_MODE,
  DEFAULT_HTTP_TTS_BODY,
  DEFAULT_READER_FONT_SIZE,
  DEFAULT_READER_MODE,
  DEFAULT_READER_THEME,
  DEFAULT_SPEECH_PRELOAD,
  HTTP_TTS_ENGINE_LIMIT,
  READER_AUTO_READ_MODES,
  normalizeReaderImageStyle,
  normalizeSpeechPreload,
  queueReaderSettingsSave,
  type HttpTtsEngineDraft,
  type PersistedAutoReadMode,
  type PersistedHttpTtsEngine,
  type PersistedHttpTtsMethod,
  type PersistedReaderImageStyle,
  type PersistedSpeechEngine,
  type SpeechPreload,
} from '@/services/preferences';
import { createId } from '@/utils/id';
import { DEFAULT_EDGE_VOICE_ID } from '@/features/reader/tts/edgeVoices';
import { DEFAULT_MIMO_VOICE_ID, normalizeMimoVoiceId } from '@/features/reader/tts/mimoVoices';
import {
  READER_BGM_DEFAULT_VOLUME,
  READER_BGM_TRACK_LIMIT,
  READER_BGM_VOLUME_RANGE,
  type ReaderBgmTrack,
} from '@/theme/readerBgm';
import {
  READER_FONT_LIMIT,
  READER_SYSTEM_FONT_ID,
  type ReaderFontRecord,
} from '@/theme/readerFonts';
import {
  READER_CUSTOM_COLORS_DEFAULT,
  READER_CUSTOM_THEMES_DEFAULT,
  READER_CUSTOM_THEME_LIMIT,
  type ReaderCustomColors,
  type ReaderCustomThemeRecord,
  type ReaderThemeKey,
} from '@/theme/readerTheme';
import {
  READER_CLICK_ACTION_DEFAULT,
  READER_CLICK_ACTION_IDS,
  READER_CLICK_ZONE_COUNT,
  type ReaderClickAction,
} from '@/theme/readerClickActions';
import {
  READER_DOUBLE_TAP_ACTION_DEFAULT,
  READER_LONG_PRESS_ACTION_DEFAULT,
  normalizeReaderDoubleTapAction,
  normalizeReaderLongPressAction,
  type ReaderLongPressAction,
} from '@/theme/readerGestureActions';
import {
  PAGE_ANIMATION_DURATION_DEFAULT,
  normalizePageAnimationDuration,
} from '@/theme/readerPageAnimation';
import {
  SWIPE_DISTANCE_RATIO_DEFAULT,
  SWIPE_VELOCITY_DEFAULT,
  normalizeSwipeDistanceRatio,
  normalizeSwipeVelocityThreshold,
} from '@/theme/readerGestureThresholds';
import {
  READER_SCREEN_ORIENTATION_DEFAULT,
  normalizeReaderScreenOrientation,
  type ReaderScreenOrientation,
} from '@/theme/readerScreenOrientation';
import {
  READER_BOTTOM_TOOLBAR_DEFAULT,
  READER_FIXED_BOTTOM_TOOLBAR_ACTIONS,
  READER_TOP_TOOLBAR_DEFAULT,
  isReaderBottomToolbarAction,
  isReaderTopToolbarAction,
  normalizeReaderBottomToolbarActions,
  type ReaderBottomToolbarAction,
  type ReaderToolbarAction,
  type ReaderToolbarGroup,
  type ReaderTopToolbarAction,
} from '@/theme/readerToolbar';

/**
 * 阅读器设置。字段与架构文档中的 ReaderConfig 保持一致，
 * Phase 2 起接入阅读器渲染层，Phase 6 增加字体、行距与朗读语速。
 */

export type ReaderMode = 'scroll' | 'slide' | 'simulation' | 'cover';

export type { ReaderFontRecord } from '@/theme/readerFonts';
export type { ReaderThemeKey } from '@/theme/readerTheme';
export { READER_THEME_LABELS, READER_THEME_ORDER } from '@/theme/readerTheme';

export const READER_MODE_LABELS: Record<ReaderMode, string> = {
  scroll: '上下滚动',
  slide: '普通翻页',
  simulation: '仿真翻页',
  cover: '覆盖翻页',
};

export const READER_MODE_ORDER: readonly ReaderMode[] = ['simulation', 'cover', 'slide', 'scroll'];

export const FONT_SIZE_RANGE = { min: 12, max: 32 } as const;
export const LINE_HEIGHT_RANGE = { min: 1.2, max: 2.4, step: 0.1 } as const;
/** 段落间距倍率范围（相对字号） */
export const PARAGRAPH_SPACING_RANGE = { min: 0, max: 2, step: 0.1 } as const;
/** 左右页边距范围（像素） */
export const PADDING_HORIZONTAL_RANGE = { min: 0, max: 60, step: 2 } as const;
/** 首行缩进可选字符数 */
export const FIRST_LINE_INDENT_OPTIONS = [0, 2, 4] as const;
export type FirstLineIndent = (typeof FIRST_LINE_INDENT_OPTIONS)[number];
/** 字距范围（em） */
export const LETTER_SPACING_RANGE = { min: -0.2, max: 0.4, step: 0.05 } as const;
/** 标题字号相对正文字号的倍率范围 */
export const TITLE_SCALE_RANGE = { min: 1, max: 1.6, step: 0.04 } as const;
/** 标题字重可选档位 */
export const TITLE_WEIGHT_OPTIONS = [400, 500, 600, 700] as const;
export type TitleWeight = (typeof TITLE_WEIGHT_OPTIONS)[number];
export const TITLE_WEIGHT_LABELS: Record<TitleWeight, string> = {
  400: '常规',
  500: '中等',
  600: '半粗',
  700: '粗体',
};
/** 朗读语速滑块范围 */
export const SPEECH_RATE_RANGE = { min: 0.5, max: 2, step: 0.05 } as const;

export type SpeechEngine = PersistedSpeechEngine;
export type HttpTtsMethod = PersistedHttpTtsMethod;
export type HttpTtsEngineRecord = PersistedHttpTtsEngine;
export type HttpTtsEngineInput = HttpTtsEngineDraft;

/** 阅读菜单的图片样式：跟随书源 / 铺满 / 单图 */
export type ReaderImageStyle = PersistedReaderImageStyle;

export const READER_IMAGE_STYLE_ORDER: readonly ReaderImageStyle[] = ['source', 'FULL', 'SINGLE'];

export const READER_IMAGE_STYLE_LABELS: Record<ReaderImageStyle, string> = {
  source: '跟随书源',
  FULL: '铺满',
  SINGLE: '单图',
};

export const SPEECH_ENGINE_ORDER: readonly SpeechEngine[] = ['system', 'edge', 'mimo', 'http'];

export const SPEECH_ENGINE_LABELS: Record<SpeechEngine, string> = {
  system: '系统语音',
  edge: 'Edge 在线',
  mimo: '小米 MiMo',
  http: 'HTTP 接口',
};

export const HTTP_TTS_METHOD_ORDER: readonly HttpTtsMethod[] = ['GET', 'POST'];
/** 后续与前向预读章数可选数量：0 表示不预读该方向 */
export const AUTO_CACHE_COUNT_OPTIONS = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
] as const;

export type AutoReadMode = PersistedAutoReadMode;
export type ResolvedAutoReadMode = ReaderMode | 'direct';

export const AUTO_READ_MODE_ORDER = READER_AUTO_READ_MODES;

export const AUTO_READ_MODE_LABELS: Record<AutoReadMode, string> = {
  follow: '跟随',
  scroll: '滚动',
  cover: '覆盖',
  direct: '直接翻页',
};

/** 自动翻页间隔（秒），也是滚动方式下滚完一屏所需的秒数 */
export const AUTO_READ_SECONDS_RANGE = { min: 1, max: 60, step: 1 } as const;

export const AUTO_READ_DEFAULT_SECONDS = 10;

/** 默认跟随系统，和手动滑杆的最低亮度区分开。 */
export const SYSTEM_BRIGHTNESS = 0;
export const BRIGHTNESS_RANGE = { min: 0.2, max: 1, step: 0.05 } as const;

/** 护眼遮罩强度上限，0 表示关闭 */
export const EYE_CARE_RANGE = { min: 0, max: 0.6, step: 0.05 } as const;

/** 睡眠定时可选分钟数 */
export const SLEEP_TIMER_OPTIONS = [15, 30, 60] as const;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function roundTwoDecimals(value: number): number {
  return Math.round(value * 100) / 100;
}

export interface ReaderSettingsState {
  mode: ReaderMode;
  fontSize: number;
  lineHeight: number;
  paragraphSpacing: number;
  paddingHorizontal: number;
  /** 首行缩进字符数 */
  firstLineIndent: FirstLineIndent;
  /** 正文是否两端对齐，关闭则左对齐 */
  fullJustify: boolean;
  /** 字距（em） */
  letterSpacing: number;
  /** 中文排版优化：标点规范化、分页与内嵌 HTML 特殊样式 */
  chineseTypography: boolean;
  /** 标题字号相对正文字号的倍率 */
  titleScale: number;
  /** 标题字重 */
  titleWeight: TitleWeight;
  /** 当前字体：'system' 或下载、导入字体的 id */
  fontFamily: string;
  /** 用户导入的字体列表 */
  customFonts: ReaderFontRecord[];
  /** 下载文件和任务状态仅在本机使用，均不写入偏好或备份。 */
  downloadedFonts: ReaderFontRecord[];
  fontDownload: { id: string; percent: number; cancel: () => void } | null;
  failedFontId: string | null;
  theme: ReaderThemeKey;
  /** 工具栏临时切换的阅读主题，供正文和书源共同读取，不写入偏好。 */
  themeOverride: ReaderThemeKey | null;
  /** 用户保存的自定义主题列表 */
  customThemes: ReaderCustomThemeRecord[];
  /** 当前选中的自定义主题 id */
  activeCustomThemeId: string;
  /** 阅读配色是否跟随系统深浅色自动切换 */
  followSystemAppearance: boolean;
  /** 阅读背景图本地地址，空串表示未设置 */
  backgroundImageUri: string;
  /**
   * 阅读菜单的图片样式：source 跟随书源（按 ruleContent.imageStyle 与图片参数渲染）、
   * FULL 铺满、SINGLE 单图；只作用于在线书源正文的图片块，本地书籍不受影响
   */
  imageStyle: ReaderImageStyle;
  speechRate: number;
  /** 各在线引擎提前合成的段数，0 表示按需合成。 */
  speechPreload: SpeechPreload;
  /** 分页模式下按页切分朗读，读完当前页自动翻页并停顿一下 */
  readAloudByPage: boolean;
  /** 朗读时循环播放背景音乐 */
  bgmEnabled: boolean;
  /** 背景音乐音量 0~1 */
  bgmVolume: number;
  /** 用户导入的背景音乐列表 */
  bgmTracks: ReaderBgmTrack[];
  /** 当前选中的背景音乐 id，空串表示未选择 */
  bgmTrackId: string;
  /** 朗读引擎：系统语音、Edge、小米 MiMo 或自定义 HTTP 接口 */
  speechEngine: SpeechEngine;
  /** 选中的系统音色标识，空串表示自动选择中文音色 */
  speechVoiceId: string;
  /** Edge 在线语音音色标识 */
  edgeVoiceId: string;
  mimoVoiceId: string;
  /** 自定义 HTTP TTS 引擎列表 */
  httpTtsEngines: HttpTtsEngineRecord[];
  /** 当前选中的 HTTP TTS 引擎 id，空串表示未选择 */
  httpTtsEngineId: string;
  /** 阅读时自动预读后续与前向章节 */
  autoCacheEnabled: boolean;
  /** 自动预读的后续章节数，0 表示不预读 */
  autoCacheCount: number;
  /** 自动预读的前向（上一章方向）章节数，0 表示不预读 */
  autoCachePreviousCount: number;
  autoReadMode: AutoReadMode;
  autoReadSeconds: number;
  /** 0 表示跟随系统亮度 */
  brightness: number;
  /** 护眼遮罩强度，0 表示关闭 */
  eyeCareStrength: number;
  /** 点击区域 3×3 九宫格动作，按 左上→右下 顺序 */
  clickActions: ReaderClickAction[];
  /** 双击动作，-1 表示无动作（不启用双击判定） */
  doubleTapAction: ReaderClickAction;
  /** 长按动作：'selection' 表示选词，其余复用点击动作编号 */
  longPressAction: ReaderLongPressAction;
  /** 翻页动画时长（毫秒），0 表示无动画 */
  animationDuration: number;
  /** 横向滑动翻页的位移阈值（屏宽比例） */
  swipeDistanceRatio: number;
  /** 横向滑动翻页的速度阈值（屏宽/秒） */
  swipeVelocityThreshold: number;
  /** 音量键翻页：iOS 原生监听，音量减下一页、音量加上一页 */
  volumeKeyPage: boolean;
  /** 阅读页屏幕方向：跟随系统 / 竖屏 / 横屏 / 反向竖屏 / 反向横屏 */
  screenOrientation: ReaderScreenOrientation;
  showPageHeader: boolean;
  showPageFooter: boolean;
  /** 沉浸阅读（工具栏隐藏）时隐藏状态栏 */
  hideStatusBar: boolean;
  /** 沉浸阅读时隐藏底部横条（iOS Home Indicator） */
  hideNavigationBar: boolean;
  /** 顶栏按钮显示与顺序 */
  toolbarTopActions: ReaderTopToolbarAction[];
  /** 底栏按钮显示与顺序（外观固定保留，且至少保留一个） */
  toolbarBottomActions: ReaderBottomToolbarAction[];
  /** 用户主动翻页成功时触发轻触震动反馈 */
  pageTurnVibration: boolean;
  /** 用户主动翻页成功时播放内置翻页音效 */
  pageTurnSound: boolean;
  setMode: (mode: ReaderMode) => void;
  setFontSize: (size: number) => void;
  increaseFontSize: () => void;
  decreaseFontSize: () => void;
  setLineHeight: (value: number) => void;
  increaseLineHeight: () => void;
  decreaseLineHeight: () => void;
  setParagraphSpacing: (value: number) => void;
  increaseParagraphSpacing: () => void;
  decreaseParagraphSpacing: () => void;
  setPaddingHorizontal: (value: number) => void;
  increasePaddingHorizontal: () => void;
  decreasePaddingHorizontal: () => void;
  setFirstLineIndent: (indent: FirstLineIndent) => void;
  setFullJustify: (enabled: boolean) => void;
  setLetterSpacing: (value: number) => void;
  setChineseTypography: (enabled: boolean) => void;
  setTitleScale: (value: number) => void;
  setTitleWeight: (weight: TitleWeight) => void;
  setFontFamily: (fontFamily: string) => void;
  startFontDownload: (font: CatalogFont) => Promise<void>;
  removeDownloadedFont: (font: CatalogFont) => void;
  /** 追加导入字体并立即选中 */
  addCustomFont: (font: ReaderFontRecord) => void;
  /** 移除导入字体；若正在使用则回到系统字体 */
  removeCustomFont: (id: string) => void;
  setTheme: (theme: ReaderThemeKey) => void;
  setThemeOverride: (theme: ReaderThemeKey | null) => void;
  /** 只更新当前自定义主题的背景色，正文颜色由配色派生 */
  setCustomColors: (colors: Partial<ReaderCustomColors>) => void;
  /** 切换自定义主题并切换到 custom 主题 */
  setActiveCustomTheme: (id: string) => void;
  addCustomTheme: () => void;
  removeCustomTheme: (id: string) => void;
  renameCustomTheme: (id: string, name: string) => void;
  setFollowSystemAppearance: (enabled: boolean) => void;
  setBackgroundImageUri: (uri: string) => void;
  /** 设置阅读菜单的图片样式（跟随书源 / 铺满 / 单图） */
  setImageStyle: (style: ReaderImageStyle) => void;
  setSpeechRate: (rate: number) => void;
  setSpeechPreload: (count: number) => void;
  setReadAloudByPage: (enabled: boolean) => void;
  setBgmEnabled: (enabled: boolean) => void;
  setBgmVolume: (volume: number) => void;
  setBgmTrackId: (trackId: string) => void;
  /** 追加导入的背景音乐并立即选中，同时开启背景音乐 */
  addBgmTrack: (track: ReaderBgmTrack) => void;
  /** 移除导入的背景音乐；删掉当前选中曲目时回退到剩余第一首 */
  removeBgmTrack: (id: string) => void;
  setSpeechEngine: (engine: SpeechEngine) => void;
  setSpeechVoiceId: (voiceId: string) => void;
  setEdgeVoiceId: (voiceId: string) => void;
  setMimoVoiceId: (voiceId: string) => void;
  setHttpTtsEngineId: (engineId: string) => void;
  /** 新增一条 HTTP TTS 引擎；达到上限时不生效 */
  addHttpTtsEngine: (draft: HttpTtsEngineInput) => void;
  updateHttpTtsEngine: (id: string, draft: HttpTtsEngineInput) => void;
  /** 删除 HTTP TTS 引擎；删掉当前选中的引擎时回退到剩余第一条 */
  removeHttpTtsEngine: (id: string) => void;
  setAutoCacheEnabled: (enabled: boolean) => void;
  setAutoCacheCount: (count: number) => void;
  setAutoCachePreviousCount: (count: number) => void;
  setAutoReadMode: (mode: AutoReadMode) => void;
  setAutoReadSeconds: (seconds: number) => void;
  setBrightness: (value: number) => void;
  setEyeCareStrength: (value: number) => void;
  setClickAction: (index: number, action: ReaderClickAction) => void;
  resetClickActions: () => void;
  setDoubleTapAction: (action: ReaderClickAction) => void;
  setLongPressAction: (action: ReaderLongPressAction) => void;
  setAnimationDuration: (value: number) => void;
  setSwipeDistanceRatio: (value: number) => void;
  setSwipeVelocityThreshold: (value: number) => void;
  setVolumeKeyPage: (enabled: boolean) => void;
  setScreenOrientation: (orientation: ReaderScreenOrientation) => void;
  setShowPageHeader: (enabled: boolean) => void;
  setShowPageFooter: (enabled: boolean) => void;
  setHideStatusBar: (enabled: boolean) => void;
  setHideNavigationBar: (enabled: boolean) => void;
  /** 切换顶栏/底栏按钮显示；底栏外观按钮固定保留，且移除最后一个按钮时不生效 */
  toggleToolbarAction: (group: ReaderToolbarGroup, action: ReaderToolbarAction) => void;
  /** 上移（-1）或下移（1）当前显示按钮 */
  moveToolbarAction: (
    group: ReaderToolbarGroup,
    action: ReaderToolbarAction,
    direction: -1 | 1,
  ) => void;
  resetToolbarLayout: () => void;
  setPageTurnVibration: (enabled: boolean) => void;
  setPageTurnSound: (enabled: boolean) => void;
  resetSection: (section: ReaderSettingsSection) => void;
  reset: () => void;
}

const defaultSettings = {
  mode: DEFAULT_READER_MODE,
  fontSize: DEFAULT_READER_FONT_SIZE,
  lineHeight: 1.6,
  paragraphSpacing: 0.6,
  paddingHorizontal: 20,
  firstLineIndent: 2 as FirstLineIndent,
  fullJustify: true,
  letterSpacing: 0,
  chineseTypography: false,
  titleScale: 1.22,
  titleWeight: 600 as TitleWeight,
  fontFamily: READER_SYSTEM_FONT_ID,
  customFonts: [] as ReaderFontRecord[],
  theme: DEFAULT_READER_THEME,
  themeOverride: null,
  customThemes: [...READER_CUSTOM_THEMES_DEFAULT],
  activeCustomThemeId: READER_CUSTOM_THEMES_DEFAULT[0].id,
  followSystemAppearance: false,
  backgroundImageUri: '',
  imageStyle: 'source' as ReaderImageStyle,
  speechRate: 1,
  speechPreload: DEFAULT_SPEECH_PRELOAD,
  readAloudByPage: false,
  bgmEnabled: false,
  bgmVolume: READER_BGM_DEFAULT_VOLUME,
  bgmTracks: [] as ReaderBgmTrack[],
  bgmTrackId: '',
  speechEngine: 'system' as SpeechEngine,
  speechVoiceId: '',
  edgeVoiceId: DEFAULT_EDGE_VOICE_ID,
  mimoVoiceId: DEFAULT_MIMO_VOICE_ID,
  httpTtsEngines: [] as HttpTtsEngineRecord[],
  httpTtsEngineId: '',
  autoCacheEnabled: true,
  autoCacheCount: 5,
  autoCachePreviousCount: 0,
  autoReadMode: DEFAULT_AUTO_READ_MODE,
  autoReadSeconds: AUTO_READ_DEFAULT_SECONDS,
  brightness: SYSTEM_BRIGHTNESS,
  eyeCareStrength: 0,
  clickActions: [...READER_CLICK_ACTION_DEFAULT] as ReaderClickAction[],
  doubleTapAction: READER_DOUBLE_TAP_ACTION_DEFAULT,
  longPressAction: READER_LONG_PRESS_ACTION_DEFAULT,
  animationDuration: PAGE_ANIMATION_DURATION_DEFAULT,
  swipeDistanceRatio: SWIPE_DISTANCE_RATIO_DEFAULT,
  swipeVelocityThreshold: SWIPE_VELOCITY_DEFAULT,
  volumeKeyPage: false,
  screenOrientation: READER_SCREEN_ORIENTATION_DEFAULT,
  showPageHeader: true,
  showPageFooter: true,
  hideStatusBar: true,
  hideNavigationBar: false,
  toolbarTopActions: [...READER_TOP_TOOLBAR_DEFAULT] as ReaderTopToolbarAction[],
  toolbarBottomActions: [...READER_BOTTOM_TOOLBAR_DEFAULT] as ReaderBottomToolbarAction[],
  pageTurnVibration: false,
  pageTurnSound: false,
} satisfies Partial<ReaderSettingsState>;

const SWIPE_FIELDS = ['swipeDistanceRatio', 'swipeVelocityThreshold'] as const;

/** 按当前分区恢复。保留自定义主题、背景图和独立的自动阅读设置。 */
const SECTION_FIELDS = {
  spacing: ['lineHeight', 'paragraphSpacing', 'letterSpacing', 'paddingHorizontal'],
  paragraph: ['firstLineIndent', 'fullJustify', 'chineseTypography'],
  title: ['titleScale', 'titleWeight'],
  image: ['imageStyle'],
  theme: ['theme', 'themeOverride', 'followSystemAppearance'],
  page: ['showPageHeader', 'showPageFooter', 'hideStatusBar', 'hideNavigationBar'],
  screen: ['eyeCareStrength', 'screenOrientation'],
  turn: ['animationDuration', 'pageTurnVibration', 'pageTurnSound', 'volumeKeyPage'],
  gesture: ['clickActions', 'doubleTapAction', 'longPressAction', ...SWIPE_FIELDS],
  swipe: SWIPE_FIELDS,
  top: ['toolbarTopActions'],
  bottom: ['toolbarBottomActions'],
} as const satisfies Record<string, readonly (keyof typeof defaultSettings)[]>;

export type ReaderSettingsSection = keyof typeof SECTION_FIELDS;

export function isReaderSectionDefault(state: ReaderSettingsState, section: ReaderSettingsSection) {
  return SECTION_FIELDS[section].every((key) => shallow(state[key], defaultSettings[key]));
}

export function getActiveReaderFont(state: ReaderSettingsState): ReaderFontRecord | null {
  return (
    state.downloadedFonts.find((font) => font.id === state.fontFamily) ??
    state.customFonts.find((font) => font.id === state.fontFamily) ??
    null
  );
}

export const useReaderSettingsStore = create<ReaderSettingsState>((set, get) => ({
  ...defaultSettings,
  downloadedFonts: getDownloadedReaderFonts(),
  fontDownload: null,
  failedFontId: null,

  setMode: (mode) => set({ mode }),

  setFontSize: (fontSize) =>
    set({ fontSize: clamp(Math.round(fontSize), FONT_SIZE_RANGE.min, FONT_SIZE_RANGE.max) }),

  increaseFontSize: () =>
    set((state) => ({
      fontSize: clamp(state.fontSize + 1, FONT_SIZE_RANGE.min, FONT_SIZE_RANGE.max),
    })),

  decreaseFontSize: () =>
    set((state) => ({
      fontSize: clamp(state.fontSize - 1, FONT_SIZE_RANGE.min, FONT_SIZE_RANGE.max),
    })),

  setLineHeight: (lineHeight) =>
    set({
      lineHeight: clamp(roundOneDecimal(lineHeight), LINE_HEIGHT_RANGE.min, LINE_HEIGHT_RANGE.max),
    }),

  increaseLineHeight: () =>
    set((state) => ({
      lineHeight: clamp(
        roundOneDecimal(state.lineHeight + LINE_HEIGHT_RANGE.step),
        LINE_HEIGHT_RANGE.min,
        LINE_HEIGHT_RANGE.max,
      ),
    })),

  decreaseLineHeight: () =>
    set((state) => ({
      lineHeight: clamp(
        roundOneDecimal(state.lineHeight - LINE_HEIGHT_RANGE.step),
        LINE_HEIGHT_RANGE.min,
        LINE_HEIGHT_RANGE.max,
      ),
    })),

  setParagraphSpacing: (paragraphSpacing) =>
    set({
      paragraphSpacing: clamp(
        roundOneDecimal(paragraphSpacing),
        PARAGRAPH_SPACING_RANGE.min,
        PARAGRAPH_SPACING_RANGE.max,
      ),
    }),

  increaseParagraphSpacing: () =>
    set((state) => ({
      paragraphSpacing: clamp(
        roundOneDecimal(state.paragraphSpacing + PARAGRAPH_SPACING_RANGE.step),
        PARAGRAPH_SPACING_RANGE.min,
        PARAGRAPH_SPACING_RANGE.max,
      ),
    })),

  decreaseParagraphSpacing: () =>
    set((state) => ({
      paragraphSpacing: clamp(
        roundOneDecimal(state.paragraphSpacing - PARAGRAPH_SPACING_RANGE.step),
        PARAGRAPH_SPACING_RANGE.min,
        PARAGRAPH_SPACING_RANGE.max,
      ),
    })),

  setPaddingHorizontal: (paddingHorizontal) =>
    set({
      paddingHorizontal: clamp(
        Math.round(paddingHorizontal),
        PADDING_HORIZONTAL_RANGE.min,
        PADDING_HORIZONTAL_RANGE.max,
      ),
    }),

  increasePaddingHorizontal: () =>
    set((state) => ({
      paddingHorizontal: clamp(
        state.paddingHorizontal + PADDING_HORIZONTAL_RANGE.step,
        PADDING_HORIZONTAL_RANGE.min,
        PADDING_HORIZONTAL_RANGE.max,
      ),
    })),

  decreasePaddingHorizontal: () =>
    set((state) => ({
      paddingHorizontal: clamp(
        state.paddingHorizontal - PADDING_HORIZONTAL_RANGE.step,
        PADDING_HORIZONTAL_RANGE.min,
        PADDING_HORIZONTAL_RANGE.max,
      ),
    })),

  setFirstLineIndent: (firstLineIndent) => set({ firstLineIndent }),

  setFullJustify: (fullJustify) => set({ fullJustify }),

  setLetterSpacing: (letterSpacing) =>
    set({
      letterSpacing: clamp(
        roundTwoDecimals(letterSpacing),
        LETTER_SPACING_RANGE.min,
        LETTER_SPACING_RANGE.max,
      ),
    }),

  setChineseTypography: (chineseTypography) => set({ chineseTypography }),

  setTitleScale: (titleScale) =>
    set({
      titleScale: clamp(roundTwoDecimals(titleScale), TITLE_SCALE_RANGE.min, TITLE_SCALE_RANGE.max),
    }),

  setTitleWeight: (titleWeight) => set({ titleWeight }),

  setFontFamily: (fontFamily) => set({ fontFamily }),

  startFontDownload: async (font) => {
    if (get().fontDownload || get().downloadedFonts.some((item) => item.id === font.id)) return;
    const controller = new AbortController();
    const task = { id: font.id, cancel: () => controller.abort() };
    set({ fontDownload: { ...task, percent: 0 }, failedFontId: null });

    try {
      const installed = await downloadReaderFont(font, controller.signal, (percent) => {
        set({ fontDownload: { ...task, percent } });
      });
      if (installed) {
        // 下载可能在离开面板后完成，保留用户正在阅读的字体。
        set({ downloadedFonts: getDownloadedReaderFonts() });
      } else if (!controller.signal.aborted) {
        set({ failedFontId: font.id });
      }
    } catch {
      if (!controller.signal.aborted) set({ failedFontId: font.id });
    } finally {
      set({ fontDownload: null });
    }
  },

  removeDownloadedFont: (font) => {
    deleteDownloadedReaderFont(font);
    set((state) => ({
      downloadedFonts: state.downloadedFonts.filter((item) => item.id !== font.id),
      fontFamily: state.fontFamily === font.id ? READER_SYSTEM_FONT_ID : state.fontFamily,
    }));
  },

  addCustomFont: (font) =>
    set((state) => ({
      customFonts: [...state.customFonts.filter((item) => item.id !== font.id), font].slice(
        -READER_FONT_LIMIT,
      ),
      fontFamily: font.id,
    })),

  removeCustomFont: (id) =>
    set((state) => ({
      customFonts: state.customFonts.filter((item) => item.id !== id),
      fontFamily: state.fontFamily === id ? READER_SYSTEM_FONT_ID : state.fontFamily,
    })),

  setTheme: (theme) => set({ theme, themeOverride: null }),
  setThemeOverride: (themeOverride) => set({ themeOverride }),

  setCustomColors: (colors) =>
    set((state) => {
      if (!colors.background) {
        return {};
      }

      return {
        themeOverride: null,
        customThemes: state.customThemes.map((item) =>
          item.id === state.activeCustomThemeId
            ? { ...item, background: colors.background ?? item.background }
            : item,
        ),
      };
    }),

  setActiveCustomTheme: (activeCustomThemeId) =>
    set({ activeCustomThemeId, theme: 'custom', themeOverride: null }),

  addCustomTheme: () =>
    set((state) => {
      if (state.customThemes.length >= READER_CUSTOM_THEME_LIMIT) {
        return {};
      }

      const active = state.customThemes.find((item) => item.id === state.activeCustomThemeId);
      const id = `custom-${Date.now()}`;
      let index = state.customThemes.length + 1;
      let name = `自定义 ${index}`;

      while (state.customThemes.some((item) => item.name === name)) {
        index += 1;
        name = `自定义 ${index}`;
      }

      return {
        customThemes: [
          ...state.customThemes,
          {
            id,
            name,
            background: active?.background ?? READER_CUSTOM_COLORS_DEFAULT.background,
          },
        ],
        activeCustomThemeId: id,
        theme: 'custom' as ReaderThemeKey,
        themeOverride: null,
      };
    }),

  removeCustomTheme: (id) =>
    set((state) => {
      if (state.customThemes.length <= 1) {
        return {};
      }

      const customThemes = state.customThemes.filter((item) => item.id !== id);

      if (customThemes.length === state.customThemes.length) {
        return {};
      }

      return {
        customThemes,
        themeOverride: state.activeCustomThemeId === id ? null : state.themeOverride,
        activeCustomThemeId:
          state.activeCustomThemeId === id
            ? (customThemes[0]?.id ?? state.activeCustomThemeId)
            : state.activeCustomThemeId,
      };
    }),

  renameCustomTheme: (id, name) =>
    set((state) => {
      const trimmed = name.trim().slice(0, 20);

      if (!trimmed) {
        return {};
      }

      return {
        customThemes: state.customThemes.map((item) =>
          item.id === id ? { ...item, name: trimmed } : item,
        ),
      };
    }),

  setFollowSystemAppearance: (followSystemAppearance) =>
    set({ followSystemAppearance, themeOverride: null }),

  setBackgroundImageUri: (backgroundImageUri) => set({ backgroundImageUri }),

  setImageStyle: (imageStyle) => {
    const normalized = normalizeReaderImageStyle(imageStyle);

    // 与 Legado 对齐：图片样式切换为「单图」时自动切到覆盖翻页（ReadBookActivity 选 SINGLE 后切覆盖动画）
    set(
      normalized === 'SINGLE'
        ? { imageStyle: normalized, mode: 'cover' }
        : { imageStyle: normalized },
    );
  },

  setSpeechRate: (speechRate) =>
    set({
      speechRate: clamp(roundTwoDecimals(speechRate), SPEECH_RATE_RANGE.min, SPEECH_RATE_RANGE.max),
    }),

  setSpeechPreload: (count) =>
    set((state) => {
      const engine = state.speechEngine;
      if (engine === 'system') return state;
      const next = normalizeSpeechPreload(engine, count);
      if (next === state.speechPreload[engine]) return state;
      return { speechPreload: { ...state.speechPreload, [engine]: next } };
    }),

  setReadAloudByPage: (readAloudByPage) => set({ readAloudByPage }),

  setBgmEnabled: (bgmEnabled) => set({ bgmEnabled }),

  setBgmVolume: (bgmVolume) =>
    set({
      bgmVolume: clamp(
        roundTwoDecimals(bgmVolume),
        READER_BGM_VOLUME_RANGE.min,
        READER_BGM_VOLUME_RANGE.max,
      ),
    }),

  setBgmTrackId: (bgmTrackId) => set({ bgmTrackId }),

  addBgmTrack: (track) =>
    set((state) => ({
      bgmTracks: [...state.bgmTracks.filter((item) => item.id !== track.id), track].slice(
        -READER_BGM_TRACK_LIMIT,
      ),
      bgmTrackId: track.id,
      bgmEnabled: true,
    })),

  removeBgmTrack: (id) =>
    set((state) => {
      const bgmTracks = state.bgmTracks.filter((item) => item.id !== id);

      if (bgmTracks.length === state.bgmTracks.length) {
        return {};
      }

      return {
        bgmTracks,
        bgmTrackId: state.bgmTrackId === id ? (bgmTracks[0]?.id ?? '') : state.bgmTrackId,
        bgmEnabled: bgmTracks.length === 0 ? false : state.bgmEnabled,
      };
    }),

  setSpeechEngine: (speechEngine) => set({ speechEngine }),

  setSpeechVoiceId: (speechVoiceId) => set({ speechVoiceId }),

  setEdgeVoiceId: (edgeVoiceId) => set({ edgeVoiceId }),

  setMimoVoiceId: (voiceId) => set({ mimoVoiceId: normalizeMimoVoiceId(voiceId) }),

  setHttpTtsEngineId: (httpTtsEngineId) => set({ httpTtsEngineId }),

  addHttpTtsEngine: (draft) =>
    set((state) => {
      if (state.httpTtsEngines.length >= HTTP_TTS_ENGINE_LIMIT) {
        return {};
      }

      const engine: HttpTtsEngineRecord = {
        id: createId('tts'),
        name: draft.name.trim().slice(0, 40) || '未命名接口',
        url: draft.url.trim().slice(0, 2000),
        method: draft.method === 'POST' ? 'POST' : 'GET',
        headers: draft.headers.slice(0, 4000),
        body: draft.body.slice(0, 4000) || DEFAULT_HTTP_TTS_BODY,
      };

      return {
        httpTtsEngines: [...state.httpTtsEngines, engine],
        httpTtsEngineId: state.httpTtsEngineId || engine.id,
      };
    }),

  updateHttpTtsEngine: (id, draft) =>
    set((state) => {
      if (!state.httpTtsEngines.some((engine) => engine.id === id)) {
        return {};
      }

      return {
        httpTtsEngines: state.httpTtsEngines.map((engine) =>
          engine.id === id
            ? {
                ...engine,
                name: draft.name.trim().slice(0, 40) || '未命名接口',
                url: draft.url.trim().slice(0, 2000),
                method: draft.method === 'POST' ? 'POST' : 'GET',
                headers: draft.headers.slice(0, 4000),
                body: draft.body.slice(0, 4000) || DEFAULT_HTTP_TTS_BODY,
              }
            : engine,
        ),
      };
    }),

  removeHttpTtsEngine: (id) =>
    set((state) => {
      const httpTtsEngines = state.httpTtsEngines.filter((engine) => engine.id !== id);

      if (httpTtsEngines.length === state.httpTtsEngines.length) {
        return {};
      }

      return {
        httpTtsEngines,
        httpTtsEngineId:
          state.httpTtsEngineId === id ? (httpTtsEngines[0]?.id ?? '') : state.httpTtsEngineId,
      };
    }),

  setAutoCacheEnabled: (autoCacheEnabled) => set({ autoCacheEnabled }),

  setAutoCacheCount: (autoCacheCount) =>
    set({
      autoCacheCount: clamp(
        Math.round(autoCacheCount),
        AUTO_CACHE_COUNT_OPTIONS[0],
        AUTO_CACHE_COUNT_OPTIONS[AUTO_CACHE_COUNT_OPTIONS.length - 1],
      ),
    }),

  setAutoCachePreviousCount: (autoCachePreviousCount) =>
    set({
      autoCachePreviousCount: clamp(
        Math.round(autoCachePreviousCount),
        AUTO_CACHE_COUNT_OPTIONS[0],
        AUTO_CACHE_COUNT_OPTIONS[AUTO_CACHE_COUNT_OPTIONS.length - 1],
      ),
    }),

  setAutoReadMode: (autoReadMode) => set({ autoReadMode }),

  setAutoReadSeconds: (autoReadSeconds) =>
    set({
      autoReadSeconds: clamp(
        Math.round(autoReadSeconds),
        AUTO_READ_SECONDS_RANGE.min,
        AUTO_READ_SECONDS_RANGE.max,
      ),
    }),

  /** 0 表示恢复跟随系统，其余值限制在可调范围内 */
  setBrightness: (brightness) =>
    set({
      brightness:
        brightness <= SYSTEM_BRIGHTNESS
          ? SYSTEM_BRIGHTNESS
          : clamp(roundTwoDecimals(brightness), BRIGHTNESS_RANGE.min, BRIGHTNESS_RANGE.max),
    }),

  setEyeCareStrength: (eyeCareStrength) =>
    set({
      eyeCareStrength: clamp(
        roundTwoDecimals(eyeCareStrength),
        EYE_CARE_RANGE.min,
        EYE_CARE_RANGE.max,
      ),
    }),

  setClickAction: (index, action) =>
    set((state) => {
      if (index < 0 || index >= READER_CLICK_ZONE_COUNT) {
        return {};
      }

      if (!(READER_CLICK_ACTION_IDS as readonly number[]).includes(action)) {
        return {};
      }

      if (state.clickActions[index] === action) {
        return {};
      }

      const clickActions = [...state.clickActions];
      clickActions[index] = action;
      return { clickActions };
    }),

  resetClickActions: () => set({ clickActions: [...READER_CLICK_ACTION_DEFAULT] }),

  setDoubleTapAction: (doubleTapAction) =>
    set({ doubleTapAction: normalizeReaderDoubleTapAction(doubleTapAction) }),

  setLongPressAction: (longPressAction) =>
    set({ longPressAction: normalizeReaderLongPressAction(longPressAction) }),

  setAnimationDuration: (animationDuration) =>
    set({ animationDuration: normalizePageAnimationDuration(animationDuration) }),

  setSwipeDistanceRatio: (swipeDistanceRatio) =>
    set({ swipeDistanceRatio: normalizeSwipeDistanceRatio(swipeDistanceRatio) }),

  setSwipeVelocityThreshold: (swipeVelocityThreshold) =>
    set({ swipeVelocityThreshold: normalizeSwipeVelocityThreshold(swipeVelocityThreshold) }),

  setVolumeKeyPage: (volumeKeyPage) => set({ volumeKeyPage }),

  setScreenOrientation: (screenOrientation) =>
    set({ screenOrientation: normalizeReaderScreenOrientation(screenOrientation) }),

  setShowPageHeader: (showPageHeader) => set({ showPageHeader }),

  setShowPageFooter: (showPageFooter) => set({ showPageFooter }),

  setHideStatusBar: (hideStatusBar) => set({ hideStatusBar }),

  setHideNavigationBar: (hideNavigationBar) => set({ hideNavigationBar }),

  toggleToolbarAction: (group, action) =>
    set((state) => {
      if (group === 'top') {
        if (!isReaderTopToolbarAction(action)) {
          return {};
        }

        const current = state.toolbarTopActions;
        const next = current.includes(action)
          ? current.filter((item) => item !== action)
          : [...current, action];
        return { toolbarTopActions: next };
      }

      if (
        !isReaderBottomToolbarAction(action) ||
        READER_FIXED_BOTTOM_TOOLBAR_ACTIONS.includes(action)
      ) {
        return {};
      }

      const current = state.toolbarBottomActions;
      const next = current.includes(action)
        ? current.filter((item) => item !== action)
        : [...current, action];
      return { toolbarBottomActions: normalizeReaderBottomToolbarActions(next) };
    }),

  moveToolbarAction: (group, action, direction) =>
    set((state) => {
      if (group === 'top') {
        if (!isReaderTopToolbarAction(action) || action === 'switchSource') {
          return {};
        }

        const current = state.toolbarTopActions;
        const index = current.indexOf(action);
        // 旧配置中换源可以位于任意位置，排序只交换相邻的菜单项。
        let target = index + direction;
        if (current[target] === 'switchSource') target += direction;

        if (index < 0 || target < 0 || target >= current.length) {
          return {};
        }

        const next = [...current];
        [next[index], next[target]] = [next[target], next[index]];
        return { toolbarTopActions: next };
      }

      if (!isReaderBottomToolbarAction(action)) {
        return {};
      }

      const current = state.toolbarBottomActions;
      const index = current.indexOf(action);
      const target = index + direction;

      if (
        index < 0 ||
        target < 0 ||
        target >= current.length ||
        READER_FIXED_BOTTOM_TOOLBAR_ACTIONS.includes(action) ||
        READER_FIXED_BOTTOM_TOOLBAR_ACTIONS.includes(current[target])
      ) {
        return {};
      }

      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return { toolbarBottomActions: next };
    }),

  resetToolbarLayout: () =>
    set({
      toolbarTopActions: [...READER_TOP_TOOLBAR_DEFAULT],
      toolbarBottomActions: [...READER_BOTTOM_TOOLBAR_DEFAULT],
    }),

  setPageTurnVibration: (pageTurnVibration) => set({ pageTurnVibration }),

  setPageTurnSound: (pageTurnSound) => set({ pageTurnSound }),

  resetSection: (section) => {
    const entries = SECTION_FIELDS[section].map((key) => {
      const value = defaultSettings[key];
      return [key, Array.isArray(value) ? [...value] : value] as const;
    });
    set(Object.fromEntries(entries));
  },

  reset: () =>
    set({
      ...defaultSettings,
      clickActions: [...READER_CLICK_ACTION_DEFAULT],
      toolbarTopActions: [...READER_TOP_TOOLBAR_DEFAULT],
      toolbarBottomActions: [...READER_BOTTOM_TOOLBAR_DEFAULT],
    }),
}));

/**
 * 任一可持久化字段变化后合并写入数据库。
 * 只比较设置字段，避免 actions 引用变化触发无意义写入。
 */
useReaderSettingsStore.subscribe((state, previous) => {
  if (
    state.mode === previous.mode &&
    state.fontSize === previous.fontSize &&
    state.lineHeight === previous.lineHeight &&
    state.paragraphSpacing === previous.paragraphSpacing &&
    state.paddingHorizontal === previous.paddingHorizontal &&
    state.firstLineIndent === previous.firstLineIndent &&
    state.fullJustify === previous.fullJustify &&
    state.letterSpacing === previous.letterSpacing &&
    state.chineseTypography === previous.chineseTypography &&
    state.titleScale === previous.titleScale &&
    state.titleWeight === previous.titleWeight &&
    state.fontFamily === previous.fontFamily &&
    state.theme === previous.theme &&
    state.customThemes === previous.customThemes &&
    state.activeCustomThemeId === previous.activeCustomThemeId &&
    state.followSystemAppearance === previous.followSystemAppearance &&
    state.backgroundImageUri === previous.backgroundImageUri &&
    state.imageStyle === previous.imageStyle &&
    state.customFonts === previous.customFonts &&
    state.speechRate === previous.speechRate &&
    state.speechPreload === previous.speechPreload &&
    state.readAloudByPage === previous.readAloudByPage &&
    state.bgmEnabled === previous.bgmEnabled &&
    state.bgmVolume === previous.bgmVolume &&
    state.bgmTracks === previous.bgmTracks &&
    state.bgmTrackId === previous.bgmTrackId &&
    state.speechEngine === previous.speechEngine &&
    state.speechVoiceId === previous.speechVoiceId &&
    state.edgeVoiceId === previous.edgeVoiceId &&
    state.mimoVoiceId === previous.mimoVoiceId &&
    state.httpTtsEngines === previous.httpTtsEngines &&
    state.httpTtsEngineId === previous.httpTtsEngineId &&
    state.autoCacheEnabled === previous.autoCacheEnabled &&
    state.autoCacheCount === previous.autoCacheCount &&
    state.autoCachePreviousCount === previous.autoCachePreviousCount &&
    state.autoReadMode === previous.autoReadMode &&
    state.autoReadSeconds === previous.autoReadSeconds &&
    state.brightness === previous.brightness &&
    state.eyeCareStrength === previous.eyeCareStrength &&
    state.clickActions === previous.clickActions &&
    state.doubleTapAction === previous.doubleTapAction &&
    state.longPressAction === previous.longPressAction &&
    state.animationDuration === previous.animationDuration &&
    state.swipeDistanceRatio === previous.swipeDistanceRatio &&
    state.swipeVelocityThreshold === previous.swipeVelocityThreshold &&
    state.volumeKeyPage === previous.volumeKeyPage &&
    state.screenOrientation === previous.screenOrientation &&
    state.showPageHeader === previous.showPageHeader &&
    state.showPageFooter === previous.showPageFooter &&
    state.hideStatusBar === previous.hideStatusBar &&
    state.hideNavigationBar === previous.hideNavigationBar &&
    state.toolbarTopActions === previous.toolbarTopActions &&
    state.toolbarBottomActions === previous.toolbarBottomActions &&
    state.pageTurnVibration === previous.pageTurnVibration &&
    state.pageTurnSound === previous.pageTurnSound
  ) {
    return;
  }

  queueReaderSettingsSave({
    mode: state.mode,
    fontSize: state.fontSize,
    lineHeight: state.lineHeight,
    paragraphSpacing: state.paragraphSpacing,
    paddingHorizontal: state.paddingHorizontal,
    firstLineIndent: state.firstLineIndent,
    fullJustify: state.fullJustify,
    letterSpacing: state.letterSpacing,
    chineseTypography: state.chineseTypography,
    titleScale: state.titleScale,
    titleWeight: state.titleWeight,
    fontFamily: state.fontFamily,
    theme: state.theme,
    customThemes: state.customThemes,
    activeCustomThemeId: state.activeCustomThemeId,
    followSystemAppearance: state.followSystemAppearance,
    backgroundImageUri: state.backgroundImageUri,
    imageStyle: state.imageStyle,
    customFonts: state.customFonts,
    speechRate: state.speechRate,
    speechPreload: state.speechPreload,
    readAloudByPage: state.readAloudByPage,
    bgmEnabled: state.bgmEnabled,
    bgmVolume: state.bgmVolume,
    bgmTracks: state.bgmTracks,
    bgmTrackId: state.bgmTrackId,
    speechEngine: state.speechEngine,
    speechVoiceId: state.speechVoiceId,
    edgeVoiceId: state.edgeVoiceId,
    mimoVoiceId: state.mimoVoiceId,
    httpTtsEngines: state.httpTtsEngines,
    httpTtsEngineId: state.httpTtsEngineId,
    autoCacheEnabled: state.autoCacheEnabled,
    autoCacheCount: state.autoCacheCount,
    autoCachePreviousCount: state.autoCachePreviousCount,
    autoReadMode: state.autoReadMode,
    autoReadSeconds: state.autoReadSeconds,
    brightness: state.brightness,
    eyeCareStrength: state.eyeCareStrength,
    clickActions: state.clickActions,
    doubleTapAction: state.doubleTapAction,
    longPressAction: state.longPressAction,
    animationDuration: state.animationDuration,
    swipeDistanceRatio: state.swipeDistanceRatio,
    swipeVelocityThreshold: state.swipeVelocityThreshold,
    volumeKeyPage: state.volumeKeyPage,
    screenOrientation: state.screenOrientation,
    showPageHeader: state.showPageHeader,
    showPageFooter: state.showPageFooter,
    hideStatusBar: state.hideStatusBar,
    hideNavigationBar: state.hideNavigationBar,
    toolbarTopActions: state.toolbarTopActions,
    toolbarBottomActions: state.toolbarBottomActions,
    pageTurnVibration: state.pageTurnVibration,
    pageTurnSound: state.pageTurnSound,
  });
});
