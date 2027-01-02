/**
 * 颜色 Token。
 *
 * 取值对齐 iOS 系统语义色（systemGroupedBackground / label / separator 等），
 * 页面与组件只能通过 useAppTheme() 读取，禁止硬编码色值。
 */

export type ColorSchemeName = 'light' | 'dark';

export interface ThemeColors {
  /** 页面基础背景，对应 systemGroupedBackground */
  background: string;
  /** 卡片与内容块背景，对应 secondarySystemGroupedBackground */
  surface: string;
  /** 更高一层的内容块背景 */
  surfaceElevated: string;
  /** 输入框、分段控件轨道等填充色 */
  fill: string;
  /** 分隔线，对应 separator */
  separator: string;
  /** 主文字，对应 label */
  label: string;
  /** 次要文字，对应 secondaryLabel */
  secondaryLabel: string;
  /** 三级文字与占位符，对应 tertiaryLabel */
  tertiaryLabel: string;
  /** 品牌主色，取 Apple Books 书卷橙 */
  accent: string;
  /** 主色的低饱和背景，用于选中态与标记 */
  accentSoft: string;
  /** 主色背景上的文字颜色 */
  onAccent: string;
  /** 进行中、成功状态 */
  success: string;
  /** 警告状态 */
  warning: string;
  /** 危险操作 */
  danger: string;
  /** 底部 Tab 栏背景 */
  tabBar: string;
  /** 弹层蒙层 */
  overlay: string;
  /** 阴影颜色 */
  shadow: string;
}

const lightColors: ThemeColors = {
  background: '#F2F2F7',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  fill: '#ECECF0',
  separator: '#D9D9DE',
  label: '#1C1C1E',
  secondaryLabel: '#6C6C70',
  tertiaryLabel: '#A1A1A6',
  accent: '#E5523B',
  accentSoft: '#FBE7E2',
  onAccent: '#FFFFFF',
  success: '#2E9E5B',
  warning: '#B26A00',
  danger: '#D93A2B',
  tabBar: '#FBFBFD',
  overlay: 'rgba(0, 0, 0, 0.32)',
  shadow: 'rgba(0, 0, 0, 0.08)',
};

const darkColors: ThemeColors = {
  background: '#000000',
  surface: '#1C1C1E',
  surfaceElevated: '#2C2C2E',
  fill: '#2C2C2E',
  separator: '#38383A',
  label: '#F5F5F7',
  secondaryLabel: '#98989F',
  tertiaryLabel: '#6C6C70',
  accent: '#FF7A63',
  accentSoft: '#3A201B',
  onAccent: '#1C1C1E',
  success: '#3DD68C',
  warning: '#FFB340',
  danger: '#FF6961',
  tabBar: '#161618',
  overlay: 'rgba(0, 0, 0, 0.56)',
  shadow: 'rgba(0, 0, 0, 0.45)',
};

export const palettes: Record<ColorSchemeName, ThemeColors> = {
  light: lightColors,
  dark: darkColors,
};

export function getColors(scheme: ColorSchemeName): ThemeColors {
  return palettes[scheme];
}

/** 启动时跟随系统外观，背景与 app.json 的原生启动屏保持一致。 */
export const startupColors = {
  light: {
    background: '#FBF7F0',
    label: '#492F23',
    secondaryLabel: '#756052',
    accent: '#A3422E',
    onAccent: '#FFFFFF',
  },
  dark: {
    background: '#171411',
    label: '#F6E5D1',
    secondaryLabel: '#CEBBA9',
    accent: '#FFAA83',
    onAccent: '#291B14',
  },
} as const;

/**
 * 书籍封面占位配色。没有真实封面时按索引取色，保证书架视觉不单调。
 * 这些色值与浅色/深色主题均保持足够的文字对比度。
 */
export const coverTones: readonly string[] = [
  '#C4553F',
  '#3F6E7A',
  '#4C6B4F',
  '#6B5580',
  '#8A6A3C',
  '#44607A',
];

/** 「我的」页的图片题字和三个快捷入口。 */
export const profileInks = {
  light: {
    onImage: { label: '#403326', secondaryLabel: '#615141' },
    bookmark: '#C95540',
    highlight: '#D88925',
    folder: '#788E44',
  },
  dark: {
    onImage: { label: '#E5EAF0', secondaryLabel: '#B8C3D1' },
    bookmark: '#F38D79',
    highlight: '#F5B85F',
    folder: '#ACC47B',
  },
} as const;

/** 印在封布上的文字、书脊与木料反光。书封材质独立于纸面，夜间仍保留原书配色。 */
export const bookMaterials = {
  title: '#FFFAEA',
  foil: '#FFE7B9',
  frame: 'rgba(255, 232, 184, 0.62)',
  pageEdge: 'rgba(0, 0, 0, 0.30)',
  pages: { light: '#F3E5C8', dark: '#A39278' },
  // 横梁书名随木纹明暗取色，避免自定义纸面的正文色给刻痕染色。
  engraving: {
    light: {
      ink: '#4D2B15',
      shadow: 'rgba(32, 12, 3, 0.52)',
      highlight: 'rgba(255, 249, 222, 0.88)',
    },
    dark: {
      ink: '#F4D6A6',
      shadow: 'rgba(19, 9, 3, 0.95)',
      highlight: 'rgba(255, 235, 194, 0.46)',
    },
  },
} as const;
