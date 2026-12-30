import { isRunningInExpoGo } from 'expo';
import * as Clipboard from 'expo-clipboard';
import { useKeepAwake } from 'expo-keep-awake';
import {
  Stack,
  useFocusEffect,
  useIsFocused,
  useLocalSearchParams,
  usePreventRemove,
  usePreventZoomTransitionDismissal,
  useRouter,
} from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import {
  Copy,
  Download,
  FilePenLine,
  BookOpen,
  Bookmark as BookmarkIcon,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Highlighter,
  MousePointerClick,
  Pencil,
  RefreshCw,
  RotateCcw,
  Trash,
  Trash2,
  UnlockKeyhole,
  X,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  TextInput,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionSheet } from '@/components/ui/ActionSheet';
import { AppText } from '@/components/ui/AppText';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import type { ChapterContentPatch } from '@/database';
import type { Bookmark, Chapter, ChapterHighlight } from '@/domain';
import type { LegadoChapterUpdate, LegadoJsAction } from '@/engine/legado-js/types';
import { parseLegadoImageParams } from '@/engine/source/legadoImageParams';
import { chapterThemeFingerprint, isCurrentChapterTheme } from '@/engine/legado-js/readBookConfig';
import { isMediaManifestText } from '@/engine/source/legadoMediaSource';
import { BookmarkEditPanel } from '@/features/bookmarks/BookmarkEditPanel';
import { getBookmarkStyleColor } from '@/features/bookmarks/bookmarkStyles';
import { BookOpening } from '@/features/bookshelf/components/BookOpening';
import {
  HighlightEditPanel,
  type HighlightEditInput,
} from '@/features/highlights/HighlightEditPanel';
import {
  getHighlightColorValue,
  getHighlightStyleLabel,
} from '@/features/highlights/highlightStyles';
import { AutoReadBar } from '@/features/reader/components/AutoReadBar';
import { AutoReadProgressBar } from '@/features/reader/components/AutoReadProgressBar';
import {
  ReaderCatalogHeader,
  type CatalogTab,
} from '@/features/reader/components/ReaderCatalogHeader';
import { ReaderCatalogList } from '@/features/reader/components/ReaderCatalogList';
import { useReaderPanelColors } from '@/features/reader/components/ReaderSettingsControls';
import { ChapterAudioBar, useChapterAudio } from '@/features/reader/components/ChapterAudioBar';
import {
  ChapterVideoPlayer,
  VideoPlayerOverlay,
  type ChapterVideoPlayerHandle,
} from '@/features/reader/components/ChapterVideoPlayer';
import { ChapterCommentsPanel } from '@/features/reader/components/ChapterCommentsPanel';
import { ChapterContentEditor } from '@/features/reader/components/ChapterContentEditor';
import {
  ChapterExtrasSheet,
  hasChapterExtras,
} from '@/features/reader/components/ChapterExtrasSheet';
import { ChapterProgressBar } from '@/features/reader/components/ChapterProgressBar';
import { useDanmakuSettings } from '@/features/reader/useDanmakuSettings';
import { useReaderBrightness } from '@/features/reader/useReaderBrightness';
import {
  READER_GLASS_CONTROL_SIZE,
  ReaderEdgeFade,
  ReaderGlass,
  ReaderGlassButton,
  ReaderToolbarButton,
} from '@/features/reader/components/ReaderGlass';
import { PAGE_HEADER_GAP, PAGE_STATUS_HEIGHT } from '@/features/reader/components/ReaderPageStatus';
import { ReaderImageViewer } from '@/features/reader/components/ReaderImageViewer';
import {
  AutoReadSettingsBar,
  ReaderToolbars,
  useReaderToolbarMotion,
  type ReaderBottomBarMode,
} from '@/features/reader/components/ReaderBottomBar';
import { ReplaceHitsPanel } from '@/features/reader/components/ReplaceHitsPanel';
import { TtsBar } from '@/features/reader/components/TtsBar';
import { TtsFullscreen } from '@/features/reader/components/TtsFullscreen';
import { voiceInfo } from '@/features/reader/components/TtsVoice';
import { EDGE_VOICES } from '@/features/reader/tts/edgeVoices';
import { useMimoKeyStatus } from '@/features/reader/tts/mimoKey';
import { MIMO_VOICES } from '@/features/reader/tts/mimoVoices';
import type { SpeechPosition } from '@/features/reader/tts/speechTimeline';
import { TtsPanel, type TtsPage } from '@/features/reader/components/TtsPanel';
import {
  WebReaderView,
  type ReaderLayoutInfo,
  type ReaderReviewContext,
  type ReaderReviewKind,
  type ReaderSearchInfo,
  type ReaderSelectionInfo,
  type ReaderTagMark,
  type WebReaderHandle,
  type WebScrollInfo,
  type WebUserTurnInfo,
} from '@/features/reader/components/WebReaderView';
import { useReaderBgm } from '@/features/reader/tts/useReaderBgm';
import { useReaderTts, type ReaderTtsParagraph } from '@/features/reader/tts/useReaderTts';
import { useSpeechMedia } from '@/features/reader/tts/useSpeechMedia';
import {
  buildSpeechPageQueue,
  buildSpeechPageQueueFromPosition,
  type ReaderPageStart,
} from '@/features/reader/tts/pageSpeech';
import {
  formatChapterContent,
  type FormattedChapterText,
} from '@/features/reader/utils/formatChapter';
import {
  createHighlightResolver,
  getReaderParagraphText,
  resolveHighlightAnchor,
} from '@/features/reader/utils/highlightAnchor';
import { matchTagRule, toMarkColor } from '@/features/reader/utils/tagMarks';
import {
  chapterPlaybackFallback,
  isHttpVideoUrl,
  parsePlayUrlSource,
  playbackUrlLine,
  PLAYBACK_HEADER_ERROR,
} from '@/features/reader/utils/videoSource';
import { addChapterBookmark, loadBookmarks, removeBookmark } from '@/services/bookmarks';
import { discardTemporaryBooks, promoteTemporaryBook, setBookFavorite } from '@/services/bookshelf';
import {
  canEditChapterContent,
  isChapterContentEdited,
  restoreChapterContent,
  saveChapterEdit,
} from '@/services/chapterEdit';
import { loadChapterCommentSummary, type ChapterCommentSummary } from '@/services/chapterComments';
import { buildDictQueryUrl, type DictRule } from '@/services/dictRules';
import {
  clearOnlineBookContent,
  cacheOnlineBookContent,
  formatRelocationNotice,
  refreshOnlineBook,
  refreshOnlineCatalog,
} from '@/services/onlineBook';
import {
  dispatchSourceCallback,
  hasSourceCustomButton,
  hasSourcePayAction,
  runSourcePayAction,
  SOURCE_CALLBACK_EVENTS,
} from '@/services/sourceCallback';
import { consumeBookSourceSwitch } from '@/services/sourceSwitch';
import { openSourceBrowserPage } from '@/services/sourceBrowser';
import { runSourceImageAction } from '@/services/sourceImageAction';
import { appendSourceDebugLog } from '@/services/sourceDebugLogs';
import {
  applyCatalogChapterUpdates,
  applySourceChapterUpdate,
  loadChapterContent,
  loadReaderSession,
  loadVideoPlaybackHeaders,
  saveReadingProgress,
  type ReaderSession,
} from '@/services/reader';
import { matchReaderChapter } from '@/services/readerCatalog';
import {
  searchCachedChapterContents,
  type BookSearchResult,
  type ChapterSearchHit,
} from '@/services/readerSearch';
import {
  addHighlight,
  loadBookHighlights,
  loadChapterHighlights,
  removeHighlight,
  updateHighlight,
} from '@/services/readerHighlights';
import { readReaderBackgroundDataUrl } from '@/services/readerBackgroundImage';
import { playPageTurnFeedback } from '@/services/readerPageFeedback';
import { applyReplaceRulesToFormatted } from '@/services/replaceRules';
import {
  applyReaderScreenOrientation,
  lockPortraitOrientation,
} from '@/services/screenOrientation';
import {
  isVolumeKeyPagingSupported,
  startVolumeKeyPaging,
  stopVolumeKeyPaging,
  subscribeVolumeKeyPaging,
} from '@/services/volumeKeyPaging';
import {
  getActiveReaderFont,
  useReaderSettingsStore,
  type ReaderMode,
  type ResolvedAutoReadMode,
  type SpeechEngine,
} from '@/stores/readerSettingsStore';
import { useShelfBookId } from '@/stores/bookshelfUpdateStore';
import { useDictRulesStore } from '@/stores/dictRulesStore';
import { useHighlightTagRulesStore } from '@/stores/highlightTagRulesStore';
import { useReplaceRulesStore } from '@/stores/replaceRulesStore';
import {
  READER_CUSTOM_COLORS_DEFAULT,
  buildReaderToolbarVeil,
  getReaderFontStack,
  isDarkReaderBackground,
  resolveReadingHighlightColor,
  resolveEffectiveReaderTheme,
  resolveReaderPalette,
  resolveTtsPalette,
  useAppTheme,
  withReaderColorAlpha,
} from '@/theme';
import { READER_CLICK_ZONE_COUNT, type ReaderClickAction } from '@/theme/readerClickActions';
import { READER_BACK_GESTURE_WIDTH } from '@/theme/readerGestureThresholds';
import type { AsyncStatus } from '@/types';
import { getErrorMessage, InvalidRequestHeaderError } from '@/utils/errors';
import { formatPercent, formatRelativeTime } from '@/utils/format';
import { logger } from '@/utils/logger';

const isExpoGo = isRunningInExpoGo();

/** 参考预下载批量避开当前章前后两章，邻近章节仍由阅读触发的单章链路处理 */
const AUTO_CACHE_NEIGHBOR_GUARD = 2;

/** 正文与安全区的固定间距；工具栏是浮层，不参与布局 */
const PAGE_EDGE_GAP = 4;
/** 页脚允许贴近屏幕底部，按这个值收缩底部安全区 */
const PAGE_FOOTER_INSET = 12;
/** 按页朗读自动翻页时的停顿时间，让视觉与听觉都能感知到换页 */
const PAGE_SPEECH_TURN_PAUSE_MS = 320;
/** 顶栏按钮下方的渐隐过渡高度，标题与正文之间靠它自然衔接 */
const TOP_BAR_FADE_HEIGHT = 20;
/** 自动阅读期间每个正文单击区都只切换工具栏，不改写用户的九宫格配置。 */
const AUTO_READ_CLICK_ACTIONS = Array<ReaderClickAction>(READER_CLICK_ZONE_COUNT).fill(0);
/** 视频播放请求头的空表常量：不随渲染新建对象，避免播放器重复解析请求头 */
const EMPTY_VIDEO_HEADERS: Record<string, string> = {};

/** 音频、视频和小窗共用。只接受当前书源和纯地址的结果，切章时丢弃旧回调。 */
function usePlaybackHeaders(sourceId: string | null, rawUrl: string | null, chapterId?: string) {
  const parsed = useMemo(() => parsePlayUrlSource(rawUrl), [rawUrl]);
  const url = parsed?.uri ?? null;
  const parseError = parsed?.uri === null ? parsed.error : null;
  const [state, setState] = useState<{
    sourceId: string;
    chapterId?: string;
    url: string | null;
    headers: Record<string, string>;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!sourceId || parseError) {
      return;
    }

    let active = true;
    loadVideoPlaybackHeaders(sourceId, url)
      .then((headers) => {
        if (active) {
          setState({ sourceId, chapterId, url, headers, error: null });
        }
      })
      .catch((error) => {
        if (active) {
          setState({
            sourceId,
            chapterId,
            url,
            headers: EMPTY_VIDEO_HEADERS,
            error: error instanceof InvalidRequestHeaderError ? PLAYBACK_HEADER_ERROR : null,
          });
        }
      });

    return () => {
      active = false;
    };
  }, [chapterId, parseError, sourceId, url]);

  const matched =
    state && state.sourceId === sourceId && state.chapterId === chapterId && state.url === url
      ? state
      : null;
  return {
    url,
    headers: matched?.headers ?? EMPTY_VIDEO_HEADERS,
    pending: Boolean(sourceId) && !parseError && !matched,
    error: parseError ?? matched?.error ?? null,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 按文档顺序比较两个位置：负数表示前者在前 */
function comparePosition(aBlock: number, aOffset: number, bBlock: number, bOffset: number): number {
  if (aBlock !== bBlock) {
    return aBlock < bBlock ? -1 : 1;
  }

  if (aOffset !== bOffset) {
    return aOffset < bOffset ? -1 : 1;
  }

  return 0;
}

/** 单段划线是否与跨段选区有交集 */
function highlightOverlapsSelection(
  highlight: ChapterHighlight,
  selection: ReaderSelectionInfo,
): boolean {
  return (
    comparePosition(
      highlight.blockIndex,
      highlight.startOffset,
      selection.endBlock,
      selection.endOffset,
    ) < 0 &&
    comparePosition(
      highlight.blockIndex,
      highlight.endOffset,
      selection.startBlock,
      selection.startOffset,
    ) > 0
  );
}

/** 划线在当前排版或正文中无法定位时的统一提示 */
function showHighlightMissingAlert(): void {
  Alert.alert('无法定位划线', '该划线在当前排版或正文中已不存在，可删除后重新划线。');
}

/** 正在编辑的划线：新建来自当前选区，编辑可来自选区或目录列表 */
type HighlightEditorState =
  | {
      mode: 'create';
      surface: 'reader';
      selection: ReaderSelectionInfo;
      chapterId: string;
      chapterIndex: number;
      chapterTitle: string;
    }
  | { mode: 'edit'; surface: 'reader' | 'catalog'; highlight: ChapterHighlight };

/** 比较两次排版的页首位置是否一致，避免未改变分页的重排打断朗读 */
function samePageStarts(
  left: readonly ReaderPageStart[],
  right: readonly ReaderPageStart[],
): boolean {
  if (left.length !== right.length) {
    return false;
  }

  return left.every((item, index) => {
    const other = right[index];

    return other !== undefined && item.block === other.block && item.offset === other.offset;
  });
}

/** 从格式化后的章节生成朗读队列：只读正文，段首缩进不参与 */
function buildTtsParagraphs(formatted: FormattedChapterText): ReaderTtsParagraph[] {
  let cursor = 0;
  const paragraphs: ReaderTtsParagraph[] = [];

  formatted.blocks.forEach((block, blockIndex) => {
    const startChar = cursor;
    cursor += block.text.length;
    const text = block.text.trim();

    if (text.length > 0) {
      paragraphs.push({ text, startChar, blockIndex });
    }
  });

  return paragraphs;
}

/** 只在滚动与分页不兼容时临时切换布局。分页动画由自动翻页单独指定。 */
function resolveReaderMode(
  manualMode: ReaderMode,
  autoMode: ResolvedAutoReadMode | null,
): ReaderMode {
  if (!autoMode) return manualMode;
  if (autoMode === 'scroll') return 'scroll';
  if (manualMode !== 'scroll') return manualMode;
  return autoMode === 'cover' ? 'cover' : 'slide';
}

/** 临时序号可能在目录去重或反转后指向另一章，不能再用旧 ID 回填预读缓存。 */
function chapterStillMatches(
  original: ReaderSession,
  latest: ReaderSession | null,
  chapter: Chapter,
) {
  if (!original.pendingCatalog) return true;
  return (
    latest?.book.id === original.book.id &&
    latest.book.sourceId === original.book.sourceId &&
    matchReaderChapter(latest.chapters, chapter)?.id === chapter.id
  );
}

/** 翻章或朗读等待正文时，倒序目录可能在前面补章。按章节身份核对出发章和目标章。 */
function resolveChapterSwitch(
  original: ReaderSession,
  latest: ReaderSession | null,
  origin: number,
  activeIndex: number,
  next = origin,
) {
  if (
    !latest ||
    latest.book.id !== original.book.id ||
    latest.book.sourceId !== original.book.sourceId
  ) {
    return;
  }
  const chapter = original.chapters[next];
  if (original.pendingCatalog) {
    const from = matchReaderChapter(latest.chapters, original.chapters[origin]);
    if (from?.index !== activeIndex) return;
    return next === origin ? from : matchReaderChapter(latest.chapters, chapter);
  }
  if (activeIndex === origin && latest.chapters[next]?.id === chapter.id) {
    return latest.chapters[next];
  }
}

export default function ReaderScreen() {
  const params = useLocalSearchParams<{ id: string; chapter?: string; temporary?: string }>();
  const bookId = useShelfBookId(typeof params.id === 'string' ? params.id : '');
  const requestedChapter = Number.parseInt(
    typeof params.chapter === 'string' ? params.chapter : '',
    10,
  );

  return (
    <>
      <ReaderContent
        bookId={bookId}
        requestedChapter={requestedChapter}
        openingTemporary={params.temporary === '1' && bookId === params.id}
      />
      <BookOpening bookId={bookId} />
    </>
  );
}

function ReaderContent({
  bookId,
  requestedChapter,
  openingTemporary,
}: {
  bookId: string;
  requestedChapter: number;
  openingTemporary: boolean;
}) {
  const theme = useAppTheme();
  const router = useRouter();
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const systemScheme = useColorScheme();
  // 阅读期间保持屏幕常亮，离开页面自动释放
  useKeepAwake('reader');

  const manualMode = useReaderSettingsStore((state) => state.mode);
  const fontSize = useReaderSettingsStore((state) => state.fontSize);
  const lineHeight = useReaderSettingsStore((state) => state.lineHeight);
  const paddingHorizontal = useReaderSettingsStore((state) => state.paddingHorizontal);
  const paragraphSpacing = useReaderSettingsStore((state) => state.paragraphSpacing);
  const firstLineIndent = useReaderSettingsStore((state) => state.firstLineIndent);
  const fullJustify = useReaderSettingsStore((state) => state.fullJustify);
  const letterSpacing = useReaderSettingsStore((state) => state.letterSpacing);
  const chineseTypography = useReaderSettingsStore((state) => state.chineseTypography);
  const readerImageStyle = useReaderSettingsStore((state) => state.imageStyle);
  const titleScale = useReaderSettingsStore((state) => state.titleScale);
  const titleWeight = useReaderSettingsStore((state) => state.titleWeight);
  const readerTheme = useReaderSettingsStore((state) => state.theme);
  const themeOverride = useReaderSettingsStore((state) => state.themeOverride);
  const setThemeOverride = useReaderSettingsStore((state) => state.setThemeOverride);
  const followSystemAppearance = useReaderSettingsStore((state) => state.followSystemAppearance);
  const activeFont = useReaderSettingsStore(getActiveReaderFont);
  const customThemes = useReaderSettingsStore((state) => state.customThemes);
  const activeCustomThemeId = useReaderSettingsStore((state) => state.activeCustomThemeId);
  const backgroundImageUri = useReaderSettingsStore((state) => state.backgroundImageUri);
  const speechRate = useReaderSettingsStore((state) => state.speechRate);
  const setSpeechRate = useReaderSettingsStore((state) => state.setSpeechRate);
  const readAloudByPage = useReaderSettingsStore((state) => state.readAloudByPage);
  const setReadAloudByPage = useReaderSettingsStore((state) => state.setReadAloudByPage);
  const bgmEnabled = useReaderSettingsStore((state) => state.bgmEnabled);
  const bgmVolume = useReaderSettingsStore((state) => state.bgmVolume);
  const bgmTracks = useReaderSettingsStore((state) => state.bgmTracks);
  const bgmTrackId = useReaderSettingsStore((state) => state.bgmTrackId);
  const speechEngine = useReaderSettingsStore((state) => state.speechEngine);
  const preloadCount = useReaderSettingsStore((state) =>
    state.speechEngine === 'system' ? 0 : state.speechPreload[state.speechEngine],
  );
  const setSpeechPreload = useReaderSettingsStore((state) => state.setSpeechPreload);
  const speechVoiceId = useReaderSettingsStore((state) => state.speechVoiceId);
  const edgeVoiceId = useReaderSettingsStore((state) => state.edgeVoiceId);
  const mimoVoiceId = useReaderSettingsStore((state) => state.mimoVoiceId);
  const mimoKey = useMimoKeyStatus(speechEngine === 'mimo');
  const httpTtsEngines = useReaderSettingsStore((state) => state.httpTtsEngines);
  const httpTtsEngineId = useReaderSettingsStore((state) => state.httpTtsEngineId);
  const setSpeechEngine = useReaderSettingsStore((state) => state.setSpeechEngine);
  const setSpeechVoiceId = useReaderSettingsStore((state) => state.setSpeechVoiceId);
  const setEdgeVoiceId = useReaderSettingsStore((state) => state.setEdgeVoiceId);
  const setMimoVoiceId = useReaderSettingsStore((state) => state.setMimoVoiceId);
  const setHttpTtsEngineId = useReaderSettingsStore((state) => state.setHttpTtsEngineId);
  const autoCacheEnabled = useReaderSettingsStore((state) => state.autoCacheEnabled);
  const autoCacheCount = useReaderSettingsStore((state) => state.autoCacheCount);
  const autoCachePreviousCount = useReaderSettingsStore((state) => state.autoCachePreviousCount);
  const autoReadPreference = useReaderSettingsStore((state) => state.autoReadMode);
  const autoReadSeconds = useReaderSettingsStore((state) => state.autoReadSeconds);
  const setAutoReadMode = useReaderSettingsStore((state) => state.setAutoReadMode);
  const setAutoReadSeconds = useReaderSettingsStore((state) => state.setAutoReadSeconds);
  const eyeCareStrength = useReaderSettingsStore((state) => state.eyeCareStrength);
  const setEyeCareStrength = useReaderSettingsStore((state) => state.setEyeCareStrength);
  const clickActions = useReaderSettingsStore((state) => state.clickActions);
  const doubleTapAction = useReaderSettingsStore((state) => state.doubleTapAction);
  const longPressAction = useReaderSettingsStore((state) => state.longPressAction);
  const pageTurnVibration = useReaderSettingsStore((state) => state.pageTurnVibration);
  const pageTurnSound = useReaderSettingsStore((state) => state.pageTurnSound);
  const animationDuration = useReaderSettingsStore((state) => state.animationDuration);
  const swipeDistanceRatio = useReaderSettingsStore((state) => state.swipeDistanceRatio);
  const swipeVelocityThreshold = useReaderSettingsStore((state) => state.swipeVelocityThreshold);
  const volumeKeyPage = useReaderSettingsStore((state) => state.volumeKeyPage);
  const screenOrientation = useReaderSettingsStore((state) => state.screenOrientation);
  const showPageHeader = useReaderSettingsStore((state) => state.showPageHeader);
  const showPageFooter = useReaderSettingsStore((state) => state.showPageFooter);
  const hideStatusBar = useReaderSettingsStore((state) => state.hideStatusBar);
  const hideNavigationBar = useReaderSettingsStore((state) => state.hideNavigationBar);
  const toolbarTopActions = useReaderSettingsStore((state) => state.toolbarTopActions);
  const toolbarBottomActions = useReaderSettingsStore((state) => state.toolbarBottomActions);

  const replaceRules = useReplaceRulesStore((state) => state.rules);
  const replaceDisabledMap = useReplaceRulesStore((state) => state.disabledByBook);
  const loadReplaceRules = useReplaceRulesStore((state) => state.load);
  const setReplaceRuleDisabled = useReplaceRulesStore((state) => state.setRuleDisabledForBook);
  const highlightTagRules = useHighlightTagRulesStore((state) => state.rules);
  const loadHighlightTagRules = useHighlightTagRulesStore((state) => state.load);
  const dictRules = useDictRulesStore((state) => state.rules);
  const loadDictRules = useDictRulesStore((state) => state.load);

  const customFontUri = activeFont?.uri ?? '';

  const activeCustomTheme =
    customThemes.find((item) => item.id === activeCustomThemeId) ?? customThemes[0];
  const activeCustomBackground =
    activeCustomTheme?.background ?? READER_CUSTOM_COLORS_DEFAULT.background;
  // 离开本书或跟随的外观变化时，恢复原有阅读主题和跟随规则。
  const followedScheme = followSystemAppearance ? systemScheme : null;
  useEffect(
    () => () => setThemeOverride(null),
    [bookId, followedScheme, setThemeOverride, theme.scheme],
  );

  const effectiveReaderTheme = resolveEffectiveReaderTheme(
    readerTheme,
    theme.scheme,
    followSystemAppearance,
    systemScheme,
    themeOverride,
  );
  const palette = useMemo(
    () => resolveReaderPalette(effectiveReaderTheme, { background: activeCustomBackground }),
    [activeCustomBackground, effectiveReaderTheme],
  );
  const ttsPalette = useMemo(() => resolveTtsPalette(palette), [palette]);
  /** iOS 26 以下工具栏回退为毛玻璃，上面叠这层主题色遮罩 */
  const toolbarVeil = useMemo(
    () => buildReaderToolbarVeil(palette.background, 0.6),
    [palette.background],
  );
  /** 工具栏玻璃按阅读背景明暗取深浅，与正文配色一致 */
  const toolbarDark = isDarkReaderBackground(palette.background);
  const toggleReaderTheme = () => {
    if (themeOverride) {
      setThemeOverride(null);
    } else if (toolbarDark) {
      // 深色外观可能盖住了用户选的浅色主题，优先用回它。
      const preferred = resolveReaderPalette(readerTheme, { background: activeCustomBackground });
      setThemeOverride(isDarkReaderBackground(preferred.background) ? 'paper' : readerTheme);
    } else {
      setThemeOverride('night');
    }
  };
  const panelColors = useReaderPanelColors(palette);
  const fontFamilyStack = getReaderFontStack(Boolean(activeFont));

  const [sessionState, setSessionState] = useState<{ bookId: string; data: ReaderSession } | null>(
    null,
  );
  const [sessionError, setSessionError] = useState<{ bookId: string; message: string } | null>(
    null,
  );
  const [chapterIndex, setChapterIndex] = useState(0);
  const [chapterContent, setChapterContent] = useState<{
    chapterId: string;
    text: string | null;
    error: string | null;
  } | null>(null);
  const [sessionToken, setSessionToken] = useState(0);
  const [openingNotice, setOpeningNotice] = useState<{
    bookId: string;
    sessionToken: number;
    message: string;
  } | null>(null);
  const [waitingCatalog, setWaitingCatalog] = useState<{
    data: ReaderSession;
    sessionToken: number;
    select: (index: number) => void;
  } | null>(null);
  const [catalogLoadError, setCatalogLoadError] = useState<{
    bookId: string;
    sessionToken: number;
    message: string;
  } | null>(null);
  const [contentToken, setContentToken] = useState(0);
  const [backgroundImageState, setBackgroundImageState] = useState<{
    uri: string;
    data: string;
  } | null>(null);
  const [reviewState, setReviewState] = useState<{
    uri: string;
    kind: ReaderReviewKind;
    paraIndex: number | null;
    paraData: string | null;
  } | null>(null);
  /** 当前章节的段评段落统计（用于正文逐段计数气泡）；带章节与书源标记，切换后旧结果自动失效 */
  const [chapterReviewSummary, setChapterReviewSummary] = useState<{
    chapterId: string;
    sourceId: string;
    summary: ChapterCommentSummary;
  } | null>(null);
  const [viewerImage, setViewerImage] = useState<{
    uri: string;
    themeFingerprint?: string;
    alt: string;
    referer: string | null;
  } | null>(null);
  /** 章节歌词与弹幕面板 */
  const [extrasOpen, setExtrasOpen] = useState(false);
  /** 音频切章自动播放标记（上下章 / 曲目列表 / 播完续章时置真，播放器启动后复位） */
  const [audioAutoPlay, setAudioAutoPlay] = useState(false);
  /** 视频切章自动播放标记（播完续章时置真，播放器消费后复位） */
  const [videoAutoPlay, setVideoAutoPlay] = useState(false);
  /** 音频播完后的续章动作：在 goToChapter 与章节边界就绪后经 effect 绑定 */
  const audioEndedRef = useRef<() => void>(() => undefined);
  /** 书源 openVideoPlayer 动作打开的内置视频播放器浮层 */
  const [videoOverlay, setVideoOverlay] = useState<{
    url: string;
    title: string;
    isFloat: boolean;
  } | null>(null);
  const imageActionAbortRef = useRef<AbortController | null>(null);
  const abortImageAction = useCallback(() => {
    imageActionAbortRef.current?.abort();
    imageActionAbortRef.current = null;
  }, []);
  /** 缺口 72：早期加载副作用通过 ref 调用阅读页统一的宿主动作分发器 */
  const dispatchReaderSourceActionRef = useRef<
    (action: LegadoJsAction, chapterId?: string | null) => void
  >(() => undefined);
  /** 已派发 startRead 的书籍，避免会话重载重复触发 */
  const startReadBookRef = useRef<string | null>(null);
  const [payActionSourceId, setPayActionSourceId] = useState<string | null>(null);
  /** 书源开启 customButton 时的来源 id；用于决定目录菜单是否显示「书源按钮」 */
  const [customButtonSourceId, setCustomButtonSourceId] = useState<string | null>(null);

  // 推入另一页时阅读器可能仍挂载，失焦也要撤回已经排队的图片弹层。
  useFocusEffect(useCallback(() => abortImageAction, [abortImageAction]));

  // 背景图数据与文件地址绑定，地址一变旧数据即作废并释放，避免清除或更换后继续持有旧 base64
  if (backgroundImageState && backgroundImageState.uri !== backgroundImageUri) {
    setBackgroundImageState(null);
  }

  const backgroundImageData =
    backgroundImageState && backgroundImageState.uri === backgroundImageUri
      ? backgroundImageState.data
      : null;

  // 阅读背景图读成 data URL，交给 WebView 铺底
  useEffect(() => {
    if (!backgroundImageUri) {
      return;
    }

    let active = true;

    void readReaderBackgroundDataUrl(backgroundImageUri)
      .then((data) => {
        if (active) {
          setBackgroundImageState({ uri: backgroundImageUri, data });
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [backgroundImageUri]);

  // 替换规则一次读入内存，管理页改完后阅读页直接重排
  useEffect(() => {
    void loadReplaceRules();
  }, [loadReplaceRules]);

  // 高亮标签规则与词典同样一次读入内存
  useEffect(() => {
    void loadHighlightTagRules();
  }, [loadHighlightTagRules]);

  useEffect(() => {
    void loadDictRules();
  }, [loadDictRules]);

  const enabledDictRules = useMemo(() => dictRules.filter((rule) => rule.enabled), [dictRules]);
  const dictOptions = useMemo(
    () => enabledDictRules.map((rule) => ({ value: rule.id, label: rule.name || rule.urlRule })),
    [enabledDictRules],
  );

  const [catalogOpen, setCatalogVisible] = useState(false);
  // 在下一次渲染清理计时器之前，也要挡住已排队的翻页和 WebView 章末消息。
  const catalogOpenRef = useRef(false);
  const setCatalogOpen = useCallback((open: boolean) => {
    catalogOpenRef.current = open;
    setCatalogVisible(open);
  }, []);
  const [collapsedBranches, setCollapsedBranches] = useState<Set<string>>(() => new Set());
  const [catalogTab, setCatalogTab] = useState<CatalogTab>('catalog');
  /** 目录面板右上角「更多」菜单：缓存全部、更新目录、清除缓存 */
  const [catalogMenuOpen, setCatalogMenuOpen] = useState(false);
  /** 目录抽屉内的章节名过滤关键词 */
  const [catalogKeyword, setCatalogKeyword] = useState('');
  /** 正在编辑备注与样式的书签 */
  const [editingBookmark, setEditingBookmark] = useState<Bookmark | null>(null);
  const [replacePanelOpen, setReplacePanelOpen] = useState(false);
  const [chromeMode, setChromeMode] = useState<
    'hidden' | 'autoRead' | 'autoReadSetup' | ReaderBottomBarMode
  >('hidden');
  const chromeVisible = chromeMode !== 'hidden';
  const autoReadPageOpen = chromeMode === 'autoRead' || chromeMode === 'autoReadSetup';
  const settingsOpen = chromeMode === 'settings' || autoReadPageOpen;
  /** 视频章节全屏：由 ChapterVideoPlayer 的 onFullscreenChange 驱动，页面据此铺满正文区并隐藏其它覆盖层 */
  const [videoFullscreen, setVideoFullscreen] = useState(false);
  /** 仅在沉浸阅读（工具栏隐藏）且对应开关开启时隐藏系统栏；视频全屏时始终隐藏 */
  const statusBarHidden = isFocused && ((hideStatusBar && !chromeVisible) || videoFullscreen);
  const homeIndicatorHidden =
    isFocused && ((hideNavigationBar && !chromeVisible) || videoFullscreen);
  const [refreshing, setRefreshing] = useState(false);
  /** 正文编辑面板：打开时锁定当前章节与打开时的正文 */
  const [editorTarget, setEditorTarget] = useState<{
    chapterId: string;
    chapterTitle: string;
    content: string;
    editedByUser: boolean;
  } | null>(null);
  const [editorSaving, setEditorSaving] = useState(false);
  const [editorRestoring, setEditorRestoring] = useState(false);
  const [catalogBusy, setCatalogBusy] = useState(false);
  const [cacheBusy, setCacheBusy] = useState(false);
  const [cacheProgress, setCacheProgress] = useState<string | null>(null);
  const [autoCacheTick, setAutoCacheTick] = useState(0);
  const [pageIndex, setPageIndex] = useState(0);
  const [webLayout, setWebLayout] = useState<ReaderLayoutInfo>({
    total: 0,
    page: 0,
    startBlock: -1,
    startOffset: 0,
    user: false,
    pageStarts: [],
  });
  const [webStartPage, setWebStartPage] = useState<number | 'last'>(0);
  const [webStartRatio, setWebStartRatio] = useState(0);
  const [scrollPercent, setScrollPercent] = useState(0);
  const [scrollAtTop, setScrollAtTop] = useState(true);
  const [bookmarkState, setBookmarkState] = useState<{
    bookId: string;
    items: Bookmark[];
  } | null>(null);
  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const [favoriteState, setFavoriteState] = useState<{ bookId: string; value: boolean } | null>(
    null,
  );
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchScope, setSearchScope] = useState<'chapter' | 'book'>('chapter');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [chapterSearch, setChapterSearch] = useState<ReaderSearchInfo | null>(null);
  const [bookSearch, setBookSearch] = useState<BookSearchResult | null>(null);
  const [bookSearching, setBookSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selection, setSelection] = useState<(ReaderSelectionInfo & { mode: ReaderMode }) | null>(
    null,
  );
  /** 记录进度栏和播放控件的高度，供朗读悬浮条定位。 */
  const [bottomBarHeight, setBottomBarHeight] = useState(0);
  /** 多词典时弹出的选择面板 */
  const [dictSheetOpen, setDictSheetOpen] = useState(false);
  const [dictKeyword, setDictKeyword] = useState('');
  const [highlightState, setHighlightState] = useState<{
    chapterId: string;
    items: ChapterHighlight[];
  } | null>(null);
  const [highlightEditor, setHighlightEditor] = useState<HighlightEditorState | null>(null);
  const [highlightListState, setHighlightListState] = useState<{
    bookId: string;
    items: ChapterHighlight[];
  } | null>(null);
  const [autoReadState, setAutoReadState] = useState<'off' | 'running' | 'paused'>('off');
  const [autoReadDeadline, setAutoReadDeadline] = useState<number | null>(null);
  const [readyLayout, setReadyLayout] = useState<string | null>(null);
  const [switchingSource, setSwitchingSource] = useState(false);
  const autoReadActive = autoReadState !== 'off';
  const autoReadMode = autoReadPreference === 'follow' ? manualMode : autoReadPreference;
  // 长按会停止自动滚动，等选区关闭后再恢复手动排版，避免重建正文丢失选区。
  const mode =
    selection?.mode ?? resolveReaderMode(manualMode, autoReadActive ? autoReadMode : null);
  const isPaged = mode !== 'scroll';
  // 暂时离开正文时只挂起驱动，返回时仍以手动暂停和睡眠定时的最新状态为准。
  const autoReading = autoReadState === 'running' && isFocused && !switchingSource && !catalogOpen;
  const [ttsOpen, setTtsOpen] = useState(false);
  const [ttsPage, setTtsPage] = useState<TtsPage>('main');
  const [manualTtsSwitching, setManualTtsSwitching] = useState(false);
  const [ttsFullscreenOpen, setTtsFullscreenOpen] = useState(false);
  const [sleepMinutes, setSleepMinutes] = useState(0);
  const [sleepUntil, setSleepUntil] = useState<number | null>(null);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  useReaderBrightness();

  // 到达书末或睡眠定时结束时收起运行中的面板，保留启动前的设置页。
  if (chromeMode === 'autoRead' && !autoReadActive) {
    setChromeMode('hidden');
  }

  const webReaderRef = useRef<WebReaderHandle>(null);
  /** 视频播放器句柄：打开歌词与弹幕面板时读取真实进度（暂停时没有 timeUpdate 事件） */
  const videoPlayerRef = useRef<ChapterVideoPlayerHandle>(null);
  /** 歌词与弹幕面板读取视频真实进度：面板打开期间由面板自身轮询，不再提升到阅读页状态 */
  const readExtrasVideoTime = useCallback(() => videoPlayerRef.current?.getCurrentTime() ?? 0, []);
  const sessionRef = useRef<ReaderSession | null>(null);
  const temporaryLeaveRef = useRef<'prompt' | 'keep' | 'discard' | null>(null);
  const [finishedTemporaryId, setFinishedTemporaryId] = useState<string | null>(null);
  // 同步锁覆盖目录请求、章节写回和由目录发起的正文刷新，防止脚本互相重入。
  const catalogRefreshRef = useRef<symbol | null>(null);
  const invalidateCatalogRefresh = useCallback(() => {
    if (catalogRefreshRef.current) {
      catalogRefreshRef.current = null;
      setCatalogBusy(false);
    }
  }, []);
  const chapterIndexRef = useRef(0);
  const pageIndexRef = useRef(0);
  const scrollRatioRef = useRef(0);
  /** 滚动模式视口顶部所在段落，用于朗读起点 */
  const scrollStartBlockRef = useRef(0);
  /** 跨章续读时新章正文尚未注入，首段定位交给 onReady */
  const skipSpeechLocateRef = useRef(false);
  /** 手动切章时保留播放状态，暂停时按新章的实际落点准备队列。 */
  const pendingChapterSpeechRef = useRef<'playing' | 'paused' | null>(null);
  /** 朗读指令代次：用户开始或停止朗读时推进，用于作废过期的切章续读意图 */
  const speechEpochRef = useRef(0);
  /** 新章排版后的实际落点和页首表，滚动模式只有落点。 */
  const speechLayoutRef = useRef<ReaderLayoutInfo | null>(null);
  const speechLayoutWaitersRef = useRef<((layout: ReaderLayoutInfo | null) => void)[]>([]);
  /** 当前朗读队列是否按页切分 */
  const speechPageModeRef = useRef(false);
  /** 按页朗读当前所在页码 */
  const speechPageIndexRef = useRef(0);
  const readAloudByPageRef = useRef(readAloudByPage);
  const isPagedRef = useRef(isPaged);
  const scrollPercentRef = useRef(0);
  const chapterLoadingRef = useRef<symbol | 'refresh' | null>(null);
  // 主题源只记预读标记（undefined），不在内存长期保留内联图片或离线回落的旧正文。
  // has() 用于防止重复预读，get() 返回 undefined 时，切章由仓储重新核对配色。
  const chapterCacheRef = useRef(new Map<string, string | null | undefined>());
  // 保存进度时立即拦住已排队的翻页、边界和进度回写，直到取消换源或新会话就绪。
  const pendingSourceSwitchRef = useRef<'opening' | 'reloading' | null>(null);
  const setSourceSwitchPhase = useCallback((phase: 'opening' | 'reloading' | null) => {
    pendingSourceSwitchRef.current = phase;
    setSwitchingSource(phase !== null);
  }, []);
  const modeRef = useRef(mode);
  const autoReadingRef = useRef(autoReading);
  const autoReadActiveRef = useRef(autoReadActive);
  /** 自动缓存已经尝试过的章节，避免失败章节被反复重试 */
  const autoCacheAttemptedRef = useRef<Set<string>>(new Set());
  /** 自动缓存同一时间只跑一个任务 */
  const autoCacheRunningRef = useRef(false);
  /** 跳章后等待正文注入完成再执行的本章搜索关键词 */
  const pendingChapterSearchRef = useRef<string | null>(null);
  /** 跳章后等待正文注入完成再定位的划线位置 */
  const pendingHighlightRef = useRef<{
    blockIndex: number;
    startOffset: number;
    endOffset: number;
    text: string;
  } | null>(null);
  /** 全书搜索请求序号，切换关键词时丢弃过期结果 */
  const bookSearchRequestRef = useRef(0);
  /** 分页总数，自动阅读的定时器里读取最新值 */
  const totalPagesRef = useRef(0);
  const sleepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 阅读计时起点；null 表示当前没有在计时（失焦、后台或已结算） */
  const readingStartedAtRef = useRef<number | null>(null);
  /** 阅读页是否处于聚焦状态 */
  const isSceneFocusedRef = useRef(false);
  /** 应用是否处于前台 */
  const isAppActiveRef = useRef(AppState.currentState === 'active');
  /** 当前应隐藏的系统栏状态，供聚焦时立即应用 */
  const statusBarHiddenRef = useRef(statusBarHidden);
  /** 当前屏幕方向设置，供聚焦时立即应用 */
  const screenOrientationRef = useRef(screenOrientation);

  /** 换章或切换排版模式后，等待新正文回传位置。 */
  const clearSpeechLayout = useCallback(() => {
    speechLayoutRef.current = null;
    setWebLayout((previous) => ({ ...previous, pageStarts: [] }));
  }, []);

  const waitForSpeechLayout = useCallback((): Promise<ReaderLayoutInfo | null> => {
    if (speechLayoutRef.current) {
      return Promise.resolve(speechLayoutRef.current);
    }

    return new Promise((resolve) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | null = null;

      const finish = (layout: ReaderLayoutInfo | null) => {
        if (settled) {
          return;
        }

        settled = true;

        if (timer !== null) {
          clearTimeout(timer);
        }

        speechLayoutWaitersRef.current = speechLayoutWaitersRef.current.filter(
          (item) => item !== finish,
        );
        resolve(layout);
      };

      timer = setTimeout(() => finish(null), 3000);
      speechLayoutWaitersRef.current.push(finish);
    });
  }, []);

  /** 取走距上次结算的前台阅读秒数；pause 为 true 时停止计时 */
  const takeReadingSeconds = useCallback((pause: boolean): number => {
    const startedAt = readingStartedAtRef.current;

    if (startedAt === null) {
      return 0;
    }

    const now = Date.now();
    const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));
    readingStartedAtRef.current = pause ? null : now;
    return seconds;
  }, []);

  const resumeReadingTimer = useCallback(() => {
    if (
      isSceneFocusedRef.current &&
      !pendingSourceSwitchRef.current &&
      isAppActiveRef.current &&
      sessionRef.current &&
      readingStartedAtRef.current === null
    ) {
      readingStartedAtRef.current = Date.now();
    }
  }, []);

  /** 自动阅读可能使用临时布局，离开时也要能在手动布局里续读。 */
  const getReadingPosition = useCallback(() => {
    if (modeRef.current === 'scroll') {
      return { paragraphIndex: 0, scrollRatio: scrollRatioRef.current };
    }

    const page = pageIndexRef.current;
    // 仅在手动布局不同或隐藏普通页脚时，按比例恢复自动阅读位置。
    const settings = useReaderSettingsStore.getState();
    if (settings.mode === 'scroll' || (autoReadActiveRef.current && !settings.showPageFooter)) {
      const total = totalPagesRef.current;
      return { paragraphIndex: 0, scrollRatio: total > 1 ? page / (total - 1) : 0 };
    }

    return { paragraphIndex: page, scrollRatio: 0 };
  }, []);

  /** 保存当前进度并结算本次前台阅读时长 */
  const persistReadingProgress = useCallback(
    (pauseTimer: boolean) => {
      if (temporaryLeaveRef.current === 'discard') return;
      if (!isSceneFocusedRef.current || pendingSourceSwitchRef.current) return;
      const current = sessionRef.current;
      const chapter = current?.chapters[chapterIndexRef.current];

      if (!current || !chapter) {
        if (pauseTimer) {
          readingStartedAtRef.current = null;
        }
        return;
      }

      const readingSeconds = takeReadingSeconds(pauseTimer);

      const saved = saveReadingProgress({
        bookId: current.book.id,
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        chapterIndex: chapterIndexRef.current,
        totalChapters: current.chapters.length,
        pendingCatalog: current.pendingCatalog,
        pendingChapter: chapter,
        ...getReadingPosition(),
        readingSeconds,
      }).catch(() => undefined);

      if (current.book.format === 'online' && current.book.sourceId) {
        void dispatchSourceCallback({
          sourceId: current.book.sourceId,
          event: SOURCE_CALLBACK_EVENTS.saveRead,
          book: current.book,
          chapter,
          result: String(readingSeconds),
        });
      }
      return saved;
    },
    [getReadingPosition, takeReadingSeconds],
  );

  // 阅读计时只在阅读页聚焦且应用处于前台时进行；失焦、切后台与离开页面时结算时长
  useFocusEffect(
    useCallback(() => {
      isSceneFocusedRef.current = true;
      resumeReadingTimer();

      return () => {
        persistReadingProgress(true);
        isSceneFocusedRef.current = false;
        if (chapterLoadingRef.current !== 'refresh') chapterLoadingRef.current = null;
        webReaderRef.current?.stopAutoScroll();
        invalidateCatalogRefresh();
      };
    }, [invalidateCatalogRefresh, persistReadingProgress, resumeReadingTimer]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const nextActive = nextState === 'active';

      if (nextActive === isAppActiveRef.current) {
        return;
      }

      isAppActiveRef.current = nextActive;
      setAppActive(nextActive);

      if (nextActive) {
        resumeReadingTimer();
        return;
      }

      persistReadingProgress(true);
    });

    return () => {
      subscription.remove();
    };
  }, [persistReadingProgress, resumeReadingTimer]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    readAloudByPageRef.current = readAloudByPage;
  }, [readAloudByPage]);

  useEffect(() => {
    isPagedRef.current = isPaged;
  }, [isPaged]);

  // 进入阅读页按沉浸状态管理状态栏，离开时恢复显示。
  // 页面可能仍挂载在导航栈中，失焦清理要显式写回系统状态。
  useFocusEffect(
    useCallback(() => {
      if (isExpoGo) {
        return;
      }

      RNStatusBar.setHidden(statusBarHiddenRef.current, 'fade');

      return () => {
        RNStatusBar.setHidden(false, 'fade');
      };
    }, []),
  );

  useEffect(() => {
    if (isExpoGo) {
      return;
    }

    statusBarHiddenRef.current = statusBarHidden;

    if (isFocused) {
      RNStatusBar.setHidden(statusBarHidden, 'fade');
    }
  }, [isFocused, statusBarHidden]);

  // 进入阅读页按当前设置应用屏幕方向，失焦或卸载时恢复竖屏
  useFocusEffect(
    useCallback(() => {
      void applyReaderScreenOrientation(screenOrientationRef.current);

      return () => {
        void lockPortraitOrientation();
      };
    }, []),
  );

  useEffect(() => {
    screenOrientationRef.current = screenOrientation;

    if (isSceneFocusedRef.current) {
      void applyReaderScreenOrientation(screenOrientation);
    }
  }, [screenOrientation]);

  // 从换源页返回：目录与书源都已变化，重新加载会话和正文
  useFocusEffect(
    useCallback(() => {
      if (!bookId) {
        return;
      }

      if (!consumeBookSourceSwitch(bookId)) {
        if (pendingSourceSwitchRef.current === 'opening') {
          setSourceSwitchPhase(null);
          resumeReadingTimer();
        }
        return;
      }

      setSourceSwitchPhase('reloading');
      setCatalogOpen(false);
      setSessionToken((token) => token + 1);
    }, [bookId, resumeReadingTimer, setCatalogOpen, setSourceSwitchPhase]),
  );

  useEffect(() => {
    if (!bookId) {
      return;
    }

    // 切换书籍/会话重载时中止仍在运行的图片点击脚本
    abortImageAction();

    let active = true;
    let hasPartialCatalog = false;

    const showSession = (data: ReaderSession, selectedIndex?: number) => {
      if (!active || data.book.id !== bookId) return;
      if (data.pendingCatalog) hasPartialCatalog = true;
      setSessionError(null);
      // 目录失败后仍可手选已加载的章节，保留目录中的重试入口。
      if (selectedIndex === undefined) setCatalogLoadError(null);
      const previous = sessionRef.current;
      const currentIndex = chapterIndexRef.current;
      if (
        previous?.pendingCatalog &&
        previous.book.id === bookId &&
        previous.book.sourceId === data.book.sourceId &&
        !pendingSourceSwitchRef.current
      ) {
        // 解析进度只扩充目录。完成时按章节身份对齐，保留用户当前页和已切换的章节。
        const selected = previous.chapters[currentIndex];
        const target = selected && matchReaderChapter(data.chapters, selected);
        if (!target && data.pendingCatalog) return;
        if (target) {
          // 临时章节 ID 按序号生成。去重或倒序后，即使当前章没移动，邻章也可能已变。
          if (!data.pendingCatalog || target !== selected) chapterCacheRef.current.clear();
          if (target.index !== currentIndex) {
            chapterIndexRef.current = target.index;
            setChapterIndex(target.index);
          }
          if (target.id !== selected.id) {
            setWebStartPage(pageIndexRef.current);
            setWebStartRatio(scrollRatioRef.current);
            setChapterContent((content) =>
              content?.chapterId === selected.id ? { ...content, chapterId: target.id } : null,
            );
          }
          sessionRef.current = data;
          setSessionState({ bookId, data });
          return;
        }
        setChapterContent(null);
      }

      const switched = pendingSourceSwitchRef.current === 'reloading';
      const hasRequestedChapter = Number.isFinite(requestedChapter) && !switched;
      const targetIndex =
        selectedIndex ?? (hasRequestedChapter ? requestedChapter : data.initialChapterIndex);
      // 进度和路由中的序号针对去重后的完整目录。只有用户主动选章才按临时条目定位。
      if (
        data.pendingCatalog &&
        selectedIndex === undefined &&
        (data.reversePending || data.progress || hasRequestedChapter)
      ) {
        setWaitingCatalog({ data, sessionToken, select: (index) => showSession(data, index) });
        return;
      }
      setWaitingCatalog(null);
      const lastIndex = Math.max(data.chapters.length - 1, 0);
      const initialChapterIndex = clamp(targetIndex, 0, lastIndex);

      // 上次可能在自动滚动中直接退出，分页布局也能按比例恢复。
      const resume = !data.pendingCatalog && initialChapterIndex === data.initialChapterIndex;
      const resumeScrollRatio = resume ? data.initialScrollRatio : 0;

      sessionRef.current = data;
      chapterIndexRef.current = initialChapterIndex;
      setWebStartPage(resume ? data.initialParagraphIndex : 0);
      setWebStartRatio(resumeScrollRatio);
      setScrollAtTop(resumeScrollRatio === 0);
      scrollRatioRef.current = resumeScrollRatio;
      scrollPercentRef.current = Math.round(resumeScrollRatio * 100);
      setScrollPercent(scrollPercentRef.current);
      setSessionState({ bookId, data });
      setChapterIndex(initialChapterIndex);
      if (switched) setSourceSwitchPhase(null);
      resumeReadingTimer();

      if (
        data.book.format === 'online' &&
        data.book.sourceId &&
        startReadBookRef.current !== data.book.id
      ) {
        startReadBookRef.current = data.book.id;
        void dispatchSourceCallback({
          sourceId: data.book.sourceId,
          event: SOURCE_CALLBACK_EVENTS.startRead,
          book: data.book,
          chapter: data.chapters[initialChapterIndex] ?? null,
        });
      }

      if (switched) {
        chapterCacheRef.current.clear();
        setChapterContent(null);
        setContentToken((token) => token + 1);
      }
    };

    loadReaderSession(
      bookId,
      (message) => {
        if (active) setOpeningNotice({ bookId, sessionToken, message });
      },
      showSession,
    )
      .then((data) => showSession(data))
      .catch((loadError) => {
        if (!active) return;
        const message = getErrorMessage(loadError);
        if (
          hasPartialCatalog ||
          (sessionRef.current?.book.id === bookId && sessionRef.current.pendingCatalog)
        ) {
          setCatalogLoadError({ bookId, sessionToken, message });
        } else {
          setSessionError({ bookId, message });
        }
      });

    return () => {
      active = false;
      invalidateCatalogRefresh();
    };
  }, [
    abortImageAction,
    bookId,
    invalidateCatalogRefresh,
    requestedChapter,
    resumeReadingTimer,
    sessionToken,
    setSourceSwitchPhase,
  ]);

  useEffect(() => {
    if (!bookId) {
      return;
    }

    let active = true;

    loadBookmarks(bookId)
      .then((items) => {
        if (active) {
          setBookmarkState({ bookId, items });
        }
      })
      .catch(() => {
        // 书签读取失败不阻塞阅读，后续仍可手动添加
      });

    return () => {
      active = false;
    };
  }, [bookId]);

  // 离开阅读页时派发 endRead 回调（对齐 SourceCallBack.END_READ）
  useEffect(() => {
    if (!bookId) {
      return;
    }

    return () => {
      const current = sessionRef.current;

      if (current?.book.format === 'online' && current.book.sourceId) {
        void dispatchSourceCallback({
          sourceId: current.book.sourceId,
          event: SOURCE_CALLBACK_EVENTS.endRead,
          book: current.book,
          chapter: current.chapters[chapterIndexRef.current] ?? null,
        });
      }
    };
  }, [bookId]);

  useEffect(() => {
    pageIndexRef.current = pageIndex;
  }, [pageIndex]);

  const session = sessionState?.bookId === bookId ? sessionState.data : null;
  const sessionTheme = session?.chapterThemeFingerprint;
  const readerThemeFingerprint = sessionTheme ? chapterThemeFingerprint(palette) : undefined;
  const changingChapterTheme = sessionTheme !== readerThemeFingerprint;
  const sessionErrorMessage = sessionError?.bookId === bookId ? sessionError.message : null;
  const sessionSourceId =
    session?.book.format === 'online' ? (session.book.sourceId ?? null) : null;
  const payActionAvailable = sessionSourceId !== null && payActionSourceId === sessionSourceId;
  const customButtonAvailable =
    sessionSourceId !== null && customButtonSourceId === sessionSourceId;

  // 书源配置了 payAction 时在目录菜单提供购买/解锁入口
  useEffect(() => {
    if (!sessionSourceId) {
      return;
    }

    let active = true;

    hasSourcePayAction(sessionSourceId)
      .then((available) => {
        if (active) {
          setPayActionSourceId(available ? sessionSourceId : null);
        }
      })
      .catch(() => {
        if (active) {
          setPayActionSourceId(null);
        }
      });

    return () => {
      active = false;
    };
  }, [sessionSourceId]);

  // 书源开启 customButton 时在目录菜单提供「书源按钮」入口
  useEffect(() => {
    if (!sessionSourceId) {
      return;
    }

    let active = true;

    hasSourceCustomButton(sessionSourceId)
      .then((available) => {
        if (active) {
          setCustomButtonSourceId(available ? sessionSourceId : null);
        }
      })
      .catch(() => {
        if (active) {
          setCustomButtonSourceId(null);
        }
      });

    return () => {
      active = false;
    };
  }, [sessionSourceId]);

  /** 正文和书源动作共用一次会话更新，避免分开更新标题、插图与段评时重复重排。 */
  const applyChapterUpdateToSession = useCallback(
    (chapterId: string, patch: ChapterContentPatch) => {
      const current = sessionRef.current;

      if (!current) {
        return;
      }

      const target = current.chapters.find((chapter) => chapter.id === chapterId);

      if (
        !target ||
        !Object.keys(patch).some((key) => {
          const field = key as keyof ChapterContentPatch;
          return patch[field] !== undefined && target[field] !== patch[field];
        })
      )
        return;

      const nextChapter: Chapter = { ...target, ...patch };
      const data: ReaderSession = {
        ...current,
        chapters: current.chapters.map((chapter) =>
          chapter.id === chapterId ? nextChapter : chapter,
        ),
      };

      sessionRef.current = data;
      setSessionState((prev) => (prev && prev.bookId === bookId ? { bookId, data } : prev));
    },
    [bookId],
  );

  const handleChapterUpdateAction = useCallback(
    async (chapterId: string, update: LegadoChapterUpdate) => {
      const applied = await applySourceChapterUpdate(chapterId, update);

      if (Object.keys(applied).length > 0) {
        applyChapterUpdateToSession(chapterId, applied);
      }
    },
    [applyChapterUpdateToSession],
  );

  // 0 章书（例如旧版本转出来的空订阅源书籍）没有可读章节，
  // 直接给出错误提示，否则正文分支永远停在加载指示器上。
  const sessionChapterEmpty = session !== null && session.chapters.length === 0;
  const loadErrorMessage = bookId
    ? !session
      ? sessionErrorMessage
      : sessionChapterEmpty
        ? '这本书还没有章节，可能是订阅源没有解析到文章'
        : null
    : '缺少书籍参数';
  const status: AsyncStatus =
    !bookId || loadErrorMessage ? 'error' : session ? 'success' : 'loading';
  const activeWaitingCatalog =
    waitingCatalog &&
    waitingCatalog.sessionToken === sessionToken &&
    waitingCatalog.data.book.id === bookId
      ? waitingCatalog
      : null;
  const activeCatalogLoadError =
    catalogLoadError?.bookId === bookId && catalogLoadError.sessionToken === sessionToken
      ? catalogLoadError.message
      : null;

  const currentChapter = session?.chapters[chapterIndex] ?? null;
  /** 书籍类型位掩码（Legado BookType：video 4 / text 8 / audio 32 / image 64 / webFile 128，缺口 76 已落库） */
  const bookSourceType = session?.book.sourceType ?? 0;
  const isAudioBook = (bookSourceType & 32) !== 0;
  const isVideoBook = (bookSourceType & 4) !== 0;
  /** 音视频播放共用的在线书源 id：播放请求头按书源 + 目标地址匹配 */
  const videoBookSourceId =
    session?.book.format === 'online' ? (session.book.sourceId ?? null) : null;
  const activeContent =
    !changingChapterTheme && chapterContent?.chapterId === currentChapter?.id
      ? chapterContent
      : null;
  const contentText = activeContent?.text ?? null;
  const contentError = activeContent?.error ?? null;
  // 等本章正文（含批量回存缓存）加载结束，再决定是否回退到目录地址。
  const mediaFallback =
    currentChapter && (isAudioBook || isVideoBook) ? chapterPlaybackFallback(currentChapter) : null;
  // 空正文规则会把章节页本身作为正文写入旧缓存，此时仍优先取 resourceUrl。
  const mediaUrl =
    activeContent && (isAudioBook || isVideoBook)
      ? playbackUrlLine(
          contentText?.trim() === currentChapter?.url?.trim() ? null : contentText,
          mediaFallback,
        )
      : null;
  const chapterAudioSrc = isAudioBook ? mediaUrl : null;
  const audioPlayback = usePlaybackHeaders(
    chapterAudioSrc ? videoBookSourceId : null,
    chapterAudioSrc,
    currentChapter?.id,
  );
  const audioPlaybackUrl = audioPlayback.url;
  const playableAudioSrc = audioPlayback.error || !audioPlaybackUrl ? null : chapterAudioSrc;

  const reviewSummaryChapterId = currentChapter?.id ?? null;
  const reviewSummaryChapterTitle = currentChapter?.title ?? null;
  const reviewSummaryChapterUrl = currentChapter?.url ?? null;
  const reviewSummaryChapterIndex = currentChapter?.index ?? null;
  const reviewSummaryBookTitle = session?.book.title ?? null;
  const reviewSummaryBookAuthor = session?.book.author ?? null;
  const reviewSummaryBookUrl = session?.book.originUrl ?? null;
  const activeReviewSummary =
    chapterReviewSummary !== null &&
    chapterReviewSummary.chapterId === reviewSummaryChapterId &&
    chapterReviewSummary.sourceId === sessionSourceId
      ? chapterReviewSummary.summary
      : null;

  // 在线书源按当前章节加载段评段落统计，供正文 Web 视图渲染逐段评论计数气泡
  useEffect(() => {
    if (!sessionSourceId || !reviewSummaryChapterId) {
      return;
    }

    const sourceId = sessionSourceId;
    const chapterId = reviewSummaryChapterId;
    let active = true;

    loadChapterCommentSummary({
      sourceId,
      book: {
        title: reviewSummaryBookTitle,
        author: reviewSummaryBookAuthor,
        url: reviewSummaryBookUrl,
      },
      chapter: {
        title: reviewSummaryChapterTitle,
        url: reviewSummaryChapterUrl,
        index: reviewSummaryChapterIndex,
      },
    })
      .then((summary) => {
        if (active) {
          setChapterReviewSummary({ chapterId, sourceId, summary });
        }
      })
      .catch(() => {
        // 规则不完整或请求失败时不显示段落计数气泡，不影响正文阅读
        if (active) {
          setChapterReviewSummary(null);
        }
      });

    return () => {
      active = false;
    };
  }, [
    reviewSummaryBookAuthor,
    reviewSummaryBookTitle,
    reviewSummaryBookUrl,
    reviewSummaryChapterId,
    reviewSummaryChapterIndex,
    reviewSummaryChapterTitle,
    reviewSummaryChapterUrl,
    sessionSourceId,
  ]);

  const { headers: audioHeaders, pending: audioHeadersPending } = audioPlayback;
  // 弹幕设置：视频弹幕叠加与歌词 / 弹幕面板共用，改动即写入 app_settings
  const danmakuPrefs = useDanmakuSettings();
  const handleAudioEnded = useCallback(() => {
    audioEndedRef.current();
  }, []);
  const handleAudioAutoPlayConsumed = useCallback(() => {
    setAudioAutoPlay(false);
  }, []);
  const handleVideoAutoPlayConsumed = useCallback(() => {
    setVideoAutoPlay(false);
  }, []);
  // 播放器与播放状态提升到阅读页层持有，底栏隐藏或打开设置时不会卸载中断
  const chapterAudio = useChapterAudio(playableAudioSrc, {
    title: currentChapter?.title,
    autoPlay: audioAutoPlay,
    headers: audioHeaders,
    ready: !audioHeadersPending && (!isAudioBook || Boolean(activeContent)),
    onAutoPlayConsumed: handleAudioAutoPlayConsumed,
    onEnded: handleAudioEnded,
  });

  // 视频类型书籍由正文区内的 ChapterVideoPlayer 直接播放（缺口 83），不再弹一次性提示
  // 进入或切换章节时读取该章的划线
  useEffect(() => {
    const chapterId = session?.pendingCatalog ? null : currentChapter?.id;

    if (!chapterId) {
      return;
    }

    let active = true;

    loadChapterHighlights(chapterId)
      .then((items) => {
        if (active) {
          setHighlightState({ chapterId, items });
        }
      })
      .catch(() => {
        // 划线读取失败不阻塞阅读
      });

    return () => {
      active = false;
    };
  }, [currentChapter, session?.pendingCatalog]);

  // 打开目录时刷新全书划线，保证列表与数据库一致
  useEffect(() => {
    if (!bookId || !catalogOpen) {
      return;
    }

    let active = true;

    loadBookHighlights(bookId)
      .then((items) => {
        if (active) {
          setHighlightListState({ bookId, items });
        }
      })
      .catch(() => {
        // 划线列表读取失败不影响目录使用
      });

    return () => {
      active = false;
    };
  }, [bookId, catalogOpen]);

  const isFavorite =
    favoriteState?.bookId === bookId ? favoriteState.value : Boolean(session?.book.isFavorite);

  const bookmarks = bookmarkState?.bookId === bookId ? bookmarkState.items : [];
  const currentBookmark =
    currentChapter === null || session?.pendingCatalog
      ? null
      : (bookmarks.find(
          (bookmark) =>
            bookmark.chapterId === currentChapter.id && bookmark.chapterIndex === chapterIndex,
        ) ?? null);

  /** 当前章的划线；换章瞬间仍显示上一章数据时按空处理，避免画到错误位置 */
  const highlights = useMemo(
    () =>
      !session?.pendingCatalog && highlightState && highlightState.chapterId === currentChapter?.id
        ? highlightState.items
        : [],
    [currentChapter?.id, highlightState, session?.pendingCatalog],
  );

  /** 全书划线，供目录里的「划线」列表展示 */
  const highlightList = highlightListState?.bookId === bookId ? highlightListState.items : [];

  const chapterTitles = useMemo(() => {
    const map = new Map<string, string>();

    session?.chapters.forEach((chapter) => map.set(chapter.id, chapter.title));

    return map;
  }, [session]);

  const contentChapterId = currentChapter?.id ?? null;
  const contentChapterUrl = currentChapter?.url ?? null;
  const loadedContentChapterId = chapterContent?.chapterId ?? null;

  useEffect(() => {
    if (switchingSource || changingChapterTheme || !contentChapterId || !sessionRef.current) {
      return;
    }

    // 预加载已经写入同一章的正文时不再重复请求
    if (loadedContentChapterId === contentChapterId) {
      return;
    }

    const current = sessionRef.current;
    const chapter = current.chapters[chapterIndexRef.current];
    if (
      !chapter ||
      chapter.id !== contentChapterId ||
      chapter.url !== contentChapterUrl ||
      current.book.id !== bookId
    ) {
      return;
    }

    const book = current.book;
    const pendingCatalog = current.pendingCatalog;
    let active = true;
    const isCurrent = () =>
      active &&
      !pendingSourceSwitchRef.current &&
      sessionRef.current?.book.id === book.id &&
      sessionRef.current?.book.sourceId === book.sourceId &&
      sessionRef.current?.chapters[chapterIndexRef.current]?.id === chapter.id &&
      sessionRef.current?.chapters[chapterIndexRef.current]?.url === chapter.url &&
      chapterStillMatches(current, sessionRef.current, chapter) &&
      isCurrentChapterTheme(sessionTheme);

    loadChapterContent({
      book,
      chapter,
      pendingCatalog,
      isCurrent,
      onChapterUpdate: (patch) => applyChapterUpdateToSession(chapter.id, patch),
      onSourceAction: (action) => dispatchReaderSourceActionRef.current(action, chapter.id),
    })
      .then((text) => {
        if (!isCurrent()) {
          return;
        }

        setChapterContent({
          chapterId: chapter.id,
          text,
          error: text === null ? '本章正文尚未缓存' : null,
        });
      })
      .catch((loadError) => {
        if (!isCurrent()) {
          return;
        }

        setChapterContent({
          chapterId: chapter.id,
          text: null,
          error: getErrorMessage(loadError),
        });
      });

    return () => {
      active = false;
    };
  }, [
    applyChapterUpdateToSession,
    bookId,
    changingChapterTheme,
    contentChapterId,
    contentChapterUrl,
    contentToken,
    loadedContentChapterId,
    sessionTheme,
    switchingSource,
  ]);

  // 始终预取紧邻章节，自动预读范围内的其余近章也走单章链路。
  useEffect(() => {
    if (
      changingChapterTheme ||
      switchingSource ||
      !currentChapter ||
      !session ||
      !chapterContent?.text
    ) {
      return;
    }

    const book = session.book;
    const index = chapterIndexRef.current;
    const isSessionCurrent = () =>
      sessionRef.current?.book.sourceId === book.sourceId &&
      sessionRef.current?.book.id === book.id &&
      !pendingSourceSwitchRef.current &&
      isCurrentChapterTheme(sessionTheme);
    const timer = setTimeout(() => {
      const neighbors = [index - 1, index + 1];
      if (autoCacheEnabled && !cacheBusy) {
        for (let offset = 2; offset <= AUTO_CACHE_NEIGHBOR_GUARD; offset += 1) {
          if (offset <= autoCacheCount) neighbors.push(index + offset);
          if (offset <= autoCachePreviousCount) neighbors.push(index - offset);
        }
      }

      neighbors.forEach((neighbor) => {
        const chapter = session.chapters[neighbor];

        if (!chapter || chapterCacheRef.current.has(chapter.id)) {
          return;
        }

        const isCurrent = () =>
          isSessionCurrent() && chapterStillMatches(session, sessionRef.current, chapter);
        void loadChapterContent({
          book,
          chapter,
          pendingCatalog: session.pendingCatalog,
          isCurrent,
          onChapterUpdate: (patch) => applyChapterUpdateToSession(chapter.id, patch),
        })
          .then((text) => {
            if (isCurrent() && text !== null) {
              chapterCacheRef.current.set(chapter.id, sessionTheme ? undefined : text);
            }
          })
          .catch(() => undefined);
      });
    }, 900);

    return () => clearTimeout(timer);
  }, [
    autoCacheCount,
    autoCacheEnabled,
    autoCachePreviousCount,
    cacheBusy,
    changingChapterTheme,
    chapterContent,
    currentChapter,
    applyChapterUpdateToSession,
    session,
    sessionTheme,
    switchingSource,
  ]);

  const videoTarget =
    isVideoBook && contentText && isMediaManifestText(contentText) ? contentText : mediaUrl;
  const videoPlayback = usePlaybackHeaders(
    isVideoBook && videoTarget ? videoBookSourceId : null,
    isVideoBook && videoTarget === mediaUrl ? mediaUrl : null,
    currentChapter?.id,
  );
  const videoPlaybackUrl = videoPlayback.url;

  // openVideoPlayer 浮层也可能由文本书源打开，按浮层自己的目标地址加载请求头。
  const overlayPlayback = usePlaybackHeaders(
    videoOverlay?.url ? videoBookSourceId : null,
    isHttpVideoUrl(videoOverlay?.url) ? (videoOverlay?.url ?? null) : null,
  );

  const openVideoInBrowser = useCallback((url: string) => {
    const target = url.trim();

    if (!target) {
      return;
    }

    void Linking.openURL(target).catch(() => {
      Alert.alert('打开失败', '无法打开视频地址');
    });
  }, []);

  const handleVideoPlayerError = useCallback((message: string) => {
    logger.warn('[reader] 视频播放失败：', message);
  }, []);

  const bookName = session?.book.title ?? '';
  /**
   * 阅读菜单的图片样式覆盖只作用于在线书源正文：
   * 本地书籍（EPUB / TXT 等）不传覆盖，保持各自原有的图片渲染。
   */
  const imageStyleOverride =
    session?.book.format === 'online' &&
    (readerImageStyle === 'FULL' || readerImageStyle === 'SINGLE')
      ? readerImageStyle
      : undefined;

  const replaceDisabledIds = replaceDisabledMap[bookId];
  // 邻章预览与实际落页共用排版、图片样式和替换规则，缓存中仍保留原文。
  const formatForReader = useCallback(
    (chapter: Chapter, text: string) => {
      const formatted = formatChapterContent(chapter.title, text, {
        chineseTypography,
        bookName,
        imageStyle: imageStyleOverride,
      });
      return applyReplaceRulesToFormatted(formatted, replaceRules, replaceDisabledIds ?? []);
    },
    [bookName, chineseTypography, imageStyleOverride, replaceDisabledIds, replaceRules],
  );

  const getChapterPreview = useCallback(
    (direction: 1 | -1) => {
      const chapter = session?.chapters[chapterIndex + direction];
      if (!chapter || sessionTheme || changingChapterTheme) return null;
      const text = chapterCacheRef.current.get(chapter.id);
      if (text == null) return null;
      const { title, blocks } = formatForReader(chapter, text).formatted;
      return { title, blocks, titleImgUrl: chapter.imgUrl, reviewImg: chapter.reviewImg };
    },
    [chapterIndex, changingChapterTheme, formatForReader, session, sessionTheme],
  );

  // 有声书仅有目录播放地址时仍保留标题页和翻页手势，空正文不写入缓存。
  const readerText = contentText ?? (chapterAudioSrc ? '' : null);
  const replaced = useMemo(
    () =>
      currentChapter && readerText !== null ? formatForReader(currentChapter, readerText) : null,
    [currentChapter, readerText, formatForReader],
  );

  const displayFormatted = replaced?.formatted ?? null;
  const hasReader = displayFormatted !== null && !isVideoBook;
  const hasSearchableText = useMemo(
    () =>
      hasReader && displayFormatted.blocks.some((block) => getReaderParagraphText(block)?.trim()),
    [displayFormatted, hasReader],
  );
  const chapterKey = `${currentChapter?.id ?? ''}#${contentToken}`;
  const layoutKey = `${chapterKey}|${isPaged ? 'paged' : 'scroll'}`;
  const autoReadReady = autoReading && hasReader && readyLayout === layoutKey;
  const replaceHits = replaced?.hits ?? [];
  const replaceTotalHits = replaced?.totalHits ?? 0;

  /**
   * 正文标签高亮：按启用规则匹配 block 上的标签区间。
   * 替换改写过的段落已丢弃原区间，这里不会再画错位置。
   */
  const tagMarks = useMemo<ReaderTagMark[]>(() => {
    if (!displayFormatted) {
      return [];
    }

    const activeRules = highlightTagRules.filter((rule) => rule.enabled);

    if (activeRules.length === 0) {
      return [];
    }

    const marks: ReaderTagMark[] = [];

    displayFormatted.blocks.forEach((block, blockIndex) => {
      block.tagMarks?.forEach((mark) => {
        const rule = activeRules.find((item) => matchTagRule(mark.tag, item.tag));

        if (rule) {
          marks.push({
            block: blockIndex,
            start: mark.start,
            end: mark.end,
            color: toMarkColor(rule.color),
          });
        }
      });
    });

    return marks;
  }, [displayFormatted, highlightTagRules]);

  const disabledReplaceRules = useMemo(() => {
    const ids = new Set(replaceDisabledIds ?? []);

    return replaceRules.filter((rule) => ids.has(rule.id));
  }, [replaceDisabledIds, replaceRules]);

  // 划线按当前排版重新解析锚点；切换中文排版、替换规则后仍可绘制与跳转
  const highlightResolution = useMemo(() => {
    const blocks = displayFormatted?.blocks ?? [];
    const resolved: ChapterHighlight[] = [];
    const resolvedById = new Map<string, ChapterHighlight>();
    const invalidIds = new Set<string>();

    if (displayFormatted) {
      const resolver = createHighlightResolver(blocks);

      highlights.forEach((item) => {
        const anchor = resolver.resolve(item);

        if (anchor) {
          const next: ChapterHighlight = {
            ...item,
            blockIndex: anchor.blockIndex,
            startOffset: anchor.startOffset,
            endOffset: anchor.endOffset,
            text: anchor.text,
          };

          resolved.push(next);
          resolvedById.set(next.id, next);
        } else {
          invalidIds.add(item.id);
        }
      });
    }

    return { resolved, resolvedById, invalidIds };
  }, [displayFormatted, highlights]);

  /** 当前选区命中的已有划线，操作条据此提供「取消划线」；命中判断使用重定位后的坐标 */
  const selectionHighlight = useMemo(
    () =>
      selection
        ? (highlightResolution.resolved.find((item) =>
            highlightOverlapsSelection(item, selection),
          ) ?? null)
        : null,
    [highlightResolution.resolved, selection],
  );

  // 划线列表变化后重绘；Web 端重建正文时会自动补发
  useEffect(() => {
    webReaderRef.current?.setHighlights(
      highlightResolution.resolved.map((item) => ({
        block: item.blockIndex,
        start: item.startOffset,
        end: item.endOffset,
        color: item.color,
        style: item.style,
        text: item.text,
      })),
    );
  }, [highlightResolution]);

  const ttsParagraphs = useMemo<ReaderTtsParagraph[]>(
    // 视频书章节正文是播放地址或 mpd 文本，不能生成朗读队列，避免把地址念出来
    () => (isVideoBook || !displayFormatted ? [] : buildTtsParagraphs(displayFormatted)),
    [displayFormatted, isVideoBook],
  );

  /** 朗读高亮只染文字，颜色跟随当前配色 */
  const ttsColor = useMemo(
    () => resolveReadingHighlightColor(palette.background),
    [palette.background],
  );

  const handleTtsParagraph = useCallback((paragraph: ReaderTtsParagraph) => {
    if (typeof paragraph.blockIndex !== 'number') {
      return;
    }

    // 跨章续读的第一段：新章正文还没注入，定位与高亮等 onReady 补发
    if (skipSpeechLocateRef.current) {
      skipSpeechLocateRef.current = false;
      return;
    }

    webReaderRef.current?.highlightParagraph(paragraph.blockIndex);
    webReaderRef.current?.goToParagraph(paragraph.blockIndex, paragraph.startOffset ?? 0);
  }, []);

  /** 从页首段落（含段内偏移）开始，拼出本次朗读的队列 */
  const buildSpeechQueue = useCallback(
    (blockIndex: number, offset: number) => {
      const target = ttsParagraphs.findIndex((paragraph) => paragraph.blockIndex === blockIndex);

      if (target < 0) {
        return null;
      }

      const paragraph = ttsParagraphs[target];
      const startOffset = clamp(offset, 0, paragraph.text.length);
      const rest = paragraph.text.slice(startOffset);

      if (rest.length === 0) {
        return ttsParagraphs.slice(target + 1);
      }

      return [{ ...paragraph, text: rest, startOffset }, ...ttsParagraphs.slice(target + 1)];
    },
    [ttsParagraphs],
  );

  /**
   * 朗读读完本章后自动续读下一章：
   * 直接取下一章正文并更新章节状态，再把新队列交给 useReaderTts 接着播，
   * 不走 goToChapter 的停止逻辑，滚动与分页两种模式都适用。
   */
  const handleTtsQueueEnd = useCallback(
    async (
      valid: () => boolean,
      beginChapterSwitch: () => void,
    ): Promise<ReaderTtsParagraph[] | null> => {
      // 按页朗读：先把当前页读完，再翻到下一页停顿一下继续读
      if (readAloudByPageRef.current && isPagedRef.current && speechPageModeRef.current) {
        const nextPage = buildSpeechPageQueue(
          ttsParagraphs,
          speechLayoutRef.current?.pageStarts ?? [],
          speechPageIndexRef.current + 1,
        );

        if (nextPage) {
          webReaderRef.current?.goToPage(nextPage.pageIndex);
          await new Promise<void>((resolve) => setTimeout(resolve, PAGE_SPEECH_TURN_PAUSE_MS));
          if (!valid()) return null;
          speechPageIndexRef.current = nextPage.pageIndex;
          return nextPage.paragraphs;
        }
      }

      const current = sessionRef.current;

      if (!current) {
        return null;
      }

      let baselineIndex = chapterIndexRef.current;
      let nextIndex = baselineIndex + 1;
      if (nextIndex < current.chapters.length) beginChapterSwitch();

      while (nextIndex < current.chapters.length) {
        const chapter = current.chapters[nextIndex];

        if (!chapter) {
          return null;
        }

        let text: string | null = null;
        const resolveTarget = () => {
          if (!isCurrentChapterTheme(current.chapterThemeFingerprint)) return;
          return resolveChapterSwitch(
            current,
            sessionRef.current,
            baselineIndex,
            chapterIndexRef.current,
            nextIndex,
          );
        };

        try {
          const cached = chapterCacheRef.current.get(chapter.id);
          text =
            cached === undefined
              ? await loadChapterContent({
                  book: current.book,
                  chapter,
                  pendingCatalog: current.pendingCatalog,
                  isCurrent: () => !!resolveTarget(),
                  onChapterUpdate: (patch) => {
                    const target = resolveTarget();
                    if (target) applyChapterUpdateToSession(target.id, patch);
                  },
                  onSourceAction: (action) => {
                    const target = resolveTarget();
                    if (target) dispatchReaderSourceActionRef.current(action, target.id);
                  },
                })
              : cached;
        } catch {
          return null;
        }

        // 加载期间用户自己换了章：放弃续读，避免覆盖当前正文
        const latest = sessionRef.current;
        const target = resolveTarget();
        if (!valid() || !latest || !target || text === null) {
          return null;
        }
        const targetIndex = current.pendingCatalog ? target.index : nextIndex;
        chapterCacheRef.current.set(target.id, latest.chapterThemeFingerprint ? undefined : text);

        const nextFormatted = formatChapterContent(target.title, text, {
          chineseTypography,
          bookName: current.book.title,
        });
        const nextDisplay = applyReplaceRulesToFormatted(
          nextFormatted,
          replaceRules,
          replaceDisabledIds ?? [],
        ).formatted;
        const paragraphs = buildTtsParagraphs(nextDisplay);

        speechPageModeRef.current = false;
        clearSpeechLayout();
        setChapterContent({ chapterId: target.id, text, error: null });
        setWebStartPage(0);
        setWebStartRatio(0);
        setScrollAtTop(true);
        scrollRatioRef.current = 0;
        scrollPercentRef.current = 0;
        setScrollPercent(0);
        // 朗读自动续读换章时中止仍在运行的图片点击脚本
        abortImageAction();
        chapterIndexRef.current = targetIndex;
        setChapterIndex(targetIndex);

        void saveReadingProgress({
          bookId: latest.book.id,
          chapterId: target.id,
          chapterTitle: target.title,
          chapterIndex: targetIndex,
          totalChapters: latest.chapters.length,
          pendingCatalog: latest.pendingCatalog,
          pendingChapter: target,
          paragraphIndex: 0,
          scrollRatio: 0,
          readingSeconds: takeReadingSeconds(false),
        }).catch(() => undefined);

        if (paragraphs.length > 0) {
          if (readAloudByPageRef.current && isPagedRef.current) {
            const layout = await waitForSpeechLayout();

            // 等排版期间用户又换了章，放弃这次续读
            if (
              !valid() ||
              !resolveChapterSwitch(
                latest,
                sessionRef.current,
                targetIndex,
                chapterIndexRef.current,
              )
            ) {
              return null;
            }

            const firstPage = buildSpeechPageQueue(paragraphs, layout?.pageStarts ?? [], 0);

            if (firstPage) {
              speechPageModeRef.current = true;
              speechPageIndexRef.current = firstPage.pageIndex;

              if (firstPage.pageIndex !== 0) {
                webReaderRef.current?.goToPage(firstPage.pageIndex);
              }

              return firstPage.paragraphs;
            }
          }

          speechPageModeRef.current = false;
          skipSpeechLocateRef.current = true;
          return paragraphs;
        }

        // 空章（只有图片或分隔线）继续往后找
        baselineIndex = nextIndex;
        nextIndex += 1;
      }

      return null;
    },
    [
      abortImageAction,
      chineseTypography,
      clearSpeechLayout,
      applyChapterUpdateToSession,
      replaceDisabledIds,
      replaceRules,
      takeReadingSeconds,
      ttsParagraphs,
      waitForSpeechLayout,
    ],
  );

  const httpTtsConfig =
    httpTtsEngines.find((item) => item.id === httpTtsEngineId) ?? httpTtsEngines[0];
  const needsEngineSetup =
    (speechEngine === 'http' && !httpTtsConfig?.url.trim()) ||
    (speechEngine === 'mimo' && mimoKey.status !== 'saved');

  const openTtsPanel = useCallback((page: TtsPage = 'main') => {
    setTtsPage(page);
    setTtsOpen(true);
  }, []);

  const tts = useReaderTts(speechRate, {
    paragraphs: ttsParagraphs,
    switching: manualTtsSwitching,
    engine: speechEngine,
    preloadCount,
    voiceId: speechVoiceId,
    edgeVoiceId,
    mimoVoiceId,
    mimoKeyRevision: mimoKey.revision,
    httpTts: httpTtsConfig,
    onParagraph: handleTtsParagraph,
    onQueueEnd: handleTtsQueueEnd,
    onError: (message) => {
      Alert.alert('朗读不可用', message, [
        { text: '取消', style: 'cancel' },
        { text: '切换引擎', onPress: () => openTtsPanel('voice') },
        ...(speechEngine === 'system' ? [] : [{ text: '重试', onPress: () => resumeSpeech() }]),
      ]);
    },
  });
  const {
    switching: ttsSwitching,
    start: startSpeech,
    stop: stopSpeechRaw,
    pause: pauseSpeech,
    resume: resumeSpeech,
    next: nextSpeech,
    previous: previousSpeech,
    restart: restartSpeech,
    current: currentSpeechParagraph,
  } = tts;

  const playerVisible = ttsFullscreenOpen && (tts.active || ttsSwitching);
  // 封面缩放使用独立的返回手势。全屏听书时交给下方的 gestureEnabled 完全禁用。
  usePreventZoomTransitionDismissal(
    playerVisible
      ? undefined
      : { unstable_dismissalBoundsRect: { maxX: READER_BACK_GESTURE_WIDTH } },
  );
  const screenOptions = useMemo(
    () => ({
      autoHideHomeIndicator: homeIndicatorHidden,
      // 播放页内左右滑动切换封面和原文，避免从屏幕边缘滑动时退出整个阅读器。
      gestureEnabled: !playerVisible,
      ...(isExpoGo
        ? {}
        : {
            statusBarHidden,
            statusBarAnimation: 'fade' as const,
          }),
    }),
    [homeIndicatorHidden, playerVisible, statusBarHidden],
  );

  /** 作废尚未执行的切章续读意图 */
  const invalidatePendingChapterSpeech = useCallback(() => {
    speechEpochRef.current += 1;
    pendingChapterSpeechRef.current = null;
    setManualTtsSwitching(false);
  }, []);

  /** 用户停止朗读时一并作废等待中的切章续读并收起全屏听书 */
  const stopSpeech = useCallback(() => {
    invalidatePendingChapterSpeech();
    setTtsFullscreenOpen(false);
    stopSpeechRaw();
  }, [invalidatePendingChapterSpeech, stopSpeechRaw]);

  const chapterAudioPlaying = chapterAudio.playing;
  const chapterAudioToggle = chapterAudio.toggle;

  /** 开始章节音频前先停止朗读：避免章节音频与朗读同时出声 */
  const handleChapterAudioToggle = useCallback(() => {
    if (!chapterAudioPlaying) {
      stopSpeech();
    }

    chapterAudioToggle();
  }, [chapterAudioPlaying, chapterAudioToggle, stopSpeech]);

  /** 视频开始播放（手动播放或自动播放）时停止朗读并暂停章节音频：避免朗读、音频、视频同时出声 */
  const handleVideoPlayStart = useCallback(() => {
    if (tts.active) {
      stopSpeech();
    }

    if (chapterAudioPlaying) {
      chapterAudioToggle();
    }
  }, [chapterAudioPlaying, chapterAudioToggle, stopSpeech, tts.active]);

  // 朗读和独立试听都要避开章节音频与视频，暂停保留进度。
  const speechInUse = tts.active || tts.voicePreview.preview !== null;
  useEffect(() => {
    if (!speechInUse) {
      return;
    }

    if (chapterAudioPlaying) {
      chapterAudioToggle();
    }

    videoPlayerRef.current?.pause();
  }, [chapterAudioPlaying, chapterAudioToggle, speechInUse]);

  const activeBgmTrack = bgmTracks.find((track) => track.id === bgmTrackId) ?? bgmTracks[0] ?? null;
  const handleBgmError = useCallback((message: string) => {
    Alert.alert('背景音乐不可用', message);
  }, []);

  // 朗读背景音乐：独立音轨，随朗读开始、暂停与停止
  useReaderBgm({
    enabled: bgmEnabled,
    uri: activeBgmTrack?.uri ?? '',
    volume: bgmVolume,
    active: tts.active,
    speaking: tts.active && !tts.paused,
    onError: handleBgmError,
  });

  // MiMo 的语速直接由播放器更新，其他引擎需要重读当前段。
  const lastSpeechRateRef = useRef(speechRate);

  useEffect(() => {
    const previousRate = lastSpeechRateRef.current;
    lastSpeechRateRef.current = speechRate;

    if (previousRate === speechRate || !tts.active || speechEngine === 'mimo') {
      return;
    }

    void restartSpeech();
  }, [restartSpeech, speechEngine, speechRate, tts.active]);

  // 同一 HTTP 接口也可能被原地编辑，恢复时不能继续播放旧接口的缓存音频。
  const voiceKey = {
    system: `system:${speechVoiceId}`,
    edge: `edge:${edgeVoiceId}`,
    mimo: `mimo:${mimoKey.revision}:${mimoVoiceId}`,
    http: httpTtsConfig,
  }[speechEngine];
  const lastSpeechVoiceKeyRef = useRef(voiceKey);

  useEffect(() => {
    const previousKey = lastSpeechVoiceKeyRef.current;
    lastSpeechVoiceKeyRef.current = voiceKey;

    if (previousKey === voiceKey || !tts.active) {
      return;
    }

    void restartSpeech();
  }, [voiceKey, restartSpeech, tts.active]);

  // 停止朗读后清掉 Web 正文里的高亮
  useEffect(() => {
    if (tts.active) {
      return;
    }

    skipSpeechLocateRef.current = false;
    webReaderRef.current?.clearTtsHighlight();
  }, [tts.active]);

  // 音量键翻页：仅在阅读页聚焦、应用前台、设置开启且未朗读时监听；只含原生模块的 iOS 安装包可用
  const volumeKeyBlocked =
    settingsOpen ||
    catalogOpen ||
    catalogMenuOpen ||
    replacePanelOpen ||
    searchOpen ||
    dictSheetOpen ||
    ttsOpen ||
    playerVisible ||
    reviewState !== null ||
    viewerImage !== null ||
    extrasOpen ||
    editorTarget !== null ||
    highlightEditor !== null;

  useFocusEffect(
    useCallback(() => {
      if (
        !volumeKeyPage ||
        !isVolumeKeyPagingSupported ||
        !appActive ||
        tts.active ||
        volumeKeyBlocked
      ) {
        return;
      }

      const subscription = subscribeVolumeKeyPaging((direction) => {
        webReaderRef.current?.flipPage(direction);
      });

      void startVolumeKeyPaging();

      return () => {
        subscription?.remove();
        void stopVolumeKeyPaging();
      };
    }, [appActive, tts.active, volumeKeyBlocked, volumeKeyPage]),
  );

  const goToChapter = useCallback(
    async (index: number, targetPage?: number | 'last', fromBoundary = false): Promise<boolean> => {
      if (!isSceneFocusedRef.current || pendingSourceSwitchRef.current) return false;
      const current = sessionRef.current;

      if (!current || current.chapters.length === 0) {
        // 无法切章：作废音频续章意图，避免残留到之后的手动切章
        setAudioAutoPlay(false);
        return false;
      }

      const next = clamp(index, 0, current.chapters.length - 1);
      const chapter = current.chapters[next];

      setCatalogOpen(false);
      setChapterSearch(null);
      setSelection(null);
      setVideoFullscreen(false);

      if (next === chapterIndexRef.current) {
        // 目标就是当前章：本次不需要自动播放，复位音频续章意图
        setAudioAutoPlay(false);

        if (modeRef.current === 'scroll') {
          webReaderRef.current?.goToParagraph(0);
          scrollRatioRef.current = 0;
          scrollPercentRef.current = 0;
          setScrollPercent(0);
        } else if (typeof targetPage === 'number') {
          webReaderRef.current?.goToPage(targetPage);
        }
        return false;
      }

      if (!chapter) {
        setAudioAutoPlay(false);
        return false;
      }

      // 预加载期间重复触发（连续滑动、连点目录）直接忽略；同时作废本次自动播放意图
      if (chapterLoadingRef.current) {
        setAudioAutoPlay(false);
        return false;
      }

      // 确认要切换章节后，中止旧章节仍在运行的图片点击脚本
      abortImageAction();
      const request = Symbol();
      chapterLoadingRef.current = request;
      // 保留播放页和暂停意图，正文载入后再用新章队列替换。
      const speechState = tts.active ? (tts.paused ? 'paused' : 'playing') : null;
      setManualTtsSwitching(Boolean(speechState));
      stopSpeechRaw();
      pendingChapterSpeechRef.current = null;
      speechEpochRef.current += 1;
      const speechEpoch = speechEpochRef.current;
      speechPageModeRef.current = false;
      const origin = chapterIndexRef.current;
      const resolveTarget = () => {
        if (
          chapterLoadingRef.current !== request ||
          pendingSourceSwitchRef.current ||
          !isCurrentChapterTheme(current.chapterThemeFingerprint)
        ) {
          return;
        }
        return resolveChapterSwitch(
          current,
          sessionRef.current,
          origin,
          chapterIndexRef.current,
          next,
        );
      };

      // 先在旧章节仍显示时取回新章节正文，正文与章节序号一起更新，
      // 避免切章时先卸载正文再重新排版造成的闪屏
      let text: string | null = null;
      let error: string | null = null;

      try {
        const cached = chapterCacheRef.current.get(chapter.id);
        text =
          cached == null
            ? await loadChapterContent({
                book: current.book,
                chapter,
                pendingCatalog: current.pendingCatalog,
                isCurrent: () => !!resolveTarget(),
                onChapterUpdate: (patch) => {
                  const target = resolveTarget();
                  if (target) applyChapterUpdateToSession(target.id, patch);
                },
                onSourceAction: (action) => {
                  const target = resolveTarget();
                  if (target) dispatchReaderSourceActionRef.current(action, target.id);
                },
              })
            : cached;
        error = text === null ? '本章正文尚未缓存' : null;
      } catch (loadError) {
        error = getErrorMessage(loadError);
      }

      const target = resolveTarget();
      const latest = sessionRef.current;
      if (chapterLoadingRef.current === request) chapterLoadingRef.current = null;
      if (!target || !latest) {
        if (speechEpochRef.current === speechEpoch) setManualTtsSwitching(false);
        return false;
      }
      const playbackFallback =
        text === null && (isAudioBook || isVideoBook) ? chapterPlaybackFallback(chapter) : null;
      if (text === null && speechEpochRef.current === speechEpoch) setManualTtsSwitching(false);
      if (fromBoundary && text === null && !playbackFallback) {
        Alert.alert('无法切换章节', error ?? '请稍后重试');
        return false;
      }
      if (text !== null) {
        chapterCacheRef.current.set(target.id, latest.chapterThemeFingerprint ? undefined : text);
      }
      // 刚进入阅读器的章节可能还不在预读缓存中，保留它以便立刻反向翻回。
      if (
        !current.chapterThemeFingerprint &&
        activeContent?.text != null &&
        activeContent.chapterId === current.chapters[origin]?.id
      ) {
        const previous = latest.chapters[chapterIndexRef.current];
        if (previous) chapterCacheRef.current.set(previous.id, activeContent.text);
      }
      clearSpeechLayout();
      setChapterContent({ chapterId: target.id, text, error });

      if (text === null && !playbackFallback) {
        setVideoAutoPlay(false);
      }

      pendingChapterSpeechRef.current =
        speechEpochRef.current === speechEpoch && text !== null ? speechState : null;
      // 滚动模式用比例定位：下一章从章首开始，上一章停在章末
      setWebStartPage(
        targetPage === 'last' ? 'last' : typeof targetPage === 'number' ? targetPage : 0,
      );
      setWebStartRatio(targetPage === 'last' ? 1 : 0);
      setScrollAtTop(targetPage !== 'last');
      scrollRatioRef.current = targetPage === 'last' ? 1 : 0;
      const nextScrollPercent = targetPage === 'last' ? 100 : 0;
      scrollPercentRef.current = nextScrollPercent;
      setScrollPercent(nextScrollPercent);
      const targetIndex = current.pendingCatalog ? target.index : next;
      chapterIndexRef.current = targetIndex;
      setChapterIndex(targetIndex);

      void saveReadingProgress({
        bookId: latest.book.id,
        chapterId: target.id,
        chapterTitle: target.title,
        chapterIndex: targetIndex,
        totalChapters: latest.chapters.length,
        pendingCatalog: latest.pendingCatalog,
        pendingChapter: target,
        paragraphIndex: 0,
        scrollRatio: targetPage === 'last' ? 1 : 0,
        readingSeconds: takeReadingSeconds(false),
      }).catch(() => undefined);
      return true;
    },
    [
      abortImageAction,
      activeContent,
      applyChapterUpdateToSession,
      isAudioBook,
      isVideoBook,
      stopSpeechRaw,
      clearSpeechLayout,
      setCatalogOpen,
      setChapterContent,
      setChapterIndex,
      setWebStartPage,
      setWebStartRatio,
      setScrollPercent,
      takeReadingSeconds,
      tts.active,
      tts.paused,
    ],
  );

  /** 阅读页内换源：先落盘当前进度，换源完成后按章节序号迁移 */
  const openSwitchSource = async () => {
    if (!bookId || !isSceneFocusedRef.current || pendingSourceSwitchRef.current) return;

    webReaderRef.current?.stopAutoScroll();
    stopSpeech();
    const saved = persistReadingProgress(true);
    setSourceSwitchPhase('opening');
    setCatalogOpen(false);
    await saved;
    if (!isSceneFocusedRef.current || pendingSourceSwitchRef.current !== 'opening') return;
    router.push({ pathname: '/book/switch-source', params: { bookId, from: 'reader' } });
  };

  /** 滚动模式：Web 回传的进度与视口顶部段落 */
  const handleWebScroll = useCallback((info: WebScrollInfo) => {
    scrollRatioRef.current = info.ratio;
    // 长章滚动后进度仍可能四舍五入为 0%，页眉按实际位置切换。
    setScrollAtTop(info.atTop);

    if (info.startBlock >= 0) {
      scrollStartBlockRef.current = info.startBlock;
    }

    // 进度条要跟着滚动平滑推进，按 1% 粒度更新即可
    const percent = Math.min(100, Math.round(info.ratio * 100));

    if (percent !== scrollPercentRef.current) {
      scrollPercentRef.current = percent;
      setScrollPercent(percent);
    }
  }, []);

  useEffect(() => {
    autoReadingRef.current = autoReading;
    autoReadActiveRef.current = autoReadActive;
  }, [autoReadActive, autoReading]);

  const triggerPageTurnFeedback = useCallback(() => {
    playPageTurnFeedback({ vibration: pageTurnVibration, sound: pageTurnSound });
  }, [pageTurnSound, pageTurnVibration]);

  const handleWebLayout = useCallback(
    (info: ReaderLayoutInfo) => {
      const nextStarts = info.pageStarts;
      const startsChanged =
        nextStarts !== undefined &&
        !samePageStarts(speechLayoutRef.current?.pageStarts ?? [], nextStarts);

      if (nextStarts !== undefined || !isPaged) {
        speechLayoutRef.current = info;
        const waiters = speechLayoutWaitersRef.current;
        speechLayoutWaitersRef.current = [];
        waiters.forEach((resolve) => resolve(info));
      }

      setWebLayout((previous) => ({
        ...info,
        pageStarts: info.pageStarts ?? previous.pageStarts,
      }));
      setPageIndex(info.page);
      pageIndexRef.current = info.page;
      totalPagesRef.current = info.total;

      // 用户手动翻页时清除点击命中留下的高亮，并停止自动阅读
      if (info.user) {
        triggerPageTurnFeedback();
        setAutoReadState('off');
        webReaderRef.current?.clearSearch();
        setChapterSearch(null);
      }

      // 非用户翻页的排版变化（字号、行距、横竖屏等）：按新页首重新定位当前页并重建剩余队列
      if (startsChanged && !info.user && nextStarts && tts.active) {
        if (readAloudByPageRef.current && isPagedRef.current && speechPageModeRef.current) {
          const current = currentSpeechParagraph;

          if (current && typeof current.blockIndex === 'number') {
            const built = buildSpeechPageQueueFromPosition(
              ttsParagraphs,
              nextStarts,
              current.blockIndex,
              current.startOffset ?? 0,
            );

            if (built) {
              speechPageModeRef.current = true;
              speechPageIndexRef.current = built.pageIndex;
              skipSpeechLocateRef.current = false;
              void startSpeech(built.paragraphs, 0, tts.paused);
              return;
            }
          }
        }
      }

      if (!info.user || !tts.active) {
        return;
      }

      // 按页朗读：手动翻页后从新页页首开始读，读完继续自动翻页
      if (readAloudByPageRef.current && isPaged) {
        const built = buildSpeechPageQueue(
          ttsParagraphs,
          speechLayoutRef.current?.pageStarts ?? [],
          pageIndexRef.current,
        );

        if (built) {
          speechPageModeRef.current = true;
          speechPageIndexRef.current = built.pageIndex;
          skipSpeechLocateRef.current = false;
          void startSpeech(built.paragraphs, 0, tts.paused);
          return;
        }
      }

      speechPageModeRef.current = false;
      // 用户手动翻页：从新页顶部的剩余内容开始读，而不是继续上一页
      const queue = buildSpeechQueue(info.startBlock, info.startOffset);

      if (!queue) {
        return;
      }

      if (queue.length === 0) {
        stopSpeech();
        return;
      }

      void startSpeech(queue, 0, tts.paused);
    },
    [
      buildSpeechQueue,
      currentSpeechParagraph,
      isPaged,
      startSpeech,
      stopSpeech,
      triggerPageTurnFeedback,
      tts.active,
      tts.paused,
      ttsParagraphs,
    ],
  );

  /** 滚动模式用户翻屏：停自动阅读、清搜索，朗读中从新视口顶部重排队列 */
  const handleWebUserTurn = useCallback(
    (info: WebUserTurnInfo) => {
      triggerPageTurnFeedback();
      setAutoReadState('off');
      webReaderRef.current?.clearSearch();
      setChapterSearch(null);

      if (info.startBlock < 0) {
        return;
      }

      scrollStartBlockRef.current = info.startBlock;

      if (!tts.active) {
        return;
      }

      speechPageModeRef.current = false;
      const queue = buildSpeechQueue(info.startBlock, info.startOffset);

      if (!queue) {
        return;
      }

      if (queue.length === 0) {
        stopSpeech();
        return;
      }

      void startSpeech(queue, 0, tts.paused);
    },
    [buildSpeechQueue, startSpeech, stopSpeech, triggerPageTurnFeedback, tts.active, tts.paused],
  );

  /** 页脚进度条拖动结束：分页按页数、滚动按章内比例定位 */
  const handleSeekProgress = useCallback(
    (target: number) => {
      const value = clamp(target, 0, 1);

      webReaderRef.current?.clearSearch();
      setChapterSearch(null);
      setAutoReadState('off');

      if (modeRef.current === 'scroll') {
        webReaderRef.current?.goToRatio(value);
        return;
      }

      if (webLayout.total <= 1) {
        return;
      }

      webReaderRef.current?.goToPage(Math.round(value * (webLayout.total - 1)));
    },
    [webLayout.total],
  );

  const handleWebBoundary = useCallback(
    async (direction: 1 | -1) => {
      if (
        !isSceneFocusedRef.current ||
        pendingSourceSwitchRef.current ||
        catalogOpenRef.current ||
        chapterLoadingRef.current ||
        chapterIndex !== chapterIndexRef.current
      ) {
        return false;
      }

      const next = chapterIndex + direction;
      if (!sessionRef.current?.chapters[next]) {
        if (direction === 1) setAutoReadState('off');
        return false;
      }

      const changed = await goToChapter(next, direction === 1 ? 0 : 'last', true);
      if (changed && !autoReadingRef.current) triggerPageTurnFeedback();
      return changed;
    },
    [chapterIndex, goToChapter, triggerPageTurnFeedback],
  );

  const handleToggleBookmark = useCallback(async () => {
    if (!session || !currentChapter || bookmarkBusy) {
      return;
    }
    // 自定义点击区域也能添加书签，不能只禁用工具栏按钮。
    if (session.pendingCatalog) {
      Alert.alert('目录尚未加载完成', '目录加载完成后即可使用书签。');
      return;
    }

    setBookmarkBusy(true);

    try {
      if (currentBookmark) {
        await removeBookmark(currentBookmark.id);
        setBookmarkState((previous) => ({
          bookId,
          items: (previous?.bookId === bookId ? previous.items : []).filter(
            (item) => item.id !== currentBookmark.id,
          ),
        }));
      } else {
        const excerpt = contentText
          ? contentText
              .replace(/\{\{[^}]*\}\}/g, ' ')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 60) || null
          : null;
        const created = await addChapterBookmark({
          bookId,
          chapterId: currentChapter.id,
          chapterIndex,
          excerpt,
        });

        setBookmarkState((previous) => {
          const base = previous?.bookId === bookId ? previous.items : [];
          const merged = base.some((item) => item.id === created.id) ? base : [...base, created];

          return {
            bookId,
            items: [...merged].sort(
              (left, right) =>
                left.chapterIndex - right.chapterIndex || left.createdAt - right.createdAt,
            ),
          };
        });
      }
    } catch (bookmarkError) {
      Alert.alert('书签操作失败', getErrorMessage(bookmarkError));
    } finally {
      setBookmarkBusy(false);
    }
  }, [bookId, bookmarkBusy, chapterIndex, contentText, currentBookmark, currentChapter, session]);

  const handleToggleFavorite = useCallback(async () => {
    if (!session || favoriteBusy) {
      return;
    }

    const next = !isFavorite;
    setFavoriteBusy(true);
    setFavoriteState({ bookId, value: next });

    try {
      await setBookFavorite(bookId, next);
    } catch (favoriteError) {
      setFavoriteState({ bookId, value: !next });
      Alert.alert('收藏操作失败', getErrorMessage(favoriteError));
    } finally {
      setFavoriteBusy(false);
    }
  }, [bookId, favoriteBusy, isFavorite, session]);

  const handleRemoveBookmark = useCallback(
    async (bookmark: Bookmark) => {
      try {
        await removeBookmark(bookmark.id);
        setBookmarkState((previous) => ({
          bookId,
          items: (previous?.bookId === bookId ? previous.items : []).filter(
            (item) => item.id !== bookmark.id,
          ),
        }));
      } catch (bookmarkError) {
        Alert.alert('删除书签失败', getErrorMessage(bookmarkError));
      }
    },
    [bookId],
  );

  /** 编辑面板保存后同步本书书签列表 */
  const handleBookmarkSaved = useCallback(
    (updated: Bookmark) => {
      setBookmarkState((previous) => {
        const base = previous?.bookId === bookId ? previous.items : [];
        const exists = base.some((item) => item.id === updated.id);
        const merged = exists
          ? base.map((item) => (item.id === updated.id ? updated : item))
          : [...base, updated];

        return {
          bookId,
          items: [...merged].sort(
            (left, right) =>
              left.chapterIndex - right.chapterIndex || left.createdAt - right.createdAt,
          ),
        };
      });
      setEditingBookmark(null);
    },
    [bookId],
  );

  /** 编辑面板删除后同步本书书签列表 */
  const handleBookmarkDeleted = useCallback(
    (bookmark: Bookmark) => {
      setBookmarkState((previous) => ({
        bookId,
        items: (previous?.bookId === bookId ? previous.items : []).filter(
          (item) => item.id !== bookmark.id,
        ),
      }));
      setEditingBookmark(null);
    },
    [bookId],
  );

  const goBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace('/(tabs)/bookshelf');
  }, [router]);

  // 目录还在加载或加载失败时也要拦截返回。若摘要已合并到书架，改用实际书籍状态。
  const temporary = session ? !!session.book.isTemporary : openingTemporary;
  usePreventRemove(temporary && finishedTemporaryId !== bookId, ({ repeat }) => {
    if (temporaryLeaveRef.current) return;
    temporaryLeaveRef.current = 'prompt';
    setCatalogOpen(false);
    stopSpeech();
    setAutoReadState('off');

    const finish = async (choice: 'keep' | 'discard') => {
      if (temporaryLeaveRef.current !== 'prompt') return;
      temporaryLeaveRef.current = choice;
      try {
        if (choice === 'keep') {
          await promoteTemporaryBook(bookId);
        } else {
          await discardTemporaryBooks({ bookId });
        }
      } catch (error) {
        temporaryLeaveRef.current = null;
        Alert.alert(choice === 'keep' ? '加入书架失败' : '退出阅读失败', getErrorMessage(error));
        return;
      }

      setFinishedTemporaryId(bookId);
      repeat();
    };

    Alert.alert('加入书架', '这本书尚未加入书架。加入后才能保留阅读进度和缓存。', [
      {
        text: '继续阅读',
        style: 'cancel',
        onPress: () => {
          temporaryLeaveRef.current = null;
        },
      },
      { text: '暂不加入', onPress: () => void finish('discard') },
      { text: '加入书架', onPress: () => void finish('keep') },
    ]);
  });

  const reloadContent = useCallback(() => {
    setChapterContent(null);
    setContentToken((token) => token + 1);
  }, []);

  /**
   * 重新加载当前章节正文。
   *
   * 在线书籍跳过本地缓存重新向书源请求并覆盖缓存，本地书籍则重新注入已有正文；
   * 两种情况下都尽量保持当前阅读位置。
   */
  const refreshChapter = useCallback(
    async (requestActive: () => boolean = () => true) => {
      const current = sessionRef.current;
      const chapter = current?.chapters[chapterIndexRef.current];

      if (!current || !chapter || chapterLoadingRef.current) {
        return;
      }
      const isCurrent = () =>
        requestActive() &&
        !pendingSourceSwitchRef.current &&
        sessionRef.current?.book.sourceId === current.book.sourceId &&
        chapterStillMatches(current, sessionRef.current, chapter) &&
        isCurrentChapterTheme(current.chapterThemeFingerprint);

      try {
        if (
          current.book.format === 'online' &&
          (await isChapterContentEdited(chapter.id)) &&
          isCurrent()
        ) {
          Alert.alert(
            '本章已编辑',
            '当前章节正文经过手动编辑，刷新不会覆盖。如需恢复原文，请从目录右上角菜单打开「编辑正文」后选择「恢复原文」。',
          );
          return;
        }
      } catch {
        // 读取编辑状态失败时继续按原有流程刷新
      }

      if (!isCurrent() || chapterLoadingRef.current) {
        return;
      }

      const restorePage = pageIndexRef.current;
      const restoreRatio = scrollRatioRef.current;

      chapterLoadingRef.current = 'refresh';
      setRefreshing(true);
      stopSpeech();

      try {
        const text = await loadChapterContent({
          book: current.book,
          chapter,
          pendingCatalog: current.pendingCatalog,
          forceRefresh: true,
          isCurrent,
          onChapterUpdate: (patch) => applyChapterUpdateToSession(chapter.id, patch),
          onSourceAction: (action) =>
            isCurrent() && dispatchReaderSourceActionRef.current(action, chapter.id),
        });

        if (!isCurrent()) {
          return;
        }
        if (text === null) {
          Alert.alert('重新加载失败', '书源没有返回本章正文');
          return;
        }

        chapterCacheRef.current.set(chapter.id, current.chapterThemeFingerprint ? undefined : text);

        if (isPaged) {
          setWebStartPage(restorePage);
          setWebStartRatio(0);
        } else {
          setWebStartPage(0);
          setWebStartRatio(restoreRatio);
        }

        setChapterContent({ chapterId: chapter.id, text, error: null });
        // 令牌变化会让 WebView 重新注入正文，旧排版状态随之失效
        setContentToken((token) => token + 1);
      } catch (error) {
        if (isCurrent()) {
          Alert.alert('重新加载失败', getErrorMessage(error));
        }
      } finally {
        chapterLoadingRef.current = null;
        setRefreshing(false);
      }
    },
    [applyChapterUpdateToSession, isPaged, stopSpeech],
  );

  /** 保存或恢复正文后重新注入 WebView，并尽量保持当前阅读位置 */
  const applyEditedContent = useCallback(
    (chapterId: string, text: string) => {
      chapterCacheRef.current.set(
        chapterId,
        sessionRef.current?.chapterThemeFingerprint ? undefined : text,
      );

      const currentChapterId = sessionRef.current?.chapters[chapterIndexRef.current]?.id ?? null;

      if (currentChapterId !== chapterId) {
        return;
      }

      const restorePage = pageIndexRef.current;
      const restoreRatio = scrollRatioRef.current;

      if (isPaged) {
        setWebStartPage(restorePage);
        setWebStartRatio(0);
      } else {
        setWebStartPage(0);
        setWebStartRatio(restoreRatio);
      }

      setChapterContent({ chapterId, text, error: null });
      setContentToken((token) => token + 1);
    },
    [isPaged],
  );

  /** 打开当前章节的正文编辑面板 */
  const openContentEditor = useCallback(async () => {
    const current = sessionRef.current;
    const chapter = current?.chapters[chapterIndexRef.current];

    if (!current || !chapter || !canEditChapterContent(current.book)) {
      return;
    }

    if (contentText === null || chapterContent?.chapterId !== chapter.id) {
      Alert.alert('暂无可编辑正文', '本章正文尚未加载完成，请稍后再试。');
      return;
    }

    setCatalogMenuOpen(false);
    setCatalogOpen(false);
    stopSpeech();
    setAutoReadState('off');

    let editedByUser = false;

    try {
      editedByUser = await isChapterContentEdited(chapter.id);
    } catch {
      editedByUser = false;
    }

    // 查询期间可能已切换章节，确认仍停留在打开面板时的章节
    const latest = sessionRef.current;
    const latestChapter = latest?.chapters[chapterIndexRef.current];

    if (!latest || !latestChapter || latestChapter.id !== chapter.id) {
      return;
    }

    setEditorTarget({
      chapterId: chapter.id,
      chapterTitle: chapter.title,
      content: contentText,
      editedByUser,
    });
  }, [chapterContent, contentText, setCatalogOpen, stopSpeech]);

  /** 保存正文编辑，写入章节缓存并打上编辑标记 */
  const handleEditorSave = useCallback(
    async (value: string) => {
      const target = editorTarget;
      const current = sessionRef.current;

      if (!target || !current || editorSaving || editorRestoring) {
        return;
      }

      const chapter = current.chapters.find((item) => item.id === target.chapterId);

      if (!chapter || !canEditChapterContent(current.book)) {
        setEditorTarget(null);
        Alert.alert('保存失败', '原章节已不存在，无法保存本次编辑。');
        return;
      }

      setEditorSaving(true);

      try {
        await saveChapterEdit(target.chapterId, value);
        applyEditedContent(target.chapterId, value);
        setEditorTarget(null);
      } catch (error) {
        Alert.alert('保存失败', getErrorMessage(error));
      } finally {
        setEditorSaving(false);
      }
    },
    [applyEditedContent, editorRestoring, editorSaving, editorTarget],
  );

  /** 恢复原文：在线书籍重新抓取，本地 TXT 重新从原文件解析 */
  const handleEditorRestore = useCallback(async () => {
    const target = editorTarget;
    const current = sessionRef.current;

    if (!target || !current || editorSaving || editorRestoring) {
      return;
    }

    const chapter = current.chapters.find((item) => item.id === target.chapterId);

    if (!chapter || !canEditChapterContent(current.book)) {
      setEditorTarget(null);
      Alert.alert('恢复原文失败', '原章节已不存在，无法恢复本章原文。');
      return;
    }

    setEditorRestoring(true);

    try {
      const text = await restoreChapterContent({
        book: current.book,
        chapter,
        onChapterUpdate: (patch) => applyChapterUpdateToSession(chapter.id, patch),
      });
      applyEditedContent(target.chapterId, text);
      setEditorTarget(null);
    } catch (error) {
      Alert.alert('恢复原文失败', getErrorMessage(error));
    } finally {
      setEditorRestoring(false);
    }
  }, [
    applyChapterUpdateToSession,
    applyEditedContent,
    editorRestoring,
    editorSaving,
    editorTarget,
  ]);

  /** 从数据库重新读取会话，刷新目录里的缓存状态 */
  const refreshSessionFromDatabase = useCallback(async () => {
    if (!bookId || pendingSourceSwitchRef.current || sessionRef.current?.pendingCatalog) {
      return;
    }

    const data = await loadReaderSession(bookId);
    if (
      pendingSourceSwitchRef.current ||
      data.book.sourceId !== sessionRef.current?.book.sourceId
    ) {
      return;
    }

    sessionRef.current = data;
    setSessionState({ bookId, data });
  }, [bookId]);

  const retryCatalogLoad = useCallback(() => {
    if (!bookId) return;
    setSessionError(null);
    setCatalogLoadError(null);
    setWaitingCatalog(null);
    setSessionToken((token) => token + 1);
  }, [bookId]);

  /** 两种刷新都抓取详情和目录，等目录成功落库后再处理本轮脚本动作。 */
  const handleRefreshCatalog = useCallback(
    async (mode: 'catalog' | 'info' = 'catalog', chapterId?: string | null) => {
      const current = sessionRef.current;
      const sourceId = current?.book.sourceId;
      if (
        !bookId ||
        !sourceId ||
        current.book.id !== bookId ||
        current.book.format !== 'online' ||
        catalogBusy ||
        cacheBusy ||
        catalogRefreshRef.current ||
        !isSceneFocusedRef.current ||
        pendingSourceSwitchRef.current ||
        current.pendingCatalog
      ) {
        return;
      }

      const token = Symbol();
      const startChapterId = chapterId ?? current.chapters[chapterIndexRef.current]?.id;
      const isCurrent = () =>
        catalogRefreshRef.current === token &&
        isSceneFocusedRef.current &&
        !pendingSourceSwitchRef.current &&
        sessionRef.current?.book.id === bookId &&
        sessionRef.current.book.sourceId === sourceId;
      const isSameChapter = () =>
        isCurrent() &&
        isAppActiveRef.current &&
        Boolean(startChapterId) &&
        sessionRef.current?.chapters[chapterIndexRef.current]?.id === startChapterId;

      catalogRefreshRef.current = token;
      setCatalogBusy(true);
      try {
        const result =
          mode === 'info' ? await refreshOnlineBook(bookId) : await refreshOnlineCatalog(bookId);
        if (!isCurrent()) {
          return;
        }

        // 同书共享在途任务，换源后即使书籍 ID 未变，也不能复用旧源的动作。
        const refreshed = await loadReaderSession(bookId);
        const origin = 'book' in result ? result.book : result;
        if (
          !isCurrent() ||
          origin.sourceId !== sourceId ||
          refreshed.book.sourceId !== sourceId ||
          refreshed.book.originUrl !== origin.originUrl
        ) {
          return;
        }
        const actions = result.actions ?? [];
        const data = await applyCatalogChapterUpdates(refreshed, actions, isCurrent);
        if (!isCurrent()) {
          return;
        }

        const currentId = sessionRef.current?.chapters[chapterIndexRef.current]?.id;
        sessionRef.current = data;
        setSessionState({ bookId, data });
        const nextIndex = currentId
          ? data.chapters.findIndex((chapter) => chapter.id === currentId)
          : -1;
        if (nextIndex >= 0 && nextIndex !== chapterIndexRef.current) {
          abortImageAction();
          chapterIndexRef.current = nextIndex;
          setChapterIndex(nextIndex);
        }

        if ('updatedCount' in result && isAppActiveRef.current) {
          const relocationNotice = formatRelocationNotice(result.relocation);
          Alert.alert(
            relocationNotice ? '目录未更新' : '目录已更新',
            relocationNotice ??
              `回填 ${result.updatedCount} 章的分卷、更新时间与标题，新增 ${result.addedCount} 章。`,
          );
        }

        for (const action of actions) {
          // 章节更新已经按地址写入，不能再次交给正文分发器回退到当前章。
          if (
            action.type === 'updateChapter' ||
            action.type === 'refreshBookInfo' ||
            action.type === 'refreshBookToc'
          ) {
            continue;
          }
          if (!isSameChapter()) {
            break;
          }
          if (action.type === 'refreshContent') {
            await refreshChapter(isSameChapter);
          } else {
            dispatchReaderSourceActionRef.current(action, startChapterId);
          }
        }
      } catch (error) {
        if (!isCurrent()) {
          return;
        }
        if (mode === 'info') {
          logger.warn('[reader] 书源 refreshBookInfo 刷新失败：', getErrorMessage(error));
        } else {
          Alert.alert('重新抓取目录失败', getErrorMessage(error));
        }
      } finally {
        if (catalogRefreshRef.current === token) {
          invalidateCatalogRefresh();
        }
      }
    },
    [abortImageAction, bookId, cacheBusy, catalogBusy, invalidateCatalogRefresh, refreshChapter],
  );

  /** 缺口 72：阅读页统一的宿主动作分发器（正文/目录脚本与图片点击脚本共用） */
  const dispatchReaderSourceAction = useCallback(
    (action: LegadoJsAction, chapterId?: string | null) => {
      const current = sessionRef.current;
      const sourceId = current?.book.format === 'online' ? (current.book.sourceId ?? null) : null;

      if (action.type === 'updateChapter') {
        const targetChapterId = chapterId ?? current?.chapters[chapterIndexRef.current]?.id ?? null;

        if (targetChapterId) {
          void handleChapterUpdateAction(targetChapterId, action.chapter);
        }

        return;
      }

      if (action.type === 'searchBook') {
        if (sourceId) {
          router.push({
            pathname: '/source/search/[id]',
            params: { id: sourceId, keyword: action.key },
          });
        }

        return;
      }

      if (action.type === 'reLoginView') {
        if (sourceId) {
          router.push({ pathname: '/source/login/[id]', params: { id: sourceId } });
        }

        return;
      }

      if (action.type === 'refreshExplore') {
        if (sourceId) {
          router.push({ pathname: '/source/explore/[id]', params: { id: sourceId } });
        }

        return;
      }

      if (
        action.type === 'refreshTocUrl' ||
        action.type === 'reGetBook' ||
        action.type === 'refreshBookToc'
      ) {
        void handleRefreshCatalog('catalog', chapterId);
        return;
      }

      if (action.type === 'refreshBookInfo') {
        void handleRefreshCatalog('info', chapterId);
        return;
      }

      if (action.type === 'refreshContent') {
        const currentChapterId = current?.chapters[chapterIndexRef.current]?.id ?? null;

        // 非当前章节（如朗读自动续读下一章）触发的刷新不能作用到正在阅读的章节
        if (chapterId && currentChapterId && chapterId !== currentChapterId) {
          return;
        }

        void refreshChapter();
        return;
      }

      if (action.type === 'openVideoPlayer') {
        const videoUrl = action.url.trim();

        logger.info('[reader] 书源请求打开视频播放器', {
          url: action.url,
          title: action.title,
          isFloat: action.isFloat,
        });

        if (sourceId) {
          void appendSourceDebugLog({
            sourceId,
            level: videoUrl ? 'info' : 'warn',
            message: videoUrl
              ? action.isFloat
                ? '书源请求打开视频小窗播放'
                : '书源请求打开内置视频播放器'
              : '书源请求打开视频播放器，但没有给出视频地址',
            detail: [action.title, videoUrl].filter(Boolean).join('\n'),
          }).catch(() => undefined);
        }

        // 没有地址时无法播放，给出提示（保留书源日志轨迹，避免静默失败）
        if (!videoUrl) {
          Alert.alert('无法播放视频', '书源没有给出视频地址。');
          return;
        }

        // 内置播放器浮层打开 action.url：isFloat 为小窗，其余为全屏覆盖层；浮层内保留浏览器打开兜底
        // 浮层使用 autoPlay，打开前先停掉朗读并暂停章节音频（保留进度），避免与视频两路同时出声
        if (tts.active) {
          stopSpeech();
        }

        if (chapterAudioPlaying) {
          chapterAudioToggle();
        }

        setVideoOverlay({ url: videoUrl, title: action.title, isFloat: action.isFloat });
        return;
      }
    },
    [
      handleChapterUpdateAction,
      handleRefreshCatalog,
      refreshChapter,
      router,
      stopSpeech,
      tts.active,
      chapterAudioPlaying,
      chapterAudioToggle,
    ],
  );

  useEffect(() => {
    dispatchReaderSourceActionRef.current = dispatchReaderSourceAction;
  }, [dispatchReaderSourceAction]);

  /** 缺口 71：购买/解锁动作（payAction 返回 true 时刷新本章正文） */
  const runPayAction = useCallback(async () => {
    const current = sessionRef.current;
    const chapter = current?.chapters[chapterIndexRef.current];

    if (!current || !chapter || current.book.format !== 'online' || !current.book.sourceId) {
      return;
    }

    try {
      let refreshRequested = false;
      const result = await runSourcePayAction({
        sourceId: current.book.sourceId,
        book: current.book,
        chapter,
        hooks: {
          onSourceAction: (action) => {
            if (action.type === 'refreshContent') {
              refreshRequested = true;
            }
            dispatchReaderSourceActionRef.current(action, chapter.id);
          },
        },
      });

      if (!result.hasPayAction) {
        Alert.alert('无法购买', result.message || '书源没有配置购买操作');
        return;
      }

      if (result.url) {
        void Linking.openURL(result.url).catch((openError) => {
          Alert.alert('打开失败', getErrorMessage(openError));
        });
        return;
      }

      if (
        result.success &&
        sessionRef.current?.chapters[chapterIndexRef.current]?.id === chapter.id
      ) {
        Alert.alert('购买成功', '已解锁本章，将重新加载正文。');
        if (!refreshRequested) {
          await refreshChapter();
        }
      }
    } catch (error) {
      Alert.alert('购买操作失败', getErrorMessage(error));
    }
  }, [refreshChapter]);

  const handlePayAction = useCallback(() => {
    const current = sessionRef.current;
    const chapter = current?.chapters[chapterIndexRef.current];

    if (!current || !chapter) {
      return;
    }

    Alert.alert('购买/解锁', chapter.title, [
      { text: '取消', style: 'cancel' },
      {
        text: '继续',
        onPress: () => {
          void runPayAction();
        },
      },
    ]);
  }, [runPayAction]);

  /** 缺口 71：书源自定义按钮；普通点击派发 clickCustomButton，长按派发 longClickCustomButton */
  const handleSourceCustomButton = useCallback(async (longPress: boolean) => {
    const current = sessionRef.current;
    const chapter = current?.chapters[chapterIndexRef.current];

    if (!current || !chapter || current.book.format !== 'online' || !current.book.sourceId) {
      return;
    }

    await dispatchSourceCallback({
      sourceId: current.book.sourceId,
      event: longPress
        ? SOURCE_CALLBACK_EVENTS.longClickCustomButton
        : SOURCE_CALLBACK_EVENTS.clickCustomButton,
      book: current.book,
      chapter,
      hooks: {
        onSourceAction: (action) => dispatchReaderSourceActionRef.current(action, chapter.id),
      },
    });
  }, []);

  /** 缺口 71：复制当前音频 / 视频播放地址前派发回调，返回 true 时跳过复制 */
  const handleCopyPlayUrl = useCallback(async () => {
    const current = sessionRef.current;
    const chapter = current?.chapters[chapterIndexRef.current];

    if (!current || !chapter || current.book.format !== 'online' || !current.book.sourceId) {
      return;
    }

    if (chapter.id !== currentChapter?.id) {
      return;
    }
    const url = (isAudioBook ? audioPlaybackUrl : videoPlaybackUrl) ?? '';

    if (!url.trim()) {
      Alert.alert('暂无播放地址');
      return;
    }

    const callback = await dispatchSourceCallback({
      sourceId: current.book.sourceId,
      event: SOURCE_CALLBACK_EVENTS.clickCopyPlayUrl,
      book: current.book,
      chapter,
      result: url,
      hooks: {
        onSourceAction: (action) => dispatchReaderSourceActionRef.current(action, chapter.id),
      },
    });

    if (
      !callback.proceed ||
      sessionRef.current?.chapters[chapterIndexRef.current]?.id !== chapter.id
    ) {
      return;
    }

    try {
      await Clipboard.setStringAsync(url);
      Alert.alert('已复制', '播放地址已复制到剪贴板。');
    } catch (error) {
      Alert.alert('复制失败', getErrorMessage(error));
    }
  }, [audioPlaybackUrl, currentChapter?.id, isAudioBook, videoPlaybackUrl]);

  /** 清除本书全部正文缓存，下次阅读时重新下载 */
  const handleClearContentCache = useCallback(async () => {
    if (!bookId || catalogBusy || cacheBusy || sessionRef.current?.pendingCatalog) {
      return;
    }

    setCatalogBusy(true);

    try {
      const result = await clearOnlineBookContent(bookId);

      if (result.skipped) {
        return;
      }

      chapterCacheRef.current.clear();
      await refreshSessionFromDatabase();

      Alert.alert(
        '缓存已清除',
        result.preservedCount > 0
          ? `共清除 ${result.removedCount} 章正文缓存，${result.preservedCount} 章手动编辑的正文已保留，下次阅读时重新下载未编辑章节。`
          : `共清除 ${result.removedCount} 章正文缓存，下次阅读时重新下载。`,
      );
    } catch (error) {
      Alert.alert('清除缓存失败', getErrorMessage(error));
    } finally {
      setCatalogBusy(false);
    }
  }, [bookId, catalogBusy, cacheBusy, refreshSessionFromDatabase]);

  /** 缓存本书全部未缓存章节 */
  const handleCacheAll = useCallback(async () => {
    if (!bookId || cacheBusy || catalogBusy || sessionRef.current?.pendingCatalog) {
      return;
    }

    setCacheBusy(true);
    setCacheProgress(null);

    try {
      const result = await cacheOnlineBookContent(bookId, {
        onProgress: (done, total) => {
          setCacheProgress(`${done} / ${total}`);
        },
      });

      await refreshSessionFromDatabase();

      Alert.alert(
        '缓存完成',
        result.canceled
          ? `已缓存 ${result.cached} 章，失败 ${result.failed} 章，任务被中断。`
          : `已缓存 ${result.cached} 章，失败 ${result.failed} 章。`,
      );
    } catch (error) {
      Alert.alert('缓存失败', getErrorMessage(error));
    } finally {
      setCacheBusy(false);
      setCacheProgress(null);
    }
  }, [bookId, cacheBusy, catalogBusy, refreshSessionFromDatabase]);

  /** 清除搜索高亮并重置本章搜索状态 */
  const clearSearchHighlight = useCallback(() => {
    webReaderRef.current?.clearSearch();
    setChapterSearch(null);
  }, []);

  const clearReaderHighlights = useCallback(() => {
    clearSearchHighlight();
    webReaderRef.current?.clearSelection();
    setSelection(null);
  }, [clearSearchHighlight]);

  const toggleChrome = useCallback(() => {
    setChromeMode((mode) => (mode === 'hidden' ? 'progress' : 'hidden'));
    clearReaderHighlights();
  }, [clearReaderHighlights]);

  /** 视频全屏切换：进入全屏时收起阅读页工具栏，退出后恢复可呼出状态 */
  const handleVideoFullscreenChange = useCallback((next: boolean) => {
    setVideoFullscreen(next);

    if (next) {
      setChromeMode('hidden');
    }
  }, []);

  /** 视频全屏期间忽略画面点击：避免在铺满的视频上呼出阅读页顶栏 / 底栏 */
  const handleVideoToggleChrome = useCallback(() => {
    if (videoFullscreen) {
      return;
    }

    toggleChrome();
  }, [toggleChrome, videoFullscreen]);

  /** 本章搜索交给 Web 正文：高亮命中段落并定位到段内偏移 */
  const runChapterSearch = useCallback((keyword: string) => {
    const text = keyword.trim();

    if (!text) {
      setChapterSearch(null);
      webReaderRef.current?.clearSearch();
      return;
    }

    webReaderRef.current?.search(text);
  }, []);

  /** 全书搜索只查已缓存正文，不主动向书源请求 */
  const runBookSearch = useCallback(
    async (keyword: string) => {
      const text = keyword.trim();
      const requestId = bookSearchRequestRef.current + 1;
      bookSearchRequestRef.current = requestId;

      if (!text) {
        setBookSearch(null);
        setSearchError(null);
        setBookSearching(false);
        return;
      }

      setBookSearching(true);
      setSearchError(null);

      try {
        const result = await searchCachedChapterContents(bookId, text);

        if (bookSearchRequestRef.current !== requestId) {
          return;
        }

        setBookSearch(result);
      } catch (error) {
        if (bookSearchRequestRef.current !== requestId) {
          return;
        }

        setBookSearch(null);
        setSearchError(getErrorMessage(error));
      } finally {
        if (bookSearchRequestRef.current === requestId) {
          setBookSearching(false);
        }
      }
    },
    [bookId],
  );

  // 打开搜索面板后按关键词防抖：已有同关键词结果时保留当前定位，避免重新打开面板又跳回第一处
  useEffect(() => {
    if (!searchOpen) {
      return;
    }

    const keyword = searchKeyword.trim();

    if (searchScope === 'chapter' && chapterSearch?.query === keyword) {
      return;
    }

    if (searchScope === 'book' && bookSearch?.keyword === keyword) {
      return;
    }

    const timer = setTimeout(
      () => {
        if (searchScope === 'chapter') {
          runChapterSearch(keyword);
          return;
        }

        void runBookSearch(keyword);
      },
      searchScope === 'chapter' ? 250 : 400,
    );

    return () => clearTimeout(timer);
  }, [
    bookSearch,
    chapterSearch,
    runBookSearch,
    runChapterSearch,
    searchKeyword,
    searchOpen,
    searchScope,
  ]);

  const handleWebSearch = useCallback((info: ReaderSearchInfo) => {
    setChapterSearch(info);
  }, []);

  /** 长按选中正文：选区出现时收起工具栏，避免操作条与工具栏重叠 */
  const handleWebSelection = useCallback((info: ReaderSelectionInfo | null) => {
    setSelection(info ? { ...info, mode: modeRef.current } : null);

    if (info) {
      setChromeMode('hidden');
    }
  }, []);

  /** 长按选区：从选区起点开始朗读 */
  const handleSpeakSelection = useCallback(() => {
    const target = selection;

    if (!target) {
      return;
    }

    const queue = buildSpeechQueue(target.startBlock, target.startOffset);

    webReaderRef.current?.clearSelection();
    setSelection(null);

    if (!queue || queue.length === 0) {
      return;
    }

    setChromeMode('progress');
    setAutoReadState('off');
    invalidatePendingChapterSpeech();
    setTtsFullscreenOpen(true);
    speechPageModeRef.current = false;
    void startSpeech(queue, 0);
  }, [buildSpeechQueue, invalidatePendingChapterSpeech, selection, startSpeech]);

  const handleCopySelection = useCallback(async () => {
    const target = selection;

    if (!target) {
      return;
    }

    try {
      await Clipboard.setStringAsync(target.text);
    } catch (error) {
      Alert.alert('复制失败', getErrorMessage(error));
      return;
    }

    webReaderRef.current?.clearSelection();
    setSelection(null);
  }, [selection]);

  const runDictQuery = useCallback(
    (rule: DictRule, keyword: string) => {
      const url = buildDictQueryUrl(rule.urlRule, keyword);

      if (!url) {
        return;
      }

      webReaderRef.current?.clearSelection();
      setSelection(null);
      setDictSheetOpen(false);
      router.push({
        pathname: '/dict-query',
        params: { url, title: rule.name || '词典', keyword },
      });
    },
    [router],
  );

  const handleDictSelection = useCallback(() => {
    const keyword = selection?.text.trim() ?? '';
    const first = enabledDictRules[0];

    if (!keyword || !first) {
      return;
    }

    if (enabledDictRules.length === 1) {
      runDictQuery(first, keyword);
      return;
    }

    setDictKeyword(keyword);
    setDictSheetOpen(true);
  }, [enabledDictRules, runDictQuery, selection]);

  /** 打开新建划线面板：颜色、样式与备注在面板中选择 */
  const handleOpenCreateHighlight = useCallback(() => {
    if (session?.pendingCatalog || !selection || !currentChapter || selection.parts.length === 0) {
      return;
    }

    setHighlightEditor({
      mode: 'create',
      surface: 'reader',
      selection,
      chapterId: currentChapter.id,
      chapterIndex,
      chapterTitle: currentChapter.title,
    });
  }, [chapterIndex, currentChapter, selection, session?.pendingCatalog]);

  /** 从选区命中的已有划线打开编辑面板，保留原始锚点避免改写定位 */
  const handleOpenSelectionHighlightEditor = useCallback(
    (highlight: ChapterHighlight) => {
      const original = highlights.find((item) => item.id === highlight.id) ?? highlight;
      setHighlightEditor({ mode: 'edit', surface: 'reader', highlight: original });
    },
    [highlights],
  );

  /** 从本书划线列表打开编辑面板 */
  const handleOpenCatalogHighlightEditor = useCallback((highlight: ChapterHighlight) => {
    setHighlightEditor({ mode: 'edit', surface: 'catalog', highlight });
  }, []);

  const handleHighlightEditorSave = useCallback(
    async (input: HighlightEditInput) => {
      const editor = highlightEditor;

      if (!editor) {
        return;
      }

      if (editor.mode === 'create') {
        const target = editor.selection;

        if (!editor.chapterId || target.parts.length === 0) {
          throw new Error('当前选区无法划线');
        }

        const created: ChapterHighlight[] = [];

        for (let index = 0; index < target.parts.length; index += 1) {
          const part = target.parts[index];
          const item = await addHighlight({
            bookId,
            chapterId: editor.chapterId,
            chapterIndex: editor.chapterIndex,
            blockIndex: part.block,
            startOffset: part.start,
            endOffset: part.end,
            text: part.text,
            color: input.color,
            style: input.style,
            note: index === 0 ? input.note : undefined,
          });

          created.push(item);
        }

        setHighlightState((previous) => {
          const merged = previous?.chapterId === editor.chapterId ? [...previous.items] : [];

          created.forEach((item) => {
            if (!merged.some((entry) => entry.id === item.id)) {
              merged.push(item);
            }
          });

          return { chapterId: editor.chapterId, items: merged };
        });
        setHighlightListState((previous) => {
          if (previous?.bookId !== bookId) {
            return previous;
          }

          const next = [...previous.items];

          created.forEach((item) => {
            const index = next.findIndex((entry) => entry.id === item.id);

            if (index >= 0) {
              next[index] = item;
            } else {
              next.push(item);
            }
          });

          return { bookId, items: next };
        });
        webReaderRef.current?.clearSelection();
        setSelection(null);
        setHighlightEditor(null);
        return;
      }

      const updated = await updateHighlight(editor.highlight, input);

      setHighlightListState((previous) =>
        previous?.bookId === bookId
          ? {
              bookId,
              items: previous.items.map((item) => (item.id === updated.id ? updated : item)),
            }
          : previous,
      );
      setHighlightState((previous) =>
        previous?.chapterId === updated.chapterId
          ? {
              chapterId: previous.chapterId,
              items: previous.items.map((item) => (item.id === updated.id ? updated : item)),
            }
          : previous,
      );
      setHighlightEditor(null);

      if (editor.surface === 'reader') {
        webReaderRef.current?.clearSelection();
        setSelection(null);
      }
    },
    [bookId, highlightEditor],
  );

  const handleHighlightEditorDelete = useCallback(async () => {
    const editor = highlightEditor;

    if (!editor || editor.mode !== 'edit') {
      return;
    }

    const target = editor.highlight;

    await removeHighlight(target.id);
    setHighlightListState((previous) =>
      previous?.bookId === bookId
        ? { bookId, items: previous.items.filter((item) => item.id !== target.id) }
        : previous,
    );
    setHighlightState((previous) =>
      previous?.chapterId === target.chapterId
        ? {
            chapterId: previous.chapterId,
            items: previous.items.filter((item) => item.id !== target.id),
          }
        : previous,
    );
    setHighlightEditor(null);

    if (editor.surface === 'reader') {
      webReaderRef.current?.clearSelection();
      setSelection(null);
    }
  }, [bookId, highlightEditor]);

  /** 跳到划线所在段落：同章直接定位，跨章等正文注入后再定位 */
  const handleSelectHighlight = useCallback(
    (highlight: ChapterHighlight) => {
      setCatalogOpen(false);
      setSelection(null);

      if (highlight.chapterIndex === chapterIndexRef.current) {
        const anchor =
          highlightResolution.resolvedById.get(highlight.id) ??
          resolveHighlightAnchor(displayFormatted?.blocks ?? [], highlight);

        if (anchor) {
          webReaderRef.current?.goToParagraph(anchor.blockIndex, anchor.startOffset);
        } else {
          showHighlightMissingAlert();
        }
        return;
      }

      pendingHighlightRef.current = {
        blockIndex: highlight.blockIndex,
        startOffset: highlight.startOffset,
        endOffset: highlight.endOffset,
        text: highlight.text,
      };
      void goToChapter(highlight.chapterIndex, 0);
    },
    [displayFormatted, goToChapter, highlightResolution, setCatalogOpen],
  );

  /** 在划线列表里删除一条，同时同步当前章的划线状态 */
  const handleRemoveHighlightFromList = useCallback(
    async (highlight: ChapterHighlight) => {
      try {
        await removeHighlight(highlight.id);
        setHighlightListState((previous) =>
          previous?.bookId === bookId
            ? { bookId, items: previous.items.filter((item) => item.id !== highlight.id) }
            : previous,
        );
        setHighlightState((previous) =>
          previous?.chapterId === highlight.chapterId
            ? {
                chapterId: previous.chapterId,
                items: previous.items.filter((item) => item.id !== highlight.id),
              }
            : previous,
        );
      } catch (error) {
        Alert.alert('删除划线失败', getErrorMessage(error));
      }
    },
    [bookId],
  );

  const openSearch = useCallback(() => {
    setChromeMode('hidden');
    setSearchError(null);
    setSelection(null);
    webReaderRef.current?.clearSelection();
    setSearchOpen(true);
  }, []);

  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    setSearchError(null);
    clearSearchHighlight();
  }, [clearSearchHighlight]);

  const handleSearchStep = useCallback((direction: 1 | -1) => {
    webReaderRef.current?.searchNext(direction);
  }, []);

  const handleSelectChapterHit = useCallback((index: number) => {
    webReaderRef.current?.searchTo(index);
    setSearchOpen(false);
  }, []);

  /** 全书结果：跳到对应章节，等正文注入后在本章定位第一处命中 */
  const handleSelectBookHit = useCallback(
    (hit: ChapterSearchHit) => {
      const keyword = searchKeyword.trim();

      setSearchOpen(false);

      if (!keyword) {
        void goToChapter(hit.chapterIndex, 0);
        return;
      }

      if (hit.chapterIndex === chapterIndexRef.current) {
        setChapterSearch(null);
        webReaderRef.current?.search(keyword);
        return;
      }

      pendingChapterSearchRef.current = keyword;
      setChapterSearch(null);
      void goToChapter(hit.chapterIndex, 0);
    },
    [goToChapter, searchKeyword],
  );

  const startTts = useCallback(() => {
    invalidatePendingChapterSpeech();

    if (ttsParagraphs.length === 0) {
      return;
    }

    setChromeMode('progress');
    setAutoReadState('off');
    setTtsFullscreenOpen(true);
    skipSpeechLocateRef.current = false;

    // 退出临时分页后若恢复滚动，从当前页首读到章末，不能只截取这一页。
    if (readAloudByPage && isPaged && manualMode !== 'scroll') {
      const built = buildSpeechPageQueue(
        ttsParagraphs,
        speechLayoutRef.current?.pageStarts ?? [],
        pageIndexRef.current,
      );

      if (built) {
        speechPageModeRef.current = true;
        speechPageIndexRef.current = built.pageIndex;

        if (built.pageIndex !== pageIndexRef.current) {
          webReaderRef.current?.goToPage(built.pageIndex);
        }

        void startSpeech(built.paragraphs, 0);
        return;
      }
    }

    speechPageModeRef.current = false;
    const queue = isPaged
      ? buildSpeechQueue(webLayout.startBlock, webLayout.startOffset)
      : buildSpeechQueue(scrollStartBlockRef.current, 0);

    if (queue && queue.length > 0) {
      void startSpeech(queue, 0);
      return;
    }

    void startSpeech(ttsParagraphs, 0);
  }, [
    buildSpeechQueue,
    invalidatePendingChapterSpeech,
    isPaged,
    manualMode,
    readAloudByPage,
    startSpeech,
    ttsParagraphs,
    webLayout.startBlock,
    webLayout.startOffset,
  ]);

  /** 播放中切章从章首继续。暂停时向前翻章，按正文实际落页准备续读。 */
  useEffect(() => {
    if (!pendingChapterSpeechRef.current) {
      return;
    }

    const currentChapterId = sessionRef.current?.chapters[chapterIndexRef.current]?.id;

    if (
      !chapterContent ||
      chapterContent.text === null ||
      chapterContent.chapterId !== currentChapterId
    ) {
      return;
    }

    const paused = pendingChapterSpeechRef.current === 'paused';
    const keepPosition = paused && webStartPage !== 0;
    pendingChapterSpeechRef.current = null;
    const speechEpoch = speechEpochRef.current;

    const targetIndex = chapterIndexRef.current;
    skipSpeechLocateRef.current = false;
    speechPageModeRef.current = false;

    const pendingLayout =
      ttsParagraphs.length > 0 &&
      (keepPosition || (readAloudByPageRef.current && isPagedRef.current))
        ? waitForSpeechLayout()
        : Promise.resolve(null);
    void pendingLayout.then((layout) => {
      // 等排版期间用户又换了章或重新开始/停止朗读：放弃这次续读
      if (chapterIndexRef.current !== targetIndex || speechEpochRef.current !== speechEpoch) {
        return;
      }

      setManualTtsSwitching(false);
      if (ttsParagraphs.length === 0) {
        Alert.alert('朗读不可用', '本章没有可朗读的正文。');
        return;
      }

      const targetPage = keepPosition && layout ? layout.page : 0;
      const built =
        layout?.pageStarts && readAloudByPageRef.current && isPagedRef.current
          ? buildSpeechPageQueue(ttsParagraphs, layout.pageStarts, targetPage)
          : null;

      if (built) {
        speechPageModeRef.current = true;
        speechPageIndexRef.current = built.pageIndex;

        if (!keepPosition && built.pageIndex !== targetPage) {
          webReaderRef.current?.goToPage(built.pageIndex);
        }
      }
      let queue = built?.paragraphs ?? ttsParagraphs;
      if (keepPosition) {
        const remaining =
          layout && !built ? buildSpeechQueue(layout.startBlock, layout.startOffset) : null;
        // 纯图片末页或排版超时没有页首，保留章末位置，避免退回第一段。
        if (remaining?.length) queue = remaining;
        else if (!built && webStartPage === 'last') queue = ttsParagraphs.slice(-1);
        skipSpeechLocateRef.current = true;
        const block = queue[0].blockIndex;
        if (block !== undefined) webReaderRef.current?.highlightParagraph(block);
      }
      void startSpeech(queue, 0, paused);
    });
  }, [
    buildSpeechQueue,
    chapterContent,
    startSpeech,
    ttsParagraphs,
    waitForSpeechLayout,
    webStartPage,
  ]);

  /** 按新模式重建朗读队列并续读；暂停中的朗读保持暂停 */
  const restartSpeechQueue = useCallback(
    (queue: ReaderTtsParagraph[], pageMode: boolean, pageIndex = 0) => {
      if (queue.length === 0) {
        return;
      }

      speechPageModeRef.current = pageMode;
      speechPageIndexRef.current = pageIndex;
      skipSpeechLocateRef.current = false;
      void startSpeech(queue, 0, tts.paused);
    },
    [startSpeech, tts.paused],
  );

  const seekSpeech = useCallback(
    ({ block, offset }: SpeechPosition) => {
      if (!tts.active || chapterLoadingRef.current) return;
      invalidatePendingChapterSpeech();
      const page =
        readAloudByPage && isPaged
          ? buildSpeechPageQueueFromPosition(
              ttsParagraphs,
              speechLayoutRef.current?.pageStarts ?? [],
              block,
              offset,
            )
          : null;
      if (page) {
        restartSpeechQueue(page.paragraphs, true, page.pageIndex);
      } else {
        const queue = buildSpeechQueue(block, offset);
        if (queue) restartSpeechQueue(queue, false);
      }
    },
    [
      buildSpeechQueue,
      invalidatePendingChapterSpeech,
      isPaged,
      readAloudByPage,
      restartSpeechQueue,
      tts.active,
      ttsParagraphs,
    ],
  );

  const playSpeechChapter = useCallback(
    (index: number) => {
      if (tts.active && !ttsSwitching && !chapterLoadingRef.current) void goToChapter(index, 0);
    },
    [goToChapter, tts.active, ttsSwitching],
  );

  useSpeechMedia({
    speech: tts,
    book: session?.book.title ?? '',
    artworkUrl: session?.book.coverUrl,
    chapter: currentChapter?.title || `第 ${chapterIndex + 1} 章`,
    chapterIndex,
    chapterCount: session?.chapters.length ?? 0,
    onChapter: playSpeechChapter,
    onSeek: seekSpeech,
  });

  /** 切换按页朗读：朗读中立即按新模式从当前位置重建队列 */
  const handleReadAloudByPageChange = useCallback(
    (enabled: boolean) => {
      if (enabled === readAloudByPage) {
        return;
      }

      setReadAloudByPage(enabled);

      if (!tts.active) {
        return;
      }

      if (enabled && isPagedRef.current) {
        const built = buildSpeechPageQueue(
          ttsParagraphs,
          speechLayoutRef.current?.pageStarts ?? [],
          pageIndexRef.current,
        );

        if (built) {
          restartSpeechQueue(built.paragraphs, true, built.pageIndex);
          return;
        }
      }

      const current = currentSpeechParagraph;
      const queue =
        current && typeof current.blockIndex === 'number'
          ? buildSpeechQueue(current.blockIndex, current.startOffset ?? 0)
          : null;

      if (queue && queue.length > 0) {
        restartSpeechQueue(queue, false);
        return;
      }

      if (queue) {
        stopSpeech();
      }
    },
    [
      buildSpeechQueue,
      currentSpeechParagraph,
      readAloudByPage,
      restartSpeechQueue,
      setReadAloudByPage,
      stopSpeech,
      tts.active,
      ttsParagraphs,
    ],
  );

  /** 上一次的分页/滚动状态，用于识别排版模式切换 */
  const lastPagedRef = useRef(isPaged);

  // 分页与滚动切换后旧页首位置失效；按页朗读退回段落队列
  useEffect(() => {
    if (lastPagedRef.current === isPaged) {
      return;
    }

    lastPagedRef.current = isPaged;
    clearSpeechLayout();

    if (!speechPageModeRef.current) {
      return;
    }

    speechPageModeRef.current = false;

    if (!tts.active) {
      return;
    }

    const current = currentSpeechParagraph;
    const queue =
      current && typeof current.blockIndex === 'number'
        ? buildSpeechQueue(current.blockIndex, current.startOffset ?? 0)
        : null;

    if (queue && queue.length > 0) {
      restartSpeechQueue(queue, false);
    } else if (queue) {
      stopSpeechRaw();
    }
  }, [
    buildSpeechQueue,
    clearSpeechLayout,
    currentSpeechParagraph,
    isPaged,
    restartSpeechQueue,
    stopSpeechRaw,
    tts.active,
  ]);

  const handleTtsToggle = useCallback(() => {
    if (tts.active) {
      stopSpeech();
      return;
    }

    setTtsOpen(false);
    startTts();
  }, [startTts, stopSpeech, tts.active]);

  /** 控制条与全屏听书界面共用的播放 / 暂停切换 */
  const toggleSpeechPause = useCallback(() => {
    if (tts.paused && needsEngineSetup) {
      openTtsPanel('voice');
    } else if (tts.paused) {
      resumeSpeech();
    } else {
      pauseSpeech();
    }
  }, [needsEngineSetup, openTtsPanel, pauseSpeech, resumeSpeech, tts.paused]);

  /** 切换到联网引擎先暂停，用户确认播放后才将正文发送到新服务。 */
  const handleTtsEngineChange = useCallback(
    (nextEngine: SpeechEngine) => {
      if (nextEngine === speechEngine) {
        return;
      }

      if (tts.active && nextEngine !== 'system') {
        pauseSpeech();
      }
      setSpeechEngine(nextEngine);
    },
    [pauseSpeech, setSpeechEngine, speechEngine, tts.active],
  );

  /** 换接口后由新引擎接管，等待用户恢复播放。 */
  const handleHttpTtsEngineChange = useCallback(
    (nextEngineId: string) => {
      if (nextEngineId === httpTtsConfig?.id) {
        return;
      }

      if (tts.active && speechEngine === 'http') {
        pauseSpeech();
      }

      setHttpTtsEngineId(nextEngineId);
    },
    [httpTtsConfig, setHttpTtsEngineId, speechEngine, pauseSpeech, tts.active],
  );

  const handleManageEngines = useCallback(() => {
    // 编辑或删除正在使用的接口前保留队列，返回时仍在原来的播放页。
    if (tts.active) pauseSpeech();
    setTtsOpen(false);
    router.push('/tts-engines');
  }, [pauseSpeech, router, tts.active]);

  const isOnlineBook = session?.book.format === 'online';
  /** 顶栏实际显示的按钮：换源只对在线书有效，本地书不显示 */
  const visibleTopActions = toolbarTopActions.filter(
    (action) => action !== 'switchSource' || isOnlineBook,
  );
  const isTxtBook = session?.book.format === 'txt';
  const canEditBookContent = session ? canEditChapterContent(session.book) : false;

  const openAutoReadPanel = useCallback(() => {
    setChromeMode(autoReadActive ? 'autoRead' : 'autoReadSetup');
    clearReaderHighlights();
  }, [autoReadActive, clearReaderHighlights]);

  const closeAutoReadPanel = useCallback(() => {
    setChromeMode((mode) => (mode === 'autoReadSetup' ? 'settings' : 'hidden'));
  }, []);

  const toggleAutoReadPause = () => {
    setAutoReadState((state) => {
      if (state === 'off') return state;
      return state === 'paused' ? 'running' : 'paused';
    });
  };

  /** 启动自动阅读时停止朗读，不改写手动翻页偏好。 */
  const toggleAutoRead = useCallback(() => {
    setChromeMode('hidden');
    if (autoReadActive) {
      setAutoReadState('off');
      return;
    }

    if (tts.active) {
      stopSpeech();
    }

    setAutoReadState('running');
  }, [autoReadActive, stopSpeech, tts.active]);

  const openCatalog = useCallback(() => {
    setCatalogTab('catalog');
    setCatalogKeyword('');
    setCatalogMenuOpen(false);
    setCollapsedBranches(new Set());
    setCatalogOpen(true);
    if (!sessionRef.current?.pendingCatalog) {
      void refreshSessionFromDatabase().catch(() => undefined);
    }
  }, [refreshSessionFromDatabase, setCatalogOpen]);

  /** 点击区域配置为章节、书签、目录、搜索或朗读动作时在这里执行 */
  const handleTapAction = useCallback(
    (action: ReaderClickAction) => {
      switch (action) {
        case 3:
          void handleWebBoundary(1);
          break;
        case 4:
          void handleWebBoundary(-1);
          break;
        case 5:
          if (tts.active) {
            previousSpeech();
          }
          break;
        case 6:
          if (tts.active) {
            nextSpeech();
          }
          break;
        case 7:
          void handleToggleBookmark();
          break;
        case 10:
          openCatalog();
          break;
        case 11:
          openSearch();
          break;
        case 13:
          if (tts.active) {
            toggleSpeechPause();
          } else {
            startTts();
          }
          break;
        default:
          break;
      }
    },
    [
      handleToggleBookmark,
      handleWebBoundary,
      nextSpeech,
      openCatalog,
      openSearch,
      previousSpeech,
      startTts,
      toggleSpeechPause,
      tts.active,
    ],
  );

  // 新章和新布局等 Web 回报就绪后再启动，避免使用旧章的总页数或滚动位置。
  useEffect(() => {
    const canAdvance = () =>
      isSceneFocusedRef.current && !pendingSourceSwitchRef.current && !catalogOpenRef.current;
    if (!autoReadReady || !canAdvance()) return;

    if (autoReadMode === 'scroll') {
      // 每秒滚过 1/N 屏，N 即翻页间隔
      const reader = webReaderRef.current;
      reader?.startAutoScroll(1 / Math.max(1, autoReadSeconds));

      return () => reader?.stopAutoScroll();
    }

    // 下一轮从发起翻页时计时，动画完成后回传的页码不会重置倒计时。
    const interval = autoReadSeconds * 1000;
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    const schedule = () => {
      const deadline = Date.now() + interval;
      setAutoReadDeadline(deadline);
      timer = setTimeout(advance, interval);
    };
    const advance = () => {
      if (cancelled || !canAdvance()) return;
      const total = totalPagesRef.current;
      if (total > 0 && pageIndexRef.current >= total - 1) {
        setAutoReadDeadline(null);
        const nextIndex = chapterIndexRef.current + 1;
        if (!sessionRef.current?.chapters[nextIndex]) {
          setAutoReadState('off');
          return;
        }

        void goToChapter(nextIndex, 0).then((changed) => {
          if (!changed && !cancelled && canAdvance()) schedule();
        });
        return;
      }

      schedule();
      if (total > 0) {
        webReaderRef.current?.turnPage(autoReadMode === 'direct' ? 'none' : autoReadMode);
      }
    };

    schedule();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      setAutoReadDeadline(null);
    };
  }, [autoReadMode, autoReadReady, autoReadSeconds, goToChapter]);

  /** 睡眠定时：到点停止自动阅读与朗读 */
  const handleSleepChange = useCallback(
    (minutes: number) => {
      if (sleepTimerRef.current) {
        clearTimeout(sleepTimerRef.current);
        sleepTimerRef.current = null;
      }

      if (minutes <= 0) {
        setSleepMinutes(0);
        setSleepUntil(null);
        return;
      }

      const until = Date.now() + minutes * 60_000;
      setSleepMinutes(minutes);
      setSleepUntil(until);

      sleepTimerRef.current = setTimeout(() => {
        sleepTimerRef.current = null;
        setSleepMinutes(0);
        setSleepUntil(null);
        setAutoReadState('off');
        stopSpeech();
        Alert.alert('睡眠定时', '已到设定时间，自动阅读与朗读已停止。');
      }, minutes * 60_000);
    },
    [stopSpeech],
  );

  useEffect(
    () => () => {
      // 离开阅读器后，等待分页结果的切章回调不能再启动朗读。
      speechEpochRef.current += 1;
      if (sleepTimerRef.current) {
        clearTimeout(sleepTimerRef.current);
      }
    },
    [],
  );

  // 切色时保留阅读位置，重新读取当前配色下的目录命中状态。旧请求不得更新新会话。
  useEffect(() => {
    if (switchingSource || !changingChapterTheme || !bookId || !readerThemeFingerprint) return;
    let active = true;
    abortImageAction();
    chapterCacheRef.current.clear();
    const restorePage = modeRef.current === 'scroll' ? 0 : pageIndexRef.current;
    const restoreRatio = modeRef.current === 'scroll' ? scrollRatioRef.current : 0;
    void loadReaderSession(bookId)
      .then((data) => {
        if (
          !active ||
          pendingSourceSwitchRef.current ||
          sessionRef.current?.book.sourceId !== sessionSourceId ||
          !isCurrentChapterTheme(readerThemeFingerprint)
        ) {
          return;
        }
        stopSpeech();
        setViewerImage(null);
        setWebStartPage(restorePage);
        setWebStartRatio(restoreRatio);
        setChapterContent(null);
        setContentToken((token) => token + 1);
        sessionRef.current = data;
        setSessionState({ bookId, data });
      })
      .catch((error) => {
        if (active) setSessionError({ bookId, message: getErrorMessage(error) });
      });
    return () => {
      active = false;
    };
  }, [
    abortImageAction,
    bookId,
    changingChapterTheme,
    readerThemeFingerprint,
    sessionSourceId,
    stopSpeech,
    switchingSource,
  ]);

  // 切换书籍或阅读配色时重置自动缓存的尝试记录
  useEffect(() => {
    autoCacheAttemptedRef.current.clear();
  }, [bookId, readerThemeFingerprint]);

  // 正文就绪后自动预读后续与前向章节；同一时间只跑一个任务，切章时取消上一批
  useEffect(() => {
    if (
      switchingSource ||
      changingChapterTheme ||
      !isOnlineBook ||
      session?.pendingCatalog ||
      !autoCacheEnabled ||
      cacheBusy
    ) {
      return;
    }

    if (autoCacheRunningRef.current) {
      return;
    }

    if (
      !currentChapter ||
      chapterContent?.chapterId !== currentChapter.id ||
      !chapterContent.text
    ) {
      return;
    }

    const chapters = session?.chapters ?? [];
    // 配置的预读数量包含已交给单章链路的近章，批量只取剩余范围。
    const nextBatchStart = chapterIndex + AUTO_CACHE_NEIGHBOR_GUARD + 1;
    const previousBatchEnd = Math.max(chapterIndex - AUTO_CACHE_NEIGHBOR_GUARD, 0);
    const nextChapters = chapters.slice(nextBatchStart, chapterIndex + 1 + autoCacheCount);
    const previousChapters = chapters
      .slice(Math.max(chapterIndex - autoCachePreviousCount, 0), previousBatchEnd)
      .reverse();
    const targets = [...nextChapters, ...previousChapters]
      .filter(
        (chapter) =>
          !chapter.isCached && chapter.url && !autoCacheAttemptedRef.current.has(chapter.id),
      )
      .map((chapter) => chapter.id);

    if (targets.length === 0) {
      return;
    }

    let active = true;

    const timer = setTimeout(() => {
      autoCacheRunningRef.current = true;

      void cacheOnlineBookContent(bookId, {
        chapterIds: targets,
        shouldCancel: () => !active,
      })
        .then((result) => {
          if (!active) {
            return;
          }

          result.failedChapterIds.forEach((id) => autoCacheAttemptedRef.current.add(id));
          void refreshSessionFromDatabase().catch(() => undefined);
        })
        .catch(() => undefined)
        .finally(() => {
          autoCacheRunningRef.current = false;
          // 任务结束后重新评估，避免切章后漏掉预读章节
          setAutoCacheTick((tick) => tick + 1);
        });
    }, 800);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    autoCacheCount,
    autoCacheEnabled,
    autoCachePreviousCount,
    autoCacheTick,
    bookId,
    cacheBusy,
    changingChapterTheme,
    chapterContent,
    chapterIndex,
    currentChapter,
    isOnlineBook,
    refreshSessionFromDatabase,
    session,
    switchingSource,
  ]);

  const totalChapters = session?.chapters.length ?? 0;
  const isFirstChapter = chapterIndex <= 0;
  const isLastChapter = chapterIndex >= totalChapters - 1;

  const handleVideoPrevChapter = useCallback(() => {
    if (!isFirstChapter) {
      setVideoAutoPlay(false);
      void goToChapter(chapterIndex - 1);
    }
  }, [chapterIndex, goToChapter, isFirstChapter]);

  const handleVideoNextChapter = useCallback(() => {
    if (!isLastChapter) {
      setVideoAutoPlay(false);
      void goToChapter(chapterIndex + 1);
    }
  }, [chapterIndex, goToChapter, isLastChapter]);

  const handleVideoEnded = useCallback(() => {
    if (!isLastChapter) {
      setVideoAutoPlay(true);
      void goToChapter(chapterIndex + 1);
    }
  }, [chapterIndex, goToChapter, isLastChapter]);

  // 音频播完：有下一章时自动切章并继续播放（回调经 ref 交给阅读页层持有的 useChapterAudio）
  useEffect(() => {
    audioEndedRef.current = () => {
      if (isLastChapter) {
        return;
      }

      setAudioAutoPlay(true);
      void goToChapter(chapterIndex + 1);
    };
  }, [chapterIndex, goToChapter, isLastChapter]);
  const totalPages = webLayout.total;
  const bookProgress =
    totalChapters > 0
      ? (chapterIndex + (totalPages > 0 ? (pageIndex + 1) / totalPages : 0)) / totalChapters
      : 0;
  const pagedBottom =
    totalPages > 0 ? `${pageIndex + 1} / ${totalPages} · ${formatPercent(bookProgress)}` : '';
  const scrollBookProgress =
    totalChapters > 0 ? (chapterIndex + scrollPercent / 100) / totalChapters : 0;
  const scrollBottom = `${scrollPercent}% · ${formatPercent(scrollBookProgress)}`;
  // 页脚进度条：分页模式用页码在首末页之间取比例，滚动模式直接用章内比例
  const chapterProgressRatio = isPaged
    ? totalPages > 1
      ? pageIndex / (totalPages - 1)
      : 0
    : scrollPercent / 100;
  const fullPaper = mode === 'simulation' && hasReader;
  const atChapterStart = isPaged ? pageIndex === 0 : scrollAtTop;
  const bookTitle = bookName.trim();
  const chapterTitle = currentChapter?.title.trim() || bookTitle;
  const headerTitle = showPageHeader ? (atChapterStart && bookTitle) || chapterTitle : null;
  const footerProgress = showPageFooter ? (isPaged ? pagedBottom : scrollBottom) : null;
  const headerHeight = showPageHeader ? PAGE_STATUS_HEIGHT + PAGE_HEADER_GAP : 0;
  const pageTop = insets.top + PAGE_EDGE_GAP;
  // 胶囊与普通页脚共用一行。隐藏普通页脚时也只为胶囊保留这一行。
  const hasFooter = showPageFooter || autoReadActive;
  const pageBottom =
    hasReader && !hasFooter
      ? insets.bottom + PAGE_EDGE_GAP
      : Math.max(insets.bottom - PAGE_FOOTER_INSET, 2);
  const contentTop = pageTop + headerHeight;
  const contentBottom = pageBottom + (hasFooter ? PAGE_STATUS_HEIGHT : 0);
  // 非仿真自动阅读把底边留白交给 WebView，点击区可向下延伸，不挤占正文。
  const footerSpace = hasReader && autoReadActive && !fullPaper ? contentBottom : 0;
  // 仿真模式的卷纸覆盖整个视口，直接在纸面内留出页眉和页脚。
  const paperInsets = useMemo(
    () =>
      fullPaper
        ? {
            top: contentTop,
            bottom: contentBottom,
            left: insets.left,
            right: insets.right,
          }
        : undefined,
    [fullPaper, contentTop, contentBottom, insets.left, insets.right],
  );
  const readerProgressAreaVisible = chromeMode === 'progress';
  const toolbarMode = chromeVisible && !autoReadPageOpen ? chromeMode : null;
  const toolbarMotion = useReaderToolbarMotion(toolbarMode);

  if (status === 'error') {
    return (
      <View
        style={[
          styles.centered,
          { backgroundColor: palette.background, paddingHorizontal: theme.spacing.xxl },
        ]}
      >
        <Stack.Screen options={screenOptions} />
        {isExpoGo ? null : <StatusBar hidden={statusBarHidden} />}
        <AppText style={{ color: palette.text, fontSize: 17, fontWeight: '600' }}>
          无法打开阅读页
        </AppText>
        <AppText
          style={{ color: palette.mutedText, marginTop: theme.spacing.sm, textAlign: 'center' }}
        >
          {loadErrorMessage ?? '请稍后重试'}
        </AppText>

        <View
          style={{
            flexDirection: 'row',
            gap: theme.spacing.xl,
            marginTop: theme.spacing.xl,
          }}
        >
          {bookId ? (
            <Pressable onPress={retryCatalogLoad} hitSlop={8}>
              <AppText style={{ color: theme.colors.accent, fontSize: 16 }}>重试</AppText>
            </Pressable>
          ) : null}

          <Pressable onPress={goBack} hitSlop={8}>
            <AppText style={{ color: theme.colors.accent, fontSize: 16 }}>返回</AppText>
          </Pressable>
        </View>
      </View>
    );
  }

  if (!session && activeWaitingCatalog) {
    const waiting = activeWaitingCatalog.data;
    const waitingColors = { ...panelColors, secondary: withReaderColorAlpha(palette.text, 0.8) };
    const waitingMessage = waiting.reversePending
      ? `目录顺序还在确定，已加载 ${waiting.chapters.length} 章`
      : `目录还在解析，已加载 ${waiting.chapters.length} 章`;

    return (
      <View style={[styles.root, { backgroundColor: palette.background }]}>
        <Stack.Screen options={screenOptions} />
        {isExpoGo ? null : <StatusBar hidden={statusBarHidden} />}
        <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom }}>
          <View
            style={[
              styles.modalHeader,
              {
                borderBottomColor: palette.separator,
                paddingHorizontal: theme.layout.cardPadding,
              },
            ]}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText
                numberOfLines={1}
                style={{ color: palette.text, fontSize: 17, fontWeight: '600' }}
              >
                {waiting.book.title}
              </AppText>
              <AppText numberOfLines={1} style={{ color: palette.mutedText, fontSize: 12 }}>
                {waiting.book.author || '未知作者'}
              </AppText>
            </View>
            <Pressable onPress={goBack} hitSlop={8} accessibilityRole="button">
              <AppText style={{ color: theme.colors.accent, fontSize: 16 }}>返回</AppText>
            </Pressable>
          </View>
          <View style={{ paddingHorizontal: theme.layout.cardPadding, paddingVertical: 12 }}>
            {activeCatalogLoadError ? (
              <AppText style={{ color: theme.colors.danger, fontSize: 13 }}>
                目录解析失败，已加载的章节仍可阅读
              </AppText>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator size="small" color={waitingColors.secondary} />
                <AppText style={{ color: waitingColors.secondary, fontSize: 13 }}>
                  {waitingMessage}
                </AppText>
              </View>
            )}
            {activeCatalogLoadError ? (
              <Pressable onPress={retryCatalogLoad} hitSlop={8} style={{ marginTop: 8 }}>
                <AppText style={{ color: theme.colors.accent, fontSize: 14 }}>重试目录</AppText>
              </Pressable>
            ) : null}
          </View>
          <ReaderCatalogList
            colors={waitingColors}
            chapters={waiting.chapters}
            chapterIndex={-1}
            keyword={catalogKeyword}
            onChangeKeyword={setCatalogKeyword}
            collapsed={collapsedBranches}
            onChangeCollapsed={setCollapsedBranches}
            onSelect={activeWaitingCatalog.select}
          />
        </View>
      </View>
    );
  }

  if (!session) {
    return (
      <View style={[styles.centered, { backgroundColor: palette.background }]}>
        <Stack.Screen options={screenOptions} />
        {isExpoGo ? null : <StatusBar hidden={statusBarHidden} />}
        <ActivityIndicator color={palette.mutedText} />
        <AppText style={{ color: palette.mutedText, marginTop: theme.spacing.sm }}>
          {openingNotice?.bookId === bookId && openingNotice.sessionToken === sessionToken
            ? openingNotice.message
            : '正在打开书籍'}
        </AppText>
        <Pressable accessibilityRole="button" onPress={goBack} hitSlop={8}>
          <AppText style={{ color: palette.text, marginTop: theme.spacing.xl }}>返回</AppText>
        </Pressable>
      </View>
    );
  }

  const catalogHeight = Math.min(windowHeight * 0.9, windowHeight - insets.top, 880);
  const catalogColors = { ...panelColors, secondary: withReaderColorAlpha(palette.text, 0.8) };
  const bottomBarMaxHeight =
    windowHeight - insets.top - READER_GLASS_CONTROL_SIZE - TOP_BAR_FADE_HEIGHT;
  const closeCatalog = () => {
    setCatalogMenuOpen(false);
    setEditingBookmark(null);
    setHighlightEditor(null);
    setCatalogOpen(false);
  };

  const selectedVoice = {
    system: { id: speechVoiceId, name: '' },
    edge: EDGE_VOICES.find((item) => item.id === edgeVoiceId) ?? EDGE_VOICES[0],
    mimo: MIMO_VOICES.find((item) => item.id === mimoVoiceId) ?? MIMO_VOICES[0],
    http: { id: httpTtsConfig?.id ?? '', name: httpTtsConfig?.name || '未命名接口' },
  }[speechEngine];

  const renderReadingTool = (action: (typeof toolbarBottomActions)[number]) => {
    if (action === 'catalog') {
      return (
        <ReaderToolbarButton
          key={action}
          symbol="list.bullet"
          color={palette.text}
          label="目录"
          onPress={openCatalog}
        />
      );
    }

    if (action === 'tts') {
      if (isVideoBook) {
        return null;
      }

      const needsEngine = !tts.active && needsEngineSetup;

      return (
        <ReaderToolbarButton
          key={action}
          symbol="speaker.wave.2.fill"
          color={palette.text}
          label="朗读"
          accessibilityHint={needsEngine ? '打开朗读设置' : '轻点打开播放页，长按打开朗读设置'}
          selected={tts.active}
          selectedColor={theme.colors.accent}
          disabled={ttsSwitching}
          onPress={() => {
            if (needsEngine) openTtsPanel('voice');
            else if (tts.active) setTtsFullscreenOpen(true);
            else startTts();
          }}
          onLongPress={() => openTtsPanel()}
        />
      );
    }

    if (action === 'typesetting') {
      return (
        <ReaderToolbarButton
          key={action}
          symbol="circle.lefthalf.filled"
          color={palette.text}
          label="外观"
          selected={toolbarMotion.mountedMode === 'settings'}
          selectedColor={theme.colors.accent}
          onPress={() => {
            setChromeMode((mode) => (mode === 'settings' ? 'progress' : 'settings'));
          }}
        />
      );
    }

    if (action !== 'themeToggle') return null;
    return (
      <ReaderToolbarButton
        key={action}
        symbol={toolbarDark ? 'sun.max.fill' : 'moon.fill'}
        color={palette.text}
        label={toolbarDark ? '白天' : '夜间'}
        accessibilityHint="切换阅读页的夜间或白天外观"
        onPress={toggleReaderTheme}
      />
    );
  };

  const renderReadingTools = () => {
    const otherActions = toolbarBottomActions.filter((action) => action !== 'typesetting');

    return (
      <View style={styles.toolbarRow}>
        {otherActions.map(renderReadingTool)}

        {hasChapterExtras(currentChapter?.lyric, currentChapter?.danmaku) ? (
          <ReaderToolbarButton
            key="extras"
            symbol="quote.bubble"
            color={palette.text}
            label="附加"
            onPress={() => {
              setExtrasOpen(true);
            }}
          />
        ) : null}

        {renderReadingTool('typesetting')}
      </View>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: palette.background }]}>
      <Stack.Screen options={screenOptions} />
      {isExpoGo ? null : (
        <StatusBar
          hidden={statusBarHidden}
          style={playerVisible ? (toolbarDark ? 'light' : 'dark') : 'auto'}
        />
      )}

      <View pointerEvents="box-none" style={styles.pageTurnSurface}>
        <View
          style={[
            styles.pageHost,
            fullPaper || (videoFullscreen && isVideoBook)
              ? { top: 0, bottom: 0, left: 0, right: 0 }
              : {
                  top: pageTop,
                  bottom: footerSpace ? 0 : pageBottom,
                  left: insets.left,
                  right: insets.right,
                },
          ]}
        >
          {isVideoBook && currentChapter ? (
            !activeContent ? (
              <View style={styles.centered}>
                <ActivityIndicator color={palette.mutedText} />
              </View>
            ) : !videoTarget ? (
              <View style={styles.centered}>
                <AppText style={{ color: palette.mutedText, textAlign: 'center' }}>
                  {contentError ?? '本章还没有视频内容'}
                </AppText>
                <Pressable
                  onPress={reloadContent}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="重新加载本章"
                  style={{ marginTop: theme.spacing.lg }}
                >
                  <RotateCcw size={20} color={palette.mutedText} />
                </Pressable>
              </View>
            ) : videoPlayback.pending ? (
              <View style={styles.centered}>
                <ActivityIndicator color={palette.mutedText} />
              </View>
            ) : (
              <View style={styles.videoBody}>
                <ChapterVideoPlayer
                  key={currentChapter.id}
                  ref={videoPlayerRef}
                  title={currentChapter.title}
                  content={videoTarget}
                  fallbackUrl={mediaFallback}
                  headers={videoPlayback.headers}
                  headerError={videoPlayback.error}
                  accent={theme.colors.accent}
                  autoPlay={videoAutoPlay}
                  onAutoPlayConsumed={handleVideoAutoPlayConsumed}
                  onPlayStart={handleVideoPlayStart}
                  lyric={currentChapter.lyric}
                  danmaku={currentChapter.danmaku}
                  danmakuSettings={danmakuPrefs.settings}
                  onDanmakuSettingsChange={danmakuPrefs.update}
                  canPrevChapter={!isFirstChapter}
                  canNextChapter={!isLastChapter}
                  onPrevChapter={handleVideoPrevChapter}
                  onNextChapter={handleVideoNextChapter}
                  onEnded={handleVideoEnded}
                  onOpenExternal={openVideoInBrowser}
                  onError={handleVideoPlayerError}
                  onFullscreenChange={handleVideoFullscreenChange}
                  onToggleChrome={handleVideoToggleChrome}
                />
              </View>
            )
          ) : displayFormatted ? (
            <View style={styles.pagedBody}>
              <WebReaderView
                chapterTheme={sessionTheme}
                ref={webReaderRef}
                chapterKey={chapterKey}
                title={displayFormatted.title}
                titleImgUrl={currentChapter?.imgUrl ?? null}
                reviewImg={currentChapter?.reviewImg ?? null}
                blocks={displayFormatted.blocks}
                startPage={webStartPage}
                startRatio={webStartRatio}
                fontSize={fontSize}
                lineHeight={lineHeight}
                paddingHorizontal={paddingHorizontal}
                paperInsets={paperInsets}
                footerSpace={footerSpace}
                headerTitle={headerTitle}
                footerProgress={footerProgress}
                footerCovered={chromeVisible || Boolean(selection)}
                autoReadState={autoReadState}
                autoReadSeconds={autoReadSeconds}
                autoReadDeadline={autoReadReady ? autoReadDeadline : null}
                onOpenAutoReadSettings={openAutoReadPanel}
                paragraphSpacing={Math.round(fontSize * paragraphSpacing)}
                firstLineIndent={firstLineIndent}
                fullJustify={fullJustify}
                letterSpacing={letterSpacing}
                chineseTypography={chineseTypography}
                titleScale={titleScale}
                titleWeight={titleWeight}
                fontFamily={fontFamilyStack}
                customFontUri={customFontUri}
                backgroundImageData={backgroundImageData}
                palette={palette}
                mode={mode}
                clickActions={autoReadActive ? AUTO_READ_CLICK_ACTIONS : clickActions}
                doubleTapAction={doubleTapAction}
                longPressAction={longPressAction}
                animationDuration={animationDuration}
                swipeDistanceRatio={swipeDistanceRatio}
                swipeVelocityThreshold={swipeVelocityThreshold}
                ttsColor={ttsColor}
                tagMarks={tagMarks}
                reviewCounts={activeReviewSummary?.counts ?? null}
                reviewParaData={activeReviewSummary?.keys ?? null}
                onLayoutInfo={handleWebLayout}
                onScrollInfo={handleWebScroll}
                onSearchResult={handleWebSearch}
                onSelectionChange={handleWebSelection}
                onAutoScrollStop={() => setAutoReadState('off')}
                onUserTurn={handleWebUserTurn}
                getChapterPreview={getChapterPreview}
                onBoundary={handleWebBoundary}
                onBack={goBack}
                onToggleChrome={toggleChrome}
                onTapAction={handleTapAction}
                onOpenReview={(url, kind, context: ReaderReviewContext) =>
                  setReviewState({ uri: url, kind, ...context })
                }
                onOpenImage={(info) => {
                  // 点击脚本只从本地章节或正文块取，WebView 仅回传点击位置。
                  const iconSrc = info.reviewIcon
                    ? currentChapter?.reviewImg
                    : currentChapter?.imgUrl;
                  const isIcon = info.titleIcon || info.reviewIcon;
                  const titleIcon = isIcon ? parseLegadoImageParams(iconSrc ?? '') : null;
                  if (isIcon && (!titleIcon || !(titleIcon.click || titleIcon.js))) return;
                  const block = titleIcon
                    ? {
                        imageSrc: titleIcon.url,
                        imageActionSrc: titleIcon.url,
                        imageParams: titleIcon.rawOption,
                        imageClick: titleIcon.click,
                        imageJs: titleIcon.js,
                        imageAlt: currentChapter?.title,
                      }
                    : info.block >= 0
                      ? displayFormatted?.blocks[info.block]
                      : undefined;
                  const uri = block?.imageSrc ?? info.src;

                  if (!uri) {
                    return;
                  }

                  setAutoReadState('off');
                  const chapter = sessionRef.current?.chapters[chapterIndexRef.current];
                  const viewerPayload = {
                    uri,
                    themeFingerprint: sessionTheme,
                    alt: block?.imageAlt ?? info.alt,
                    referer: chapter?.url ?? null,
                  };
                  // 图片带 click / js 参数时执行书源图片点击脚本，不再打开图片查看器；
                  // 脚本失败时提示用户，并提供回退到图片查看器的入口。
                  const hasImageAction = Boolean(block?.imageClick || block?.imageJs);
                  const sourceId = session?.book.format === 'online' ? session.book.sourceId : null;
                  const book = sessionRef.current?.book ?? session?.book;

                  abortImageAction();
                  if (block && hasImageAction && sourceId && book) {
                    const actionUri = block.imageActionSrc ?? uri;
                    const actionSrc = `${actionUri}${block.imageParams ? `,${block.imageParams}` : ''}`;
                    const controller = new AbortController();

                    imageActionAbortRef.current = controller;
                    const startChapterId = chapter?.id ?? null;
                    const isImageActionActive = () =>
                      !controller.signal.aborted &&
                      imageActionAbortRef.current === controller &&
                      (sessionRef.current?.chapters[chapterIndexRef.current]?.id ?? null) ===
                        startChapterId;
                    const handledActions = new Set<string>();
                    const dispatchAction = (action: LegadoJsAction) => {
                      if (!isImageActionActive()) {
                        return;
                      }

                      const actionKey =
                        action.type === 'searchBook'
                          ? `searchBook:${action.key}:${action.searchScope}`
                          : action.type;

                      if (handledActions.has(actionKey)) {
                        return;
                      }

                      handledActions.add(actionKey);
                      dispatchReaderSourceActionRef.current(action, startChapterId);
                    };

                    // 解释器在最终轮集中提交提示和跳转。连续弹原生 Alert 会阻挡 iOS 呈现网页。
                    const notices: string[] = [];
                    void runSourceImageAction({
                      sourceId,
                      src: actionSrc,
                      book,
                      chapter: chapter ?? undefined,
                      hooks: {
                        signal: controller.signal,
                        onToast: (message) => {
                          const text = message.trim();
                          if (text && isImageActionActive()) notices.push(text);
                        },
                        onOpenUrl: (url, title, html, options) => {
                          if (!isImageActionActive()) return;
                          openSourceBrowserPage(
                            url,
                            title,
                            html,
                            {
                              ...options,
                              notice: notices.at(-1),
                            },
                            controller.signal,
                          );
                          notices.length = 0;
                        },
                        onSourceAction: dispatchAction,
                      },
                    })
                      .then((result) => {
                        if (!isImageActionActive()) {
                          if (imageActionAbortRef.current === controller) {
                            imageActionAbortRef.current = null;
                          }

                          return;
                        }

                        // 宿主动作可能已由 onSourceAction 即时分发，这里按去重后的清单再兜底处理一次
                        result.actions.forEach(dispatchAction);

                        // 非阻塞弹层可能仍在队列中，保留 signal 到下一次点击、切章或离页。
                        if (result.ok && !result.cancelled && notices.length) {
                          Alert.alert('提示', notices.join('\n'));
                        }

                        if (!result.ok) {
                          logger.warn(
                            '[reader] 图片点击脚本执行失败：',
                            result.error ?? '未知错误',
                          );
                          Alert.alert('图片操作失败', result.error ?? '书源脚本执行失败', [
                            { text: '查看图片', onPress: () => setViewerImage(viewerPayload) },
                            { text: '关闭', style: 'cancel' },
                          ]);
                        }
                      })
                      .catch((error) => {
                        const stillActive = isImageActionActive();

                        if (imageActionAbortRef.current === controller) {
                          imageActionAbortRef.current = null;
                        }

                        if (!stillActive) {
                          return;
                        }

                        logger.warn('[reader] 图片点击脚本执行失败：', getErrorMessage(error));
                        Alert.alert('图片操作失败', getErrorMessage(error), [
                          { text: '查看图片', onPress: () => setViewerImage(viewerPayload) },
                          { text: '关闭', style: 'cancel' },
                        ]);
                      });
                    return;
                  }

                  setViewerImage(viewerPayload);
                }}
                onReady={() => {
                  setReadyLayout(layoutKey);

                  const pendingSearch = pendingChapterSearchRef.current;

                  if (pendingSearch) {
                    pendingChapterSearchRef.current = null;
                    webReaderRef.current?.search(pendingSearch);
                  }

                  const pendingHighlight = pendingHighlightRef.current;

                  if (pendingHighlight) {
                    pendingHighlightRef.current = null;
                    const anchor = resolveHighlightAnchor(
                      displayFormatted?.blocks ?? [],
                      pendingHighlight,
                    );

                    if (anchor) {
                      webReaderRef.current?.goToParagraph(anchor.blockIndex, anchor.startOffset);
                    } else {
                      showHighlightMissingAlert();
                    }
                  }

                  if (!tts.active || !tts.current) {
                    return;
                  }

                  const paragraph = tts.current;

                  if (typeof paragraph.blockIndex !== 'number') {
                    return;
                  }

                  webReaderRef.current?.highlightParagraph(paragraph.blockIndex);
                  if (tts.paused) return;
                  webReaderRef.current?.goToParagraph(
                    paragraph.blockIndex,
                    paragraph.startOffset ?? 0,
                  );
                }}
              />

              {isPaged && currentBookmark && pageIndex === 0 ? (
                <View
                  pointerEvents="none"
                  style={[
                    styles.bookmarkBadge,
                    {
                      right: (paperInsets?.right ?? 0) + Math.max(paddingHorizontal - 4, 4),
                      top: (paperInsets?.top ?? headerHeight) + 2,
                    },
                  ]}
                >
                  <BookmarkIcon
                    size={24}
                    color={getBookmarkStyleColor(currentBookmark.style)}
                    fill={getBookmarkStyleColor(currentBookmark.style)}
                    strokeWidth={0}
                  />
                </View>
              ) : null}
            </View>
          ) : contentError ? (
            <View style={styles.centered}>
              <AppText style={{ color: palette.mutedText, textAlign: 'center' }}>
                {contentError}
              </AppText>
              <Pressable
                onPress={reloadContent}
                hitSlop={8}
                style={{ marginTop: theme.spacing.lg }}
              >
                <RotateCcw size={20} color={palette.mutedText} />
              </Pressable>
            </View>
          ) : (
            <View style={styles.centered}>
              <ActivityIndicator color={palette.mutedText} />
            </View>
          )}

          {/* 护眼：暖色遮罩盖在正文上，不拦截触摸；视频全屏时不覆盖画面 */}
          {eyeCareStrength > 0 && !videoFullscreen ? (
            <View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: `rgba(255, 176, 92, ${eyeCareStrength})` },
              ]}
            />
          ) : null}
        </View>

        {/* 自动阅读倒计时：分页方式下在右侧显示距离下一次翻页的进度；视频全屏时不显示 */}
        {!videoFullscreen &&
        autoReadReady &&
        autoReadMode !== 'scroll' &&
        autoReadDeadline !== null ? (
          <AutoReadProgressBar
            deadline={autoReadDeadline}
            durationMs={autoReadSeconds * 1000}
            color={theme.colors.accent}
            trackColor={palette.separator}
            top={contentTop}
            bottom={contentBottom}
            right={6}
          />
        ) : null}

        {/* 加载中或加载失败时没有正文页脚，保留退出自动阅读的入口。 */}
        {!videoFullscreen && autoReadActive && !hasReader && !chromeVisible ? (
          <View
            pointerEvents="box-none"
            style={[styles.autoReadCardDock, { bottom: insets.bottom + 16 }]}
          >
            <AutoReadBar
              palette={palette}
              paused={autoReadState === 'paused'}
              onOpenSettings={openAutoReadPanel}
            />
          </View>
        ) : null}

        {selection && displayFormatted ? (
          <View style={[styles.selectionBar, { bottom: insets.bottom + theme.spacing.xl }]}>
            <View
              style={[
                styles.selectionInner,
                { backgroundColor: palette.toolbar, borderColor: palette.separator },
              ]}
            >
              <Pressable
                onPress={() => {
                  void handleCopySelection();
                }}
                hitSlop={6}
                style={styles.selectionAction}
                accessibilityRole="button"
                accessibilityLabel="复制选中文字"
              >
                <Copy size={18} color={palette.text} strokeWidth={2} />
                <AppText style={{ color: palette.text, fontSize: 12 }}>复制</AppText>
              </Pressable>

              <Pressable
                onPress={handleSpeakSelection}
                hitSlop={6}
                style={styles.selectionAction}
                accessibilityRole="button"
                accessibilityLabel="从选中位置开始朗读"
              >
                <Headphones size={18} color={palette.text} strokeWidth={2} />
                <AppText style={{ color: palette.text, fontSize: 12 }}>朗读</AppText>
              </Pressable>

              {selectionHighlight ? (
                <Pressable
                  onPress={() => handleOpenSelectionHighlightEditor(selectionHighlight)}
                  hitSlop={6}
                  style={styles.selectionAction}
                  accessibilityRole="button"
                  accessibilityLabel="编辑划线"
                >
                  <Pencil size={18} color={theme.colors.accent} strokeWidth={2} />
                  <AppText style={{ color: theme.colors.accent, fontSize: 12 }}>编辑</AppText>
                </Pressable>
              ) : (
                <Pressable
                  onPress={handleOpenCreateHighlight}
                  disabled={!!session.pendingCatalog}
                  hitSlop={6}
                  style={[styles.selectionAction, session.pendingCatalog && { opacity: 0.45 }]}
                  accessibilityRole="button"
                  accessibilityLabel={
                    session.pendingCatalog ? '目录加载完成后可划线' : '为选中文字划线'
                  }
                >
                  <Highlighter size={18} color={palette.text} strokeWidth={2} />
                  <AppText style={{ color: palette.text, fontSize: 12 }}>划线</AppText>
                </Pressable>
              )}

              {enabledDictRules.length > 0 ? (
                <Pressable
                  onPress={handleDictSelection}
                  hitSlop={6}
                  style={styles.selectionAction}
                  accessibilityRole="button"
                  accessibilityLabel="用词典查询选中文字"
                >
                  <BookOpen size={18} color={palette.text} strokeWidth={2} />
                  <AppText style={{ color: palette.text, fontSize: 12 }}>词典</AppText>
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => {
                  webReaderRef.current?.clearSelection();
                  setSelection(null);
                }}
                hitSlop={6}
                style={styles.selectionAction}
                accessibilityRole="button"
                accessibilityLabel="取消选择"
              >
                <X size={18} color={palette.mutedText} strokeWidth={2} />
                <AppText style={{ color: palette.mutedText, fontSize: 12 }}>取消</AppText>
              </Pressable>
            </View>
          </View>
        ) : null}

        {highlightEditor?.surface === 'reader' ? (
          <HighlightEditPanel
            key={
              highlightEditor.mode === 'edit'
                ? highlightEditor.highlight.id
                : `${highlightEditor.chapterId}-${highlightEditor.selection.startBlock}-${highlightEditor.selection.startOffset}-${highlightEditor.selection.endBlock}-${highlightEditor.selection.endOffset}`
            }
            title={highlightEditor.mode === 'edit' ? '编辑划线' : '新建划线'}
            chapterTitle={
              highlightEditor.mode === 'create'
                ? highlightEditor.chapterTitle
                : (chapterTitles.get(highlightEditor.highlight.chapterId) ??
                  currentChapter?.title ??
                  '')
            }
            excerpt={
              highlightEditor.mode === 'edit'
                ? highlightEditor.highlight.text
                : highlightEditor.selection.text
            }
            initialColor={
              highlightEditor.mode === 'edit' ? highlightEditor.highlight.color : 'yellow'
            }
            initialStyle={
              highlightEditor.mode === 'edit' ? highlightEditor.highlight.style : 'background'
            }
            initialNote={highlightEditor.mode === 'edit' ? highlightEditor.highlight.note : null}
            onClose={() => setHighlightEditor(null)}
            onSave={handleHighlightEditorSave}
            onDelete={highlightEditor.mode === 'edit' ? handleHighlightEditorDelete : undefined}
          />
        ) : null}

        <ActionSheet<string>
          visible={dictSheetOpen}
          title="选择词典"
          options={dictOptions}
          onSelect={(id) => {
            const rule = enabledDictRules.find((item) => item.id === id);

            if (rule) {
              runDictQuery(rule, dictKeyword);
            } else {
              setDictSheetOpen(false);
            }
          }}
          onClose={() => setDictSheetOpen(false)}
        />

        {reviewState ? (
          <ChapterCommentsPanel
            key={`${reviewState.kind}:${reviewState.uri}:${reviewState.paraIndex ?? ''}:${currentChapter?.id ?? ''}`}
            uri={reviewState.uri}
            kind={reviewState.kind}
            paraIndex={reviewState.paraIndex}
            paraData={reviewState.paraData}
            sourceId={session?.book.format === 'online' ? session.book.sourceId : null}
            bookTitle={session?.book.title ?? null}
            bookAuthor={session?.book.author ?? null}
            bookUrl={session?.book.originUrl ?? null}
            chapterTitle={currentChapter?.title ?? null}
            chapterUrl={currentChapter?.url ?? null}
            chapterIndex={currentChapter?.index ?? null}
            onClose={() => setReviewState(null)}
          />
        ) : null}

        {extrasOpen && currentChapter ? (
          <ChapterExtrasSheet
            chapterTitle={currentChapter.title}
            lyric={currentChapter.lyric}
            danmaku={currentChapter.danmaku}
            onClose={() => setExtrasOpen(false)}
            audioPlayer={isAudioBook ? chapterAudio.player : null}
            getCurrentTime={isVideoBook ? readExtrasVideoTime : undefined}
            onSeek={isAudioBook ? chapterAudio.seek : undefined}
            danmakuSettings={danmakuPrefs.settings}
            onDanmakuSettingsChange={danmakuPrefs.update}
            palette={palette}
            accent={theme.colors.accent}
          />
        ) : null}

        {videoOverlay ? (
          overlayPlayback.pending ? (
            <Modal
              visible
              transparent
              animationType="fade"
              onRequestClose={() => setVideoOverlay(null)}
            >
              <View style={[styles.centered, { backgroundColor: 'rgba(0, 0, 0, 0.4)' }]}>
                <ActivityIndicator color={palette.mutedText} />
              </View>
            </Modal>
          ) : (
            <VideoPlayerOverlay
              key={`${videoOverlay.url}:${videoOverlay.isFloat ? 'float' : 'full'}`}
              url={videoOverlay.url}
              title={videoOverlay.title}
              isFloat={videoOverlay.isFloat}
              headers={overlayPlayback.headers}
              headerError={overlayPlayback.error}
              palette={palette}
              accent={theme.colors.accent}
              onClose={() => setVideoOverlay(null)}
              onOpenExternal={openVideoInBrowser}
              onError={handleVideoPlayerError}
              onPlayStart={handleVideoPlayStart}
            />
          )
        ) : null}

        {viewerImage ? (
          <ReaderImageViewer image={viewerImage} onClose={() => setViewerImage(null)} />
        ) : null}

        {toolbarMotion.mountedMode && !videoFullscreen && !autoReadPageOpen && !selection ? (
          <ReaderToolbars
            mode={toolbarMotion.mountedMode}
            visible={toolbarMode !== null}
            reduceMotion={toolbarMotion.reduceMotion}
            topBar={
              <View
                collapsable={false}
                pointerEvents="box-none"
                style={[
                  styles.topBar,
                  {
                    paddingTop: insets.top,
                    paddingLeft: Math.max(insets.left, theme.spacing.lg),
                    paddingRight: Math.max(insets.right, theme.spacing.lg),
                  },
                ]}
              >
                <ReaderEdgeFade
                  color={palette.background}
                  solidRatio={
                    (insets.top + READER_GLASS_CONTROL_SIZE) /
                    (insets.top + READER_GLASS_CONTROL_SIZE + TOP_BAR_FADE_HEIGHT)
                  }
                />

                <ReaderGlass
                  dark={toolbarDark}
                  veil={toolbarVeil}
                  borderColor={palette.separator}
                  interactive
                  style={styles.glassCircle}
                >
                  <ReaderGlassButton
                    symbol="chevron.left"
                    weight="semibold"
                    color={palette.text}
                    label="返回"
                    onPress={goBack}
                    style={styles.glassCircleButton}
                  />
                </ReaderGlass>

                <View style={styles.topTitle}>
                  <AppText
                    numberOfLines={1}
                    style={{ color: palette.text, fontSize: 15, fontWeight: '600' }}
                  >
                    {session?.book.title ?? '阅读'}
                  </AppText>
                  {currentChapter?.title ? (
                    <AppText numberOfLines={1} style={{ color: palette.mutedText, fontSize: 12 }}>
                      {currentChapter.title}
                    </AppText>
                  ) : null}
                </View>

                {visibleTopActions.length > 0 ? (
                  <ReaderGlass
                    dark={toolbarDark}
                    veil={toolbarVeil}
                    borderColor={palette.separator}
                    interactive
                    style={styles.glassCapsule}
                  >
                    {visibleTopActions.map((action) => {
                      if (action === 'refresh') {
                        return (
                          <ReaderGlassButton
                            key={action}
                            symbol="arrow.clockwise"
                            color={palette.text}
                            label="重新加载本章"
                            loading={refreshing}
                            disabled={refreshing}
                            onPress={() => {
                              void refreshChapter();
                            }}
                            style={styles.topActionButton}
                          />
                        );
                      }

                      if (action === 'switchSource') {
                        return (
                          <ReaderGlassButton
                            key={action}
                            symbol="arrow.left.arrow.right"
                            color={palette.text}
                            label="换源"
                            onPress={() => {
                              void openSwitchSource();
                            }}
                            style={styles.topActionButton}
                          />
                        );
                      }

                      if (action === 'favorite') {
                        return (
                          <ReaderGlassButton
                            key={action}
                            symbol={isFavorite ? 'star.fill' : 'star'}
                            color={isFavorite ? theme.colors.accent : palette.text}
                            label={isFavorite ? '取消收藏本书' : '收藏本书'}
                            selected={isFavorite}
                            disabled={favoriteBusy || !session}
                            onPress={() => {
                              void handleToggleFavorite();
                            }}
                            style={styles.topActionButton}
                          />
                        );
                      }

                      if (action === 'replace') {
                        return (
                          <ReaderGlassButton
                            key={action}
                            symbol="eraser.fill"
                            color={replaceTotalHits > 0 ? theme.colors.accent : palette.text}
                            label={
                              replaceTotalHits > 0
                                ? `替换净化，本章替换 ${replaceTotalHits} 处`
                                : '替换净化'
                            }
                            selected={replacePanelOpen}
                            onPress={() => {
                              setReplacePanelOpen(true);
                              void loadReplaceRules();
                            }}
                            style={styles.topActionButton}
                          />
                        );
                      }

                      return (
                        <ReaderGlassButton
                          key={action}
                          symbol={currentBookmark ? 'bookmark.fill' : 'bookmark'}
                          color={currentBookmark ? theme.colors.accent : palette.text}
                          label={currentBookmark ? '移除本章书签' : '为本章添加书签'}
                          selected={Boolean(currentBookmark)}
                          disabled={bookmarkBusy || !currentChapter || !!session.pendingCatalog}
                          onPress={() => {
                            void handleToggleBookmark();
                          }}
                          style={styles.topActionButton}
                        />
                      );
                    })}
                  </ReaderGlass>
                ) : (
                  <View style={styles.topBarSpacer} />
                )}
              </View>
            }
            maxHeight={bottomBarMaxHeight}
            dark={toolbarDark}
            veil={toolbarVeil}
            onSearch={hasSearchableText ? openSearch : undefined}
            onProgressHeightChange={setBottomBarHeight}
            toolbar={renderReadingTools()}
            settings={{
              palette,
              eyeCareStrength,
              onEyeCareChange: setEyeCareStrength,
              autoReadActive,
              onToggleAutoRead: toggleAutoRead,
              onOpenAutoReadSettings: openAutoReadPanel,
            }}
            audio={
              isAudioBook && currentChapter ? (
                <View style={styles.audioBar}>
                  <ChapterAudioBar
                    key={`${currentChapter.id}:${chapterAudioSrc ?? ''}`}
                    chapterTitle={currentChapter.title}
                    src={playableAudioSrc}
                    palette={palette}
                    accent={theme.colors.accent}
                    playing={chapterAudio.playing}
                    error={audioPlayback.error ?? chapterAudio.error}
                    onToggle={handleChapterAudioToggle}
                    player={chapterAudio.player}
                    rate={chapterAudio.rate}
                    onSeek={chapterAudio.seek}
                    onCycleRate={chapterAudio.cycleRate}
                    chapters={session?.chapters ?? []}
                    chapterIndex={chapterIndex}
                    onSelectChapter={(index) => {
                      if (index === chapterIndex) {
                        return;
                      }

                      setAudioAutoPlay(true);
                      void goToChapter(index);
                    }}
                    canPrev={!isFirstChapter}
                    canNext={!isLastChapter}
                    onPrev={() => {
                      if (!isFirstChapter) {
                        setAudioAutoPlay(true);
                        void goToChapter(chapterIndex - 1);
                      }
                    }}
                    onNext={() => {
                      if (!isLastChapter) {
                        setAudioAutoPlay(true);
                        void goToChapter(chapterIndex + 1);
                      }
                    }}
                  />
                </View>
              ) : null
            }
            progress={
              <ChapterProgressBar
                ratio={chapterProgressRatio}
                palette={palette}
                accent={palette.accent}
                disabled={isPaged && totalPages <= 1}
                canPrevious={!isFirstChapter}
                canNext={!isLastChapter}
                onSeek={handleSeekProgress}
                onPrevious={() => {
                  setAutoReadState('off');

                  if (!isFirstChapter) {
                    triggerPageTurnFeedback();
                  }

                  void goToChapter(chapterIndex - 1);
                }}
                onNext={() => {
                  setAutoReadState('off');

                  if (!isLastChapter) {
                    triggerPageTurnFeedback();
                  }

                  void goToChapter(chapterIndex + 1);
                }}
              />
            }
          />
        ) : null}
        <AutoReadSettingsBar
          visible={autoReadPageOpen}
          reduceMotion={toolbarMotion.reduceMotion}
          maxHeight={bottomBarMaxHeight}
          colors={panelColors}
          veil={toolbarVeil}
          state={autoReadState}
          mode={autoReadPreference}
          scrolling={autoReadMode === 'scroll'}
          seconds={autoReadSeconds}
          sleepMinutes={sleepMinutes}
          sleepUntil={sleepUntil}
          onClose={closeAutoReadPanel}
          onToggle={toggleAutoRead}
          onTogglePause={toggleAutoReadPause}
          onModeChange={setAutoReadMode}
          onSecondsChange={setAutoReadSeconds}
          onSleepChange={handleSleepChange}
        />
      </View>

      <Modal transparent animationType="slide" visible={catalogOpen} onRequestClose={closeCatalog}>
        <View
          style={[
            styles.catalogOverlay,
            {
              backgroundColor: palette.scrim,
              paddingLeft: insets.left,
              paddingRight: insets.right,
            },
          ]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={closeCatalog} accessible={false} />

          <View
            style={[
              styles.catalogSheet,
              {
                height: catalogHeight,
                maxWidth: theme.layout.maxContentWidth,
                paddingBottom: insets.bottom,
                backgroundColor: palette.background,
                borderTopLeftRadius: theme.radius.sheet,
                borderTopRightRadius: theme.radius.sheet,
              },
            ]}
          >
            <ReaderCatalogHeader
              book={session.book}
              colors={catalogColors}
              tab={catalogTab}
              counts={{
                catalog: totalChapters,
                bookmarks: bookmarkState?.bookId === bookId ? bookmarks.length : undefined,
                highlights:
                  highlightListState?.bookId === bookId ? highlightList.length : undefined,
              }}
              busy={Boolean(session.pendingCatalog) || catalogBusy || cacheBusy}
              menuOpen={catalogMenuOpen}
              onToggleMenu={
                (isOnlineBook || isTxtBook) && !session.pendingCatalog
                  ? () => setCatalogMenuOpen((open) => !open)
                  : undefined
              }
              onClose={closeCatalog}
              onChangeTab={setCatalogTab}
            />

            {session.pendingCatalog || activeCatalogLoadError ? (
              <View style={{ paddingHorizontal: theme.layout.cardPadding, paddingVertical: 10 }}>
                {activeCatalogLoadError ? (
                  <>
                    <AppText style={{ color: theme.colors.danger, fontSize: 13 }}>
                      目录解析失败：{activeCatalogLoadError}
                    </AppText>
                    <Pressable onPress={retryCatalogLoad} hitSlop={8} style={{ marginTop: 8 }}>
                      <AppText style={{ color: theme.colors.accent, fontSize: 14 }}>
                        重试目录
                      </AppText>
                    </Pressable>
                  </>
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <ActivityIndicator size="small" color={catalogColors.secondary} />
                    <AppText style={{ color: catalogColors.secondary, fontSize: 13 }}>
                      目录还在解析，已加载 {totalChapters} 章，正文可以继续阅读
                    </AppText>
                  </View>
                )}
              </View>
            ) : null}

            {catalogTab === 'catalog' ? (
              <ReaderCatalogList
                colors={catalogColors}
                chapters={session.chapters}
                chapterIndex={chapterIndex}
                keyword={catalogKeyword}
                onChangeKeyword={setCatalogKeyword}
                collapsed={collapsedBranches}
                onChangeCollapsed={setCollapsedBranches}
                onSelect={(index) => {
                  setCatalogMenuOpen(false);
                  void goToChapter(index, 0);
                }}
              />
            ) : session.pendingCatalog ? (
              <View style={styles.bookmarkEmpty}>
                <AppText style={{ color: palette.mutedText, fontSize: 14 }}>
                  目录加载完成后即可使用书签和划线
                </AppText>
              </View>
            ) : catalogTab === 'bookmarks' ? (
              bookmarks.length === 0 ? (
                <View
                  style={[styles.bookmarkEmpty, { paddingHorizontal: theme.layout.cardPadding }]}
                >
                  <AppText style={{ color: palette.mutedText, fontSize: 14 }}>还没有书签</AppText>
                  <AppText
                    style={{
                      color: palette.mutedText,
                      fontSize: 12,
                      marginTop: 6,
                      textAlign: 'center',
                    }}
                  >
                    阅读时点右上角的书签图标，即可记住当前章节
                  </AppText>
                </View>
              ) : (
                <FlatList
                  data={bookmarks}
                  keyExtractor={(item) => item.id}
                  contentContainerStyle={{ paddingBottom: insets.bottom + theme.spacing.md }}
                  renderItem={({ item }) => {
                    const chapterTitle =
                      chapterTitles.get(item.chapterId ?? '') ?? `第 ${item.chapterIndex + 1} 章`;

                    return (
                      <View
                        style={[
                          styles.bookmarkRow,
                          {
                            borderBottomColor: palette.separator,
                            paddingHorizontal: theme.layout.cardPadding,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.bookmarkStyleBar,
                            { backgroundColor: getBookmarkStyleColor(item.style) },
                          ]}
                        />

                        <Pressable
                          style={styles.bookmarkInfo}
                          onPress={() => {
                            void goToChapter(item.chapterIndex, 0);
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`跳转到 ${chapterTitle}`}
                        >
                          <AppText numberOfLines={1} style={{ color: palette.text, fontSize: 15 }}>
                            {chapterTitle}
                          </AppText>

                          {item.excerpt ? (
                            <AppText
                              numberOfLines={1}
                              style={{ color: palette.mutedText, fontSize: 12, marginTop: 2 }}
                            >
                              {item.excerpt}
                            </AppText>
                          ) : null}

                          {item.note ? (
                            <AppText
                              numberOfLines={2}
                              style={{ color: palette.text, fontSize: 12, marginTop: 2 }}
                            >
                              备注：{item.note}
                            </AppText>
                          ) : null}

                          <AppText
                            numberOfLines={1}
                            style={{ color: palette.mutedText, fontSize: 11, marginTop: 2 }}
                          >
                            {formatRelativeTime(item.createdAt)}
                          </AppText>
                        </Pressable>

                        <Pressable
                          onPress={() => setEditingBookmark(item)}
                          hitSlop={10}
                          accessibilityRole="button"
                          accessibilityLabel="编辑书签"
                        >
                          <Pencil size={17} color={palette.mutedText} strokeWidth={2} />
                        </Pressable>

                        <Pressable
                          onPress={() => {
                            void handleRemoveBookmark(item);
                          }}
                          hitSlop={10}
                          accessibilityRole="button"
                          accessibilityLabel="删除书签"
                        >
                          <Trash size={18} color={palette.mutedText} strokeWidth={2} />
                        </Pressable>
                      </View>
                    );
                  }}
                />
              )
            ) : highlightList.length === 0 ? (
              <View style={[styles.bookmarkEmpty, { paddingHorizontal: theme.layout.cardPadding }]}>
                <AppText style={{ color: palette.mutedText, fontSize: 14 }}>还没有划线</AppText>
                <AppText
                  style={{
                    color: palette.mutedText,
                    fontSize: 12,
                    marginTop: 6,
                    textAlign: 'center',
                  }}
                >
                  长按正文选中文字，点「划线」即可保存
                </AppText>
              </View>
            ) : (
              <FlatList
                data={highlightList}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ paddingBottom: insets.bottom + theme.spacing.md }}
                renderItem={({ item }) => {
                  const anchorInvalid = highlightResolution.invalidIds.has(item.id);
                  const chapterTitle =
                    chapterTitles.get(item.chapterId) ?? `第 ${item.chapterIndex + 1} 章`;

                  return (
                    <View
                      style={[
                        styles.bookmarkRow,
                        {
                          borderBottomColor: palette.separator,
                          paddingHorizontal: theme.layout.cardPadding,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.bookmarkStyleBar,
                          { backgroundColor: getHighlightColorValue(item.color) },
                        ]}
                      />

                      <Pressable
                        style={styles.bookmarkInfo}
                        onPress={() => handleSelectHighlight(item)}
                        accessibilityRole="button"
                        accessibilityLabel={`跳转到 ${chapterTitle}`}
                      >
                        <AppText numberOfLines={1} style={{ color: palette.text, fontSize: 15 }}>
                          {chapterTitle}
                        </AppText>

                        <AppText
                          numberOfLines={2}
                          style={{ color: palette.mutedText, fontSize: 12, marginTop: 3 }}
                        >
                          {item.text}
                        </AppText>

                        {item.note ? (
                          <AppText
                            numberOfLines={2}
                            style={{ color: palette.text, fontSize: 12, marginTop: 2 }}
                          >
                            备注：{item.note}
                          </AppText>
                        ) : null}

                        <AppText style={{ color: palette.mutedText, fontSize: 11, marginTop: 2 }}>
                          {getHighlightStyleLabel(item.style)}
                          {anchorInvalid ? ' · 当前排版下无法定位' : ''}
                        </AppText>
                      </Pressable>

                      <Pressable
                        onPress={() => handleOpenCatalogHighlightEditor(item)}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel="编辑划线"
                      >
                        <Pencil size={17} color={palette.mutedText} strokeWidth={2} />
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          void handleRemoveHighlightFromList(item);
                        }}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel="删除划线"
                      >
                        <Trash size={18} color={palette.mutedText} strokeWidth={2} />
                      </Pressable>
                    </View>
                  );
                }}
              />
            )}

            {catalogMenuOpen ? (
              <>
                <Pressable
                  style={StyleSheet.absoluteFill}
                  onPress={() => setCatalogMenuOpen(false)}
                  accessibilityLabel="关闭更多操作"
                />

                <ScrollView
                  style={[
                    styles.catalogMenu,
                    {
                      top: 64,
                      maxHeight: catalogHeight - insets.bottom - 76,
                      right: theme.spacing.md,
                      backgroundColor: palette.background,
                      borderColor: palette.separator,
                    },
                  ]}
                >
                  {canEditBookContent ? (
                    <>
                      <Pressable
                        onPress={() => {
                          setCatalogMenuOpen(false);
                          void openContentEditor();
                        }}
                        disabled={contentText === null}
                        style={styles.catalogMenuItem}
                        accessibilityRole="button"
                        accessibilityLabel="编辑本章正文"
                      >
                        <FilePenLine
                          size={18}
                          color={contentText === null ? palette.mutedText : palette.text}
                          strokeWidth={2}
                        />
                        <AppText
                          style={{
                            color: contentText === null ? palette.mutedText : palette.text,
                            fontSize: 14,
                          }}
                        >
                          编辑正文
                        </AppText>
                      </Pressable>

                      {isOnlineBook ? (
                        <View
                          style={[
                            styles.catalogMenuDivider,
                            { backgroundColor: palette.separator },
                          ]}
                        />
                      ) : null}
                    </>
                  ) : null}

                  {isOnlineBook ? (
                    <>
                      <Pressable
                        onPress={() => {
                          setCatalogMenuOpen(false);
                          void handleCacheAll();
                        }}
                        disabled={catalogBusy || cacheBusy}
                        style={styles.catalogMenuItem}
                        accessibilityRole="button"
                        accessibilityLabel="缓存全部章节"
                      >
                        <Download
                          size={18}
                          color={catalogBusy || cacheBusy ? palette.mutedText : palette.text}
                          strokeWidth={2}
                        />
                        <AppText
                          style={{
                            color: catalogBusy || cacheBusy ? palette.mutedText : palette.text,
                            fontSize: 14,
                          }}
                        >
                          {cacheBusy ? (cacheProgress ?? '缓存中') : '缓存全部'}
                        </AppText>
                      </Pressable>

                      <View
                        style={[styles.catalogMenuDivider, { backgroundColor: palette.separator }]}
                      />

                      <Pressable
                        onPress={() => {
                          setCatalogMenuOpen(false);
                          void handleRefreshCatalog();
                        }}
                        disabled={catalogBusy || cacheBusy}
                        style={styles.catalogMenuItem}
                        accessibilityRole="button"
                        accessibilityLabel="更新目录"
                      >
                        <RefreshCw
                          size={18}
                          color={catalogBusy || cacheBusy ? palette.mutedText : palette.text}
                          strokeWidth={2}
                        />
                        <AppText
                          style={{
                            color: catalogBusy || cacheBusy ? palette.mutedText : palette.text,
                            fontSize: 14,
                          }}
                        >
                          更新目录
                        </AppText>
                      </Pressable>

                      <View
                        style={[styles.catalogMenuDivider, { backgroundColor: palette.separator }]}
                      />

                      {payActionAvailable ? (
                        <>
                          <Pressable
                            onPress={() => {
                              setCatalogMenuOpen(false);
                              handlePayAction();
                            }}
                            disabled={catalogBusy || cacheBusy}
                            style={styles.catalogMenuItem}
                            accessibilityRole="button"
                            accessibilityLabel="购买或解锁本章"
                          >
                            <UnlockKeyhole
                              size={18}
                              color={catalogBusy || cacheBusy ? palette.mutedText : palette.text}
                              strokeWidth={2}
                            />
                            <AppText
                              style={{
                                color: catalogBusy || cacheBusy ? palette.mutedText : palette.text,
                                fontSize: 14,
                              }}
                            >
                              购买/解锁
                            </AppText>
                          </Pressable>

                          <View
                            style={[
                              styles.catalogMenuDivider,
                              { backgroundColor: palette.separator },
                            ]}
                          />
                        </>
                      ) : null}

                      {customButtonAvailable ? (
                        <>
                          <Pressable
                            onPress={() => {
                              setCatalogMenuOpen(false);
                              void handleSourceCustomButton(false);
                            }}
                            onLongPress={() => {
                              setCatalogMenuOpen(false);
                              void handleSourceCustomButton(true);
                            }}
                            disabled={catalogBusy || cacheBusy}
                            style={styles.catalogMenuItem}
                            accessibilityRole="button"
                            accessibilityLabel="执行书源自定义按钮操作，长按为长按回调"
                          >
                            <MousePointerClick
                              size={18}
                              color={catalogBusy || cacheBusy ? palette.mutedText : palette.text}
                              strokeWidth={2}
                            />
                            <AppText
                              style={{
                                color: catalogBusy || cacheBusy ? palette.mutedText : palette.text,
                                fontSize: 14,
                              }}
                            >
                              书源按钮
                            </AppText>
                          </Pressable>

                          <View
                            style={[
                              styles.catalogMenuDivider,
                              { backgroundColor: palette.separator },
                            ]}
                          />
                        </>
                      ) : null}

                      {isAudioBook || isVideoBook ? (
                        <>
                          <Pressable
                            onPress={() => {
                              setCatalogMenuOpen(false);
                              void handleCopyPlayUrl();
                            }}
                            disabled={catalogBusy || cacheBusy}
                            style={styles.catalogMenuItem}
                            accessibilityRole="button"
                            accessibilityLabel="复制播放地址"
                          >
                            <Copy
                              size={18}
                              color={catalogBusy || cacheBusy ? palette.mutedText : palette.text}
                              strokeWidth={2}
                            />
                            <AppText
                              style={{
                                color: catalogBusy || cacheBusy ? palette.mutedText : palette.text,
                                fontSize: 14,
                              }}
                            >
                              复制播放地址
                            </AppText>
                          </Pressable>

                          <View
                            style={[
                              styles.catalogMenuDivider,
                              { backgroundColor: palette.separator },
                            ]}
                          />
                        </>
                      ) : null}

                      <Pressable
                        onPress={() => {
                          setCatalogMenuOpen(false);
                          Alert.alert(
                            '清除缓存',
                            '将清除在线书未手动编辑的正文缓存，下次阅读时重新下载；手动编辑过的章节会保留。',
                            [
                              { text: '取消', style: 'cancel' },
                              {
                                text: '清除',
                                style: 'destructive',
                                onPress: () => {
                                  void handleClearContentCache();
                                },
                              },
                            ],
                          );
                        }}
                        disabled={catalogBusy || cacheBusy}
                        style={styles.catalogMenuItem}
                        accessibilityRole="button"
                        accessibilityLabel="清除正文缓存"
                      >
                        <Trash2
                          size={18}
                          color={catalogBusy || cacheBusy ? palette.mutedText : palette.text}
                          strokeWidth={2}
                        />
                        <AppText
                          style={{
                            color: catalogBusy || cacheBusy ? palette.mutedText : palette.text,
                            fontSize: 14,
                          }}
                        >
                          清除缓存
                        </AppText>
                      </Pressable>
                    </>
                  ) : null}
                </ScrollView>
              </>
            ) : null}
          </View>

          {editingBookmark ? (
            <BookmarkEditPanel
              key={editingBookmark.id}
              bookmark={editingBookmark}
              chapterTitle={
                chapterTitles.get(editingBookmark.chapterId ?? '') ??
                `第 ${editingBookmark.chapterIndex + 1} 章`
              }
              onClose={() => setEditingBookmark(null)}
              onSaved={handleBookmarkSaved}
              onDeleted={handleBookmarkDeleted}
            />
          ) : null}

          {highlightEditor?.surface === 'catalog' && highlightEditor.mode === 'edit' ? (
            <HighlightEditPanel
              key={highlightEditor.highlight.id}
              title="编辑划线"
              chapterTitle={
                chapterTitles.get(highlightEditor.highlight.chapterId) ??
                `第 ${highlightEditor.highlight.chapterIndex + 1} 章`
              }
              excerpt={highlightEditor.highlight.text}
              initialColor={highlightEditor.highlight.color}
              initialStyle={highlightEditor.highlight.style}
              initialNote={highlightEditor.highlight.note}
              onClose={() => setHighlightEditor(null)}
              onSave={handleHighlightEditorSave}
              onDelete={handleHighlightEditorDelete}
            />
          ) : null}
        </View>
      </Modal>

      <Modal
        visible={searchOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={closeSearch}
      >
        <View style={{ flex: 1, backgroundColor: palette.background }}>
          <View
            style={[
              styles.modalHeader,
              { borderBottomColor: palette.separator, paddingHorizontal: theme.spacing.xl },
            ]}
          >
            <View>
              <AppText style={{ color: palette.text, fontSize: 17, fontWeight: '600' }}>
                搜索正文
              </AppText>
              <AppText style={{ color: palette.mutedText, fontSize: 12, marginTop: 2 }}>
                本章直接查找，全书只搜索已缓存章节
              </AppText>
            </View>

            <Pressable
              onPress={closeSearch}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="关闭搜索"
            >
              <X size={20} color={palette.text} strokeWidth={2} />
            </Pressable>
          </View>

          <View
            style={{
              flexDirection: 'row',
              paddingHorizontal: theme.spacing.lg,
              paddingTop: theme.spacing.md,
            }}
          >
            <View
              style={[
                styles.searchInputWrap,
                { backgroundColor: palette.toolbar, borderColor: palette.separator },
              ]}
            >
              <SymbolView name="magnifyingglass" size={16} tintColor={palette.mutedText} />

              <TextInput
                value={searchKeyword}
                onChangeText={setSearchKeyword}
                autoFocus
                placeholder="搜索本章或全书正文"
                placeholderTextColor={palette.mutedText}
                returnKeyType="search"
                style={[styles.searchInput, { color: palette.text }]}
              />

              {searchKeyword.length > 0 ? (
                <Pressable
                  onPress={() => setSearchKeyword('')}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="清空关键词"
                >
                  <X size={16} color={palette.mutedText} strokeWidth={2} />
                </Pressable>
              ) : null}
            </View>
          </View>

          <View
            style={{
              paddingHorizontal: theme.spacing.lg,
              paddingTop: theme.spacing.md,
              paddingBottom: theme.spacing.sm,
            }}
          >
            <SegmentedControl
              options={[
                { value: 'chapter', label: '本章' },
                { value: 'book', label: '全书' },
              ]}
              value={searchScope}
              onChange={setSearchScope}
            />
          </View>

          {searchScope === 'chapter' ? (
            <View style={{ flex: 1 }}>
              <View
                style={{
                  paddingHorizontal: theme.spacing.lg,
                  paddingBottom: theme.spacing.sm,
                }}
              >
                {chapterSearch &&
                chapterSearch.query === searchKeyword.trim() &&
                chapterSearch.total > 0 ? (
                  <View style={styles.searchNavRow}>
                    <AppText style={{ color: palette.text, fontSize: 13 }}>
                      第 {chapterSearch.index + 1} / {chapterSearch.total} 处
                    </AppText>

                    <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
                      <Pressable
                        onPress={() => handleSearchStep(-1)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel="上一处命中"
                      >
                        <ChevronLeft size={20} color={palette.text} strokeWidth={2} />
                      </Pressable>

                      <Pressable
                        onPress={() => handleSearchStep(1)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel="下一处命中"
                      >
                        <ChevronRight size={20} color={palette.text} strokeWidth={2} />
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <AppText style={{ color: palette.mutedText, fontSize: 13 }}>
                    {searchKeyword.trim().length === 0
                      ? '输入关键词后自动搜索本章正文'
                      : chapterSearch
                        ? '本章没有找到匹配内容'
                        : '正在搜索本章'}
                  </AppText>
                )}
              </View>

              {chapterSearch &&
              chapterSearch.query === searchKeyword.trim() &&
              chapterSearch.items.length > 0 ? (
                <FlatList
                  data={chapterSearch.items}
                  keyExtractor={(item, index) => `${item.block}-${item.offset}-${index}`}
                  style={{ flex: 1 }}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={{ paddingBottom: insets.bottom + theme.spacing.lg }}
                  renderItem={({ item, index }) => {
                    const active = index === chapterSearch.index;

                    return (
                      <Pressable
                        onPress={() => handleSelectChapterHit(index)}
                        accessibilityRole="button"
                        accessibilityLabel={`定位到第 ${index + 1} 处命中`}
                        style={({ pressed }) => [
                          styles.searchResultRow,
                          {
                            borderBottomColor: palette.separator,
                            backgroundColor: pressed ? palette.separator : 'transparent',
                            paddingHorizontal: theme.spacing.lg,
                          },
                        ]}
                      >
                        <AppText
                          numberOfLines={2}
                          style={{
                            color: active ? theme.colors.accent : palette.text,
                            fontSize: 13,
                          }}
                        >
                          {item.excerpt}
                        </AppText>
                      </Pressable>
                    );
                  }}
                />
              ) : null}
            </View>
          ) : bookSearching ? (
            <View style={[styles.searchLoading, { paddingHorizontal: theme.spacing.lg }]}>
              <ActivityIndicator size="small" color={palette.mutedText} />
              <AppText style={{ color: palette.mutedText, fontSize: 13 }}>
                正在搜索已缓存章节
              </AppText>
            </View>
          ) : searchError ? (
            <AppText
              style={{
                color: theme.colors.danger,
                fontSize: 13,
                paddingHorizontal: theme.spacing.lg,
                paddingBottom: theme.spacing.lg,
              }}
            >
              {searchError}
            </AppText>
          ) : !bookSearch ? (
            <AppText
              style={{
                color: palette.mutedText,
                fontSize: 13,
                paddingHorizontal: theme.spacing.lg,
                paddingBottom: theme.spacing.lg,
              }}
            >
              输入关键词后自动搜索本书已缓存的章节正文
            </AppText>
          ) : bookSearch.totalHits === 0 ? (
            <AppText
              style={{
                color: palette.mutedText,
                fontSize: 13,
                paddingHorizontal: theme.spacing.lg,
                paddingBottom: theme.spacing.lg,
              }}
            >
              {bookSearch.searchedChapters === 0
                ? '本书还没有缓存正文，可先在目录里缓存章节'
                : `已搜索 ${bookSearch.searchedChapters} 个缓存章节，没有找到匹配内容`}
            </AppText>
          ) : (
            <>
              <AppText
                style={{
                  color: palette.mutedText,
                  fontSize: 12,
                  paddingHorizontal: theme.spacing.lg,
                  paddingBottom: theme.spacing.xs,
                }}
              >
                已搜索 {bookSearch.searchedChapters} 个缓存章节 · {bookSearch.totalHits} 处命中
              </AppText>

              <FlatList
                data={bookSearch.chapters}
                keyExtractor={(item, index) => `${item.chapterId}-${index}`}
                style={{ flex: 1 }}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: insets.bottom + theme.spacing.lg }}
                renderItem={({ item }) => (
                  <Pressable
                    onPress={() => handleSelectBookHit(item)}
                    accessibilityRole="button"
                    accessibilityLabel={`跳转到 ${item.title}`}
                    style={({ pressed }) => [
                      styles.searchResultRow,
                      {
                        borderBottomColor: palette.separator,
                        backgroundColor: pressed ? palette.separator : 'transparent',
                        paddingHorizontal: theme.spacing.lg,
                      },
                    ]}
                  >
                    <View style={styles.searchResultHead}>
                      <AppText
                        numberOfLines={1}
                        style={{ color: palette.text, fontSize: 14, flex: 1 }}
                      >
                        {item.title}
                      </AppText>

                      <AppText style={{ color: palette.mutedText, fontSize: 11 }}>
                        本章 {item.total} 处
                      </AppText>
                    </View>

                    {item.snippets.map((snippet, index) => (
                      <AppText
                        key={`${item.chapterId}-${index}`}
                        numberOfLines={2}
                        style={{ color: palette.mutedText, fontSize: 12, marginTop: 3 }}
                      >
                        {snippet.excerpt}
                      </AppText>
                    ))}
                  </Pressable>
                )}
              />
            </>
          )}
        </View>
      </Modal>

      {readerProgressAreaVisible && tts.active && !playerVisible && !selection && !ttsOpen ? (
        <TtsBar
          book={session.book}
          palette={ttsPalette}
          timeline={tts.timeline}
          paragraph={currentSpeechParagraph}
          left={insets.left + 14}
          bottom={Math.max(bottomBarHeight, insets.bottom + 96) + 10}
          paused={tts.paused}
          onToggle={toggleSpeechPause}
          onStop={stopSpeech}
          onOpenFullscreen={() => setTtsFullscreenOpen(true)}
        />
      ) : null}

      {playerVisible ? (
        <TtsFullscreen
          book={session.book}
          chapters={session.chapters}
          chapterIndex={chapterIndex}
          chapterCount={session.chapters.length}
          palette={ttsPalette}
          paragraph={currentSpeechParagraph}
          paragraphs={ttsParagraphs}
          timeline={tts.timeline}
          rate={speechRate}
          paused={tts.paused}
          switching={ttsSwitching}
          voice={
            needsEngineSetup
              ? { name: '未配置', detail: speechEngine === 'mimo' ? '小米 MiMo' : 'HTTP 接口' }
              : voiceInfo(speechEngine, selectedVoice.id, selectedVoice.name)
          }
          sleepUntil={sleepUntil}
          musicEnabled={bgmEnabled && !!activeBgmTrack}
          onSettings={openTtsPanel}
          onToggle={toggleSpeechPause}
          onChapter={playSpeechChapter}
          onSeek={seekSpeech}
          onClose={() => {
            setChromeMode('hidden');
            setTtsFullscreenOpen(false);
          }}
        />
      ) : null}

      <TtsPanel
        initialPage={ttsPage}
        voicePreview={tts.voicePreview}
        visible={ttsOpen}
        palette={ttsPalette}
        bottomInset={insets.bottom}
        active={tts.active}
        engine={speechEngine}
        voiceId={speechVoiceId}
        edgeVoiceId={edgeVoiceId}
        mimoVoiceId={mimoVoiceId}
        mimoConfigured={mimoKey.status === 'saved'}
        httpTtsEngines={httpTtsEngines}
        httpTtsEngineId={httpTtsEngineId}
        rate={speechRate}
        preloadCount={preloadCount}
        onPreloadChange={setSpeechPreload}
        readAloudByPage={readAloudByPage}
        sleepMinutes={sleepMinutes}
        sleepUntil={sleepUntil}
        onToggle={handleTtsToggle}
        onEngineChange={handleTtsEngineChange}
        onVoiceChange={setSpeechVoiceId}
        onEdgeVoiceChange={setEdgeVoiceId}
        onMimoVoiceChange={setMimoVoiceId}
        onHttpTtsEngineChange={handleHttpTtsEngineChange}
        onManageEngines={handleManageEngines}
        onRateChange={setSpeechRate}
        onReadAloudByPageChange={handleReadAloudByPageChange}
        onSleepChange={handleSleepChange}
        onClose={() => setTtsOpen(false)}
      />

      <ReplaceHitsPanel
        visible={replacePanelOpen}
        palette={palette}
        bottomInset={insets.bottom}
        hits={replaceHits}
        totalHits={replaceTotalHits}
        disabledRules={disabledReplaceRules}
        onToggleDisabled={(ruleId, disabled) => setReplaceRuleDisabled(bookId, ruleId, disabled)}
        onManage={() => {
          setReplacePanelOpen(false);
          router.push('/replace-rules');
        }}
        onClose={() => setReplacePanelOpen(false)}
      />

      {editorTarget ? (
        <ChapterContentEditor
          key={editorTarget.chapterId}
          chapterTitle={editorTarget.chapterTitle}
          initialContent={editorTarget.content}
          editedByUser={editorTarget.editedByUser}
          saving={editorSaving}
          restoring={editorRestoring}
          onCancel={() => {
            if (!editorSaving && !editorRestoring) {
              setEditorTarget(null);
            }
          }}
          onSave={(value) => {
            void handleEditorSave(value);
          }}
          onRestore={() => {
            void handleEditorRestore();
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  pageHost: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  pageTurnSurface: {
    ...StyleSheet.absoluteFill,
    overflow: 'visible',
  },
  pagedBody: {
    flex: 1,
  },
  videoBody: {
    flex: 1,
    backgroundColor: '#000000',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: TOP_BAR_FADE_HEIGHT,
  },
  topTitle: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  topBarSpacer: {
    width: READER_GLASS_CONTROL_SIZE,
  },
  glassCircle: {
    width: READER_GLASS_CONTROL_SIZE,
    height: READER_GLASS_CONTROL_SIZE,
    borderRadius: READER_GLASS_CONTROL_SIZE / 2,
  },
  glassCircleButton: {
    width: READER_GLASS_CONTROL_SIZE,
  },
  glassCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    height: READER_GLASS_CONTROL_SIZE,
    paddingHorizontal: 2,
    borderRadius: READER_GLASS_CONTROL_SIZE / 2,
  },
  topActionButton: {
    width: 40,
  },
  audioBar: {
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 6,
  },
  autoReadCardDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 6,
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  catalogOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  catalogSheet: {
    width: '100%',
    overflow: 'hidden',
  },
  catalogMenu: {
    position: 'absolute',
    minWidth: 172,
    paddingVertical: 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    zIndex: 12,
    shadowColor: '#000000',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
  },
  catalogMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  catalogMenuDivider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 12,
  },
  bookmarkRow: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  bookmarkStyleBar: {
    width: 3,
    alignSelf: 'stretch',
    borderRadius: 2,
  },
  bookmarkInfo: {
    flex: 1,
  },
  bookmarkBadge: {
    position: 'absolute',
    zIndex: 2,
  },
  bookmarkEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
  },
  searchInputWrap: {
    flex: 1,
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 0,
  },
  searchNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  searchLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 20,
  },
  searchResultRow: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchResultHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  selectionBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 8,
  },
  selectionInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000000',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
  },
  selectionAction: {
    minWidth: 64,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
});
