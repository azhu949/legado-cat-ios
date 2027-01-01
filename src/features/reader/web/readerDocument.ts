/**
 * WebView 正文文档。
 *
 * 分页交给浏览器的 CSS 多栏排版：容器高度等于可视高度，列宽等于可视宽度，
 * 内容按列自动流动，不会出现半行或页面底部被裁。
 *
 * 结构：
 * - #base 显示底页，#leaf 显示覆盖页或卷页的平直部分；
 * - 每个纸面都按同样的列宽排版，先定位单页，再投影到卷轴上；
 * - 段评是行内元素，占用真实宽度，行末放不下时自然换行。
 *
 * 三种模式：
 * - slide：长卷整体平移，当前页与目标页同时移动；
 * - cover：底层长卷停在目标页，上层只显示当前页并跟手移出；
 * - simulation：沿倾斜圆柱卷起较早的一页，向前翻时反向展开。
 */
export const READER_DOCUMENT = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<style>
:root {
  --bg: #f7f1e3;
  --bg-image: none;
  --bg-veil: rgba(251, 248, 241, 0.72);
  --text: #2b2b2b;
  --muted: #8a8a8a;
  --shadow: #000000;
  --font-family: -apple-system, "PingFang SC", "Noto Sans CJK SC", sans-serif;
  --font-size: 18px;
  --line-height: 29px;
  --pad-x: 20px;
  --card-inset: max(12px, var(--pad-x));
  --para-gap: 12px;
  --first-line-indent: 2em;
  --text-align: justify;
  --letter-spacing: 0em;
  --title-scale: 1.22;
  --title-weight: 600;
  --page-width: 100vw;
  --paper-top: 0px;
  --paper-bottom: 0px;
  --paper-left: 0px;
  --paper-right: 0px;
  --footer-space: 0px;
  --content-height: calc(100vh - var(--paper-top) - var(--paper-bottom) - var(--footer-space));
  --column-gap: calc(var(--paper-left) + var(--paper-right));
  --tts-text: #b45309;
}
* {
  box-sizing: border-box;
  -webkit-tap-highlight-color: transparent;
}
html, body {
  margin: 0;
  padding: 0;
  height: 100%;
  overflow: hidden;
  background: var(--bg);
}
body {
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
  -webkit-text-size-adjust: 100%;
}
#stage {
  position: absolute;
  left: 0;
  top: 0;
  right: 0;
  bottom: var(--footer-space);
  overflow: hidden;
  background-color: var(--bg);
  background-image: linear-gradient(var(--bg-veil), var(--bg-veil)), var(--bg-image);
  background-size: cover, cover;
  background-position: center, center;
  background-repeat: no-repeat, no-repeat;
  touch-action: none;
}
#base, #leaf, #turn, #turnBend, #turnBackFace, #turnShade {
  position: absolute;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  overflow: hidden;
}
#base {
  z-index: 1;
}
#leaf {
  display: none;
  z-index: 2;
}
#leaf, #turnBend, #turnBackFace {
  background-color: var(--bg);
  background-image: linear-gradient(var(--bg-veil), var(--bg-veil)), var(--bg-image);
  background-size: cover, cover;
  background-position: center, center;
  background-repeat: no-repeat, no-repeat;
}
#track, #leafTrack, #bendTrack, #backTrack, #otherTrack {
  /* 多栏纸面必须保持一个视口宽度。依赖 auto 宽度时，WebKit 在纸面
     经过 3D 投影后会重新计算列盒，左右半页会出现没有正文的空洞。 */
  width: var(--page-width);
  min-width: var(--page-width);
  max-width: var(--page-width);
  height: 100%;
  /* 只缩进排版区域。外层纸面、折痕与投影共用完整视口，横屏时列距补齐两侧安全区。 */
  padding: var(--paper-top) var(--paper-right) var(--paper-bottom) var(--paper-left);
  -webkit-column-width: var(--page-width);
  column-width: var(--page-width);
  -webkit-column-gap: var(--column-gap);
  column-gap: var(--column-gap);
  -webkit-column-fill: auto;
  column-fill: auto;
  will-change: transform;
}
#otherTrack {
  display: none;
  position: absolute;
  inset: 0;
}
.chapter-title {
  margin: 0 var(--pad-x) calc(var(--para-gap) * 1.6);
  font-family: var(--font-family);
  font-size: calc(var(--font-size) * var(--title-scale));
  line-height: 1.45;
  font-weight: var(--title-weight);
  color: var(--text);
  break-inside: avoid;
  page-break-inside: avoid;
}
.chapter-icon-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  vertical-align: middle;
  min-width: 44px;
  min-height: 44px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  color: inherit;
  background: transparent;
  font: inherit;
  cursor: pointer;
  -webkit-appearance: none;
  appearance: none;
}
.block-image-action, .inline-image {
  font: inherit;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  max-width: 100%;
  -webkit-appearance: none;
  appearance: none;
}
.chapter-icon-action:focus-visible, .block-image-action:focus-visible, .inline-image:focus-visible {
  outline: 2px solid currentColor;
}
.chapter-icon-action:active { opacity: 0.65; }
.chapter-title-icon, .chapter-review-icon {
  display: inline-block;
  height: calc(var(--font-size) * var(--title-scale));
  width: auto;
  max-width: calc(var(--font-size) * var(--title-scale) * 1.6);
  margin-right: 0.35em;
  vertical-align: -0.12em;
  border-radius: 4px;
  object-fit: contain;
  break-inside: avoid;
}
.chapter-review-icon {
  margin: 0 0 0 0.35em;
  max-width: 2.6em;
}
.chapter-icon-action .actionable { margin: 0; }
.para {
  margin: 0 var(--pad-x) var(--para-gap);
  font-family: var(--font-family);
  font-size: var(--font-size);
  line-height: var(--line-height);
  color: var(--text);
  text-align: var(--text-align);
  letter-spacing: var(--letter-spacing);
  word-break: break-word;
  overflow-wrap: break-word;
  white-space: pre-wrap;
  orphans: 2;
  widows: 2;
}
.para-indent {
  text-indent: var(--first-line-indent);
}
/* 中文排版优化：严格中文断行禁则与行尾标点悬挂；hanging-punctuation 仅 WebKit 生效 */
.cn-typography .para,
.cn-typography .block-heading,
.cn-typography .chapter-title {
  line-break: strict;
  -webkit-line-break: strict;
  hanging-punctuation: allow-end last;
  -webkit-hanging-punctuation: allow-end last;
}
/* 结构化 EPUB 块：标题、引用、图片、表格、列表与分隔线 */
.block-heading {
  margin: 0 var(--pad-x) calc(var(--para-gap) * 1.3);
  font-size: calc(var(--font-size) * var(--title-scale) * 0.95);
  line-height: 1.5;
  font-weight: var(--title-weight);
  text-align: left;
  text-indent: 0;
}
.block-heading-3,
.block-heading-4,
.block-heading-5,
.block-heading-6 {
  font-size: calc(var(--font-size) * var(--title-scale) * 0.87);
}
.block-quote {
  margin: 0 var(--pad-x) var(--para-gap);
  padding-left: 12px;
  border-left: 3px solid var(--separator);
  color: var(--muted);
  text-align: left;
}
.block-image {
  margin: 0 var(--pad-x) var(--para-gap);
  text-align: center;
  break-inside: avoid;
  page-break-inside: avoid;
}
.block-image img {
  width: auto;
  max-width: 100%;
  max-height: calc(var(--content-height) * 0.62);
  height: auto;
  border-radius: 4px;
  cursor: pointer;
  -webkit-touch-callout: none;
  -webkit-user-select: none;
  user-select: none;
  -webkit-user-drag: none;
}
/* 书源 ruleContent.imageStyle：FULL 铺满正文宽度，SINGLE 单图独占一页。
   只调整高度上限、宽度仍按原始比例自适应：写死 width:100% 会把纵向长图压扁。 */
.block-image-full,
.block-image-single {
  margin-left: 0;
  margin-right: 0;
}
.block-image-full img {
  width: auto;
  max-width: 100%;
  max-height: calc(var(--content-height) * 0.8);
}
/* 章末卡片与正文对齐，小页边距下也保留留白。 */
.chapter-card {
  margin: max(10px, var(--para-gap)) var(--card-inset);
  line-height: 0;
}
.chapter-card img,
.bubble-full img,
.bubble-full svg {
  border-radius: 10px;
}
.block-image-single img {
  width: auto;
  max-width: 100%;
  max-height: calc(var(--content-height) * 0.82);
}
.block-image-single {
  page-break-before: always;
  page-break-after: always;
  break-before: column;
  break-after: column;
}
/* 运行时会在正文末尾放置 .track-end 作为页数锚点。章末单图没有后续正文时，
   取消它的 break-after，避免锚点被推到一个没有正文的尾页。 */
.block-image-single-last {
  page-break-after: auto;
  break-after: auto;
}
#stage.scroll-mode .block-image-single {
  break-before: auto;
  break-after: auto;
  page-break-before: auto;
  page-break-after: auto;
}
.block-table {
  margin: 0 var(--pad-x) var(--para-gap);
  break-inside: avoid;
  page-break-inside: avoid;
}
.block-table table {
  width: 100%;
  border-collapse: collapse;
  font-size: calc(var(--font-size) * 0.9);
  line-height: 1.55;
}
.block-table th,
.block-table td {
  border: 1px solid var(--separator);
  padding: 4px 6px;
  text-align: left;
  vertical-align: top;
  word-break: break-word;
}
.block-table th {
  font-weight: 600;
  background: var(--separator);
}
.block-list {
  margin: 0 var(--pad-x) var(--para-gap);
  padding-left: 1.5em;
}
.block-list li {
  margin: 2px 0;
}
.block-divider {
  margin: calc(var(--para-gap) * 1.2) var(--pad-x);
  border: 0;
  border-top: 1px solid var(--separator);
}
/* [newpage] 分页标记：分页模式下另起一页，滚动模式下不占位置 */
.block-pagebreak {
  height: 0;
  margin: 0;
  padding: 0;
  page-break-before: always;
  -webkit-column-break-before: always;
  break-before: column;
}
#stage.scroll-mode .block-pagebreak {
  display: none;
}
/* 朗读高亮只改变文字颜色，不铺背景，避免打断阅读 */
.para-tts {
  color: var(--tts-text);
}
/* 正文搜索：当前命中段落整体高亮，不改动文本节点，避免影响字符定位 */
.para-search {
  background-color: rgba(64, 156, 255, 0.24);
  border-radius: 3px;
}
.bubble {
  display: inline-block;
  vertical-align: -0.18em;
  margin-left: 3px;
  height: 1.2em;
  line-height: 1;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  -webkit-user-select: none;
  user-select: none;
}
.bubble svg,
.bubble img {
  display: block;
  height: 1.2em;
  width: auto;
}
.bubble-label {
  display: inline-block;
  font-size: 0.66em;
  line-height: 1.2em;
  padding: 0 4px;
  border: 1px solid var(--muted);
  border-radius: 3px;
  color: var(--muted);
}
/* 段落评论计数气泡：数字胶囊，与段评/本章说气泡共用点击回调 */
.bubble-count .bubble-label {
  border-radius: 999px;
  padding: 0 5px;
  font-weight: 600;
}
/* 旧版「本章说」位于段落内，只补足两侧缺少的留白。 */
.bubble-full {
  display: block;
  width: auto;
  height: auto;
  margin: 8px calc(var(--card-inset) - var(--pad-x)) 0;
  break-inside: avoid;
}
.bubble-full svg,
.bubble-full img {
  display: block;
  width: 100%;
  height: auto;
}
/* 滚动模式：整章单列纵向滚动，由 #stage 作为滚动容器 */
#stage.scroll-mode {
  overflow-x: hidden;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
  touch-action: pan-y;
}
#stage.scroll-mode #base {
  position: static;
  height: auto;
  overflow: visible;
}
#stage.scroll-mode #track {
  height: auto;
  column-width: auto;
  -webkit-column-width: auto;
  column-count: 1;
  column-gap: 0;
  -webkit-column-gap: 0;
  column-fill: auto;
  -webkit-column-fill: auto;
  transform: none;
  padding-bottom: 36px;
  will-change: auto;
}
#stage.scroll-mode #leaf,
#stage.scroll-mode #turn {
  display: none;
}
.track-end {
  width: 1px;
  height: 1px;
}
/* 页眉与页脚位于正文区域外，只有实际经过它们的折痕和纸背能将其遮住。 */
#paperHeader, #paperFooter {
  display: none;
  position: absolute;
  z-index: 3;
  left: calc(var(--paper-left) + var(--pad-x));
  right: calc(var(--paper-right) + var(--pad-x));
  align-items: center;
  pointer-events: none;
  font: 11px/16px -apple-system, system-ui, sans-serif;
  color: var(--muted);
  white-space: nowrap;
}
#stage.full-paper #paperHeader:not([hidden]),
#paperFooter:not([hidden]) {
  display: grid;
}
#paperHeader {
  bottom: calc(100% - var(--paper-top));
  grid-template-columns: 18px minmax(0, 1fr);
  font-size: 12px;
  line-height: 18px;
  text-align: left;
}
#headerBack {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 100%;
  margin-left: -6px;
  padding: 0;
  border: 0;
  color: inherit;
  background: transparent;
  pointer-events: auto;
}
#headerBack::before {
  content: '';
  position: absolute;
  inset: 0 -8px -6px;
}
#headerBack:active {
  opacity: 0.5;
}
#paperFooter {
  top: calc(100% - var(--paper-bottom) - var(--footer-space));
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
}
#paperFooter.with-auto-read {
  container-type: inline-size;
  left: calc(var(--paper-left) + min(12px, var(--pad-x)));
  right: calc(var(--paper-right) + min(12px, var(--pad-x)));
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  gap: 6px;
}
#footerAutoRead {
  position: relative;
  grid-column: 2;
  height: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--text);
  font: 600 12px/16px -apple-system, system-ui, sans-serif;
  pointer-events: auto;
  touch-action: manipulation;
}
/* 仅向底边留白扩展点击区，不拦截正文末行的触摸。 */
#footerAutoRead::before {
  content: '';
  position: absolute;
  inset: 0 0 auto;
  height: min(44px, calc(var(--paper-bottom) + var(--footer-space)));
}
#footerAutoRead:active {
  opacity: 0.6;
}
#footerAutoRead .capsule {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 24px;
  padding: 0 8px;
  gap: 4px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--text) 8%, transparent);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
}
#footerAutoRead .capsule::after {
  content: '';
  width: 5px;
  height: 5px;
  border-top: 1.5px solid var(--muted);
  border-left: 1.5px solid var(--muted);
  transform: translateY(1px) rotate(45deg);
}
#autoReadRing {
  transform: rotate(-90deg);
}
#autoReadRing[hidden] { display: none; }
@keyframes autoReadCountdown {
  from { stroke-dashoffset: 44; }
  to { stroke-dashoffset: 0; }
}
@media (prefers-reduced-motion: reduce) {
  #autoReadArc { animation: none !important; }
}
#headerTitle, #footerProgress, #footerChapter, #footerBook {
  overflow: hidden;
  text-overflow: ellipsis;
}
#footerBook:not(:empty)::before {
  content: ' · ';
}
#footerDevice:not([hidden]), #footerCharge:not([hidden]) {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
}
/* 窄屏两侧各用两行，仍放在原有的页脚高度内。 */
@container (max-width: 360px) {
  #footerProgress, #footerDevice { line-height: 12px; }
  #footerChapter, #footerBook { display: block; }
  #footerBook:not(:empty)::before { content: none; }
  #footerDevice:not([hidden]) {
    flex-direction: column;
    align-items: flex-end;
    gap: 0;
  }
}
#footerBattery {
  position: relative;
  width: 18px;
  height: 9px;
  padding: 1.5px;
  border: 1px solid currentColor;
  border-radius: 2px;
  margin-right: 3px;
}
#footerBattery::after {
  content: '';
  position: absolute;
  right: -4px;
  top: 50%;
  transform: translateY(-50%);
  width: 2px;
  height: 4px;
  border-radius: 1px;
  background: currentColor;
}
#footerFill {
  display: block;
  height: 100%;
  border-radius: 0.5px;
  background: currentColor;
}
#turn {
  display: none;
  pointer-events: none;
  z-index: 4;
}
/* 整屏纸面模式下卷页层保持完整视口尺寸。正文已经由纸面轨道的内边距
   避开系统栏、页眉与页脚，折痕、纸背底色与投影继续贯穿上下信息区。 */
#turnBend, #turnBackFace {
  transform-origin: 0 0;
  transform-style: preserve-3d;
  -webkit-transform-style: preserve-3d;
  backface-visibility: visible;
  -webkit-backface-visibility: visible;
  will-change: transform;
}
/* 正文窗口固定在当前纸面上，内部多栏轨道可独立平移到任意页。 */
.turn-ink {
  position: absolute;
  inset: 0;
  z-index: 2;
}
#backTrack {
  /* 背面是真实的纸张背侧。反射矩阵会让文字呈现物理翻页时的反向印迹，
     透明度略低于正面，避免背面内容抢过卷轴上的正文。 */
  opacity: 0.72;
  backface-visibility: visible;
  -webkit-backface-visibility: visible;
}
#turnBend::after, #turnBackFace::before, #turnBackFace::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
}
/* 纸面沿圆柱法线逐渐背光，折回来的纸背保留淡色印迹。 */
#turnBend::after {
  background: linear-gradient(var(--curl-angle),
    rgba(0,0,0,0) var(--curl-start),
    rgba(0,0,0,0.05) calc(var(--curl-start) + var(--curl-arc) * 0.46),
    rgba(0,0,0,0.16) calc(var(--curl-start) + var(--curl-arc) * 0.8),
    rgba(0,0,0,0.35) var(--curl-fold));
}
#turnBackFace {
  box-shadow: 0 0 1px rgba(0,0,0,0.24), 0 0 calc(var(--curl-radius) * 0.42) var(--shadow);
}
#turnBackFace::before {
  background: var(--bg);
  opacity: 0.82;
  z-index: 0;
}
#turnBackFace::after {
  background: linear-gradient(var(--curl-angle),
    rgba(0,0,0,0.35) var(--curl-fold),
    rgba(0,0,0,0.11) calc(var(--curl-fold) + var(--curl-radius) * 0.22),
    rgba(255,250,240,0.1) calc(var(--curl-fold) + var(--curl-radius) * 0.68),
    rgba(255,250,240,0) calc(var(--curl-fold) + var(--curl-radius) * 1.35))
    rgba(255,250,240,0.085);
  z-index: 3;
}
#turnShade {
  display: none;
  pointer-events: none;
  background: linear-gradient(var(--curl-angle),
    rgba(0,0,0,0.5) var(--curl-edge),
    rgba(0,0,0,0.23) calc(var(--curl-edge) + var(--curl-radius) * 0.42),
    rgba(0,0,0,0) calc(var(--curl-edge) + var(--curl-radius) * 1.65));
}
#leafShadow {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 30px;
  opacity: 0;
  pointer-events: none;
  z-index: 3;
}
/*
 * 划线高亮与选区绘制层。
 *
 * 固定在视口上方，坐标直接取 Range.getClientRects() 的视口坐标，
 * 不改动正文文本节点，避免破坏分页时按字符二分测量页首的逻辑。
 */
#marks {
  position: fixed;
  left: 0;
  top: 0;
  right: 0;
  bottom: var(--footer-space);
  overflow: hidden;
  pointer-events: none;
  z-index: 6;
}
/* 只在 rects 变化时重绘线条；手柄常驻，避免拖动过程中被重建导致触摸中断 */
#mark-lines {
  position: absolute;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  pointer-events: none;
}
.mark-line {
  position: absolute;
  border-radius: 2px;
  pointer-events: none;
}
.sel-handle {
  position: absolute;
  display: none;
  width: 30px;
  height: 30px;
  border-radius: 15px;
  border: 2px solid rgba(255, 255, 255, 0.92);
  background: #2f7ee0;
  box-shadow: 0 1px 5px rgba(0, 0, 0, 0.32);
  pointer-events: auto;
  touch-action: none;
}
.sel-handle.visible {
  display: block;
}
.sel-handle.dragging {
  transform: scale(1.14);
}
</style>
</head>
<body>
<div id="stage">
  <div id="base">
    <div id="track"></div>
    <div id="otherTrack" aria-hidden="true" inert></div>
    <div id="turnShade" aria-hidden="true"></div>
  </div>
  <div id="leaf" aria-hidden="true" inert>
    <div id="leafTrack"></div>
    <div id="leafShadow"></div>
  </div>
  <header id="paperHeader" hidden>
    <button id="headerBack" type="button" aria-label="返回">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
           stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="m15 18-6-6 6-6"/>
      </svg>
    </button>
    <span id="headerTitle" dir="auto"></span>
  </header>
  <div id="turn" aria-hidden="true" inert>
    <div id="turnBend"><div class="turn-ink"><div id="bendTrack"></div></div></div>
    <div id="turnBackFace"><div class="turn-ink"><div id="backTrack"></div></div></div>
  </div>
</div>
<!-- 与正文滚动区分离，仿真模式下仍在卷纸层下方。 -->
<footer id="paperFooter" hidden>
  <span id="footerProgress"><span id="footerChapter"></span><span id="footerBook"></span></span>
  <button id="footerAutoRead" type="button" hidden>
    <span class="capsule">
      <svg id="autoReadRing" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"
           fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="8" cy="8" r="7" opacity=".2"/>
        <circle id="autoReadArc" cx="8" cy="8" r="7" stroke-dasharray="44"/>
      </svg>
      <span id="autoReadLabel"></span>
    </span>
  </button>
  <span id="footerDevice">
    <span id="footerClock"></span>
    <span id="footerCharge" hidden>
      <span id="footerBattery" aria-hidden="true"><span id="footerFill"></span></span>
      <span id="footerPercent"></span>
    </span>
  </span>
</footer>
<div id="marks"><div id="mark-lines"></div></div>
<script>
(function () {
  'use strict';

  var SETTLE_MS = 210;

  function buildEasing(ms) {
    return 'transform ' + ms + 'ms cubic-bezier(0.22, 0.61, 0.36, 1)';
  }

  var EASING = buildEasing(SETTLE_MS);

  /** 翻页动画时长（毫秒），0 表示无动画；由 RN 侧阅读设置下发 */
  function applyAnimationDuration(value) {
    var duration = typeof value === 'number' && isFinite(value) ? value : 210;
    SETTLE_MS = clamp(Math.round(duration), 0, 600);
    EASING = buildEasing(SETTLE_MS);
  }

  var SWIPE_DISTANCE_RATIO = 0.18;
  var SWIPE_VELOCITY = 1.3;

  /** 横向滑动翻页阈值：distanceRatio 为屏宽比例，velocity 单位为屏宽/秒 */
  function applyGestureThresholds(value) {
    if (!value || typeof value !== 'object') {
      return;
    }

    var ratio =
      typeof value.distanceRatio === 'number' && isFinite(value.distanceRatio)
        ? value.distanceRatio
        : 0.18;
    var velocity =
      typeof value.velocity === 'number' && isFinite(value.velocity) ? value.velocity : 1.3;

    SWIPE_DISTANCE_RATIO = clamp(ratio, 0.02, 0.8);
    SWIPE_VELOCITY = clamp(velocity, 0.05, 10);
  }

  var stage = document.getElementById('stage');
  var base = document.getElementById('base');
  var leaf = document.getElementById('leaf');
  var track = document.getElementById('track');
  var otherTrack = document.getElementById('otherTrack');
  var leafTrack = document.getElementById('leafTrack');
  var leafShadow = document.getElementById('leafShadow');
  var turn = document.getElementById('turn');
  var turnBend = document.getElementById('turnBend');
  var bendTrack = document.getElementById('bendTrack');
  var turnBackFace = document.getElementById('turnBackFace');
  var backTrack = document.getElementById('backTrack');
  var turnShade = document.getElementById('turnShade');
  var pageTracks = [track, leafTrack, bendTrack, backTrack];
  // 跨章时较早一章的末页卷起，较晚一章的首页始终在底层。
  var chapterPaper = null;
  var previewDirection = 0;
  var boundarySequence = 0;
  var turnDirection = 0;
  var markLayer = document.getElementById('marks');
  var noInsets = { top: 0, right: 0, bottom: 0, left: 0 };

  var state = {
    chapterKey: null,
    page: 0,
    total: 1,
    mode: 'slide',
    width: 1,
    height: 1,
    paperInsets: noInsets,
    contentHeight: 0,
    pageAnchor: null,
    reportTurns: false,
    clickActions: [2, 0, 1, 2, 0, 1, 2, 0, 1],
    doubleTapAction: -1,
    longPressAction: 'selection',
    textLength: 1,
    drag: 0,
    rawDrag: 0,
    startX: 0,
    startY: 0,
    startTime: 0,
    // 横滑开始后沿用当时的动画，直到落页或回弹。
    dragMode: null,
    moved: false,
    activeTurn: null,
    ignoreTouch: false,
    layout: 'paged',
    scrollRatio: 0,
    pendingRatio: null,
    scrollScheduled: false,
    boundaryFired: false,
    edgeY: null,
    scrollStart: -1,
    ignoreScrollTouch: false,
    pinLastPage: false,
    pinRatio: null,
    pinUntil: 0,
    autoScrollSpeed: 0,
    touchY: 0
  };

  // 本章搜索状态：matches 记录段落与段内偏移，index 指向当前命中
  var searchState = {
    query: '',
    matches: [],
    index: -1
  };
  var SEARCH_MAX_MATCHES = 600;
  var SEARCH_MAX_ITEMS = 100;
  var SEARCH_EXCERPT_RADIUS = 24;

  /*
   * 划线高亮与自绘选区。
   *
   * 位置统一记录为「段落下标 + 段内字符区间」，与搜索命中同一套坐标；
   * 绘制使用独立的 #marks 图层，正文 DOM 始终保持一个纯文本节点。
   */
  var HIGHLIGHT_COLORS = {
    yellow: { background: 'rgba(240, 196, 70, 0.30)', line: '#E0A800' },
    orange: { background: 'rgba(249, 115, 22, 0.24)', line: '#F97316' },
    green: { background: 'rgba(96, 190, 132, 0.26)', line: '#22C55E' },
    blue: { background: 'rgba(96, 156, 232, 0.26)', line: '#3B82F6' },
    purple: { background: 'rgba(168, 85, 247, 0.24)', line: '#A855F7' },
    pink: { background: 'rgba(236, 72, 153, 0.24)', line: '#EC4899' }
  };
  var SELECTION_COLOR = 'rgba(64, 140, 224, 0.20)';
  var MARK_LINE_LIMIT = 600;
  /** 标签底色单独计数，避免标签多时把划线的绘制额度占满 */
  var TAG_LINE_LIMIT = 400;
  var tagLineCount = 0;
  var WORD_MAX_LENGTH = 80;
  var LONG_PRESS_MS = 420;
  var CJK_BOUNDARY = '，。！？；：、“”‘’（）《》〈〉【】『』「」…—·';

  var highlightState = { items: [] };
  /** 正文内联标签的高亮区间，由 RN 按规则计算后下发 */
  var tagMarkState = { items: [] };
  var CUSTOM_FONT_FAMILY = 'ReadFlowCustomFont';
  var customFontVersion = 0;
  var customFontBytes = null;
  var customFontFace = null;
  var imageWatchToken = 0;
  var imageLayoutTimer = null;
  var selectionState = {
    active: false,
    startBlock: -1,
    startOffset: 0,
    endBlock: -1,
    endOffset: 0,
    text: ''
  };
  var longPressTimer = null;
  var boundaryTap = null;
  var pendingTapTimer = null;
  var pendingTapPoint = null;
  var pendingTapTime = 0;
  var DOUBLE_TAP_MS = 280;
  var DOUBLE_TAP_DISTANCE = 48;
  var dragHandle = null;
  var handleMovePoint = null;
  var handleMoveFrame = 0;
  var marksHidden = false;
  var marksScheduled = false;
  var lineLayer = document.getElementById('mark-lines');
  var startHandle = createHandle('start');
  var endHandle = createHandle('end');

  function buildSearchExcerpt(text, offset, length) {
    var start = Math.max(0, offset - SEARCH_EXCERPT_RADIUS);
    var end = Math.min(text.length, offset + length + SEARCH_EXCERPT_RADIUS);

    return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
  }

  function post(payload) {
    if (window.ReactNativeWebView) {
      if (payload.type === 'boundary' || payload.type === 'page' || payload.type === 'layout' ||
          payload.type === 'scroll' || payload.type === 'ready') {
        payload.contentKey = state.contentKey;
      }
      window.ReactNativeWebView.postMessage(JSON.stringify(payload));
    }
  }

  /** 没有订阅者时，逐帧卷页只在纸面内完成。 */
  function postTurn(phase, direction, progress) {
    if (!state.reportTurns) return;
    turnDirection = phase === 'drag' || phase === 'settle' ? direction : 0;
    post({
      type: 'turn',
      phase: phase,
      direction: direction < 0 ? -1 : 1,
      progress: clamp(progress, 0, 1),
    });
  }

  function finishTurnSignal(commit) {
    if (turnDirection) {
      postTurn(commit ? 'end' : 'cancel', turnDirection, commit ? 1 : 0);
    }
  }

  function backgroundColorOverlay(color) {
    var hex = String(color || '').replace('#', '');

    if (hex.length === 3) {
      hex = hex.replace(/./g, function (part) {
        return part + part;
      });
    }

    if (!/^[0-9a-fA-F]{6}$/.test(hex)) {
      return color || 'transparent';
    }

    return (
      'rgba(' +
      parseInt(hex.slice(0, 2), 16) +
      ', ' +
      parseInt(hex.slice(2, 4), 16) +
      ', ' +
      parseInt(hex.slice(4, 6), 16) +
      ', 0.72)'
    );
  }

  /** 铺底阅读背景图：data 为完整 data URL，null 表示清除 */
  function applyBackgroundImage(data) {
    var root = document.documentElement;
    root.style.setProperty('--bg-image', data ? 'url("' + data + '")' : 'none');
  }

  var autoReadButton = document.getElementById('footerAutoRead');
  var countdownDeadline = 0;

  // 进度环使用实际翻页的截止时间，时钟、电量等更新不重播动画。
  function setAutoReadStatus(auto) {
    autoReadButton.hidden = !auto;
    if (!auto) {
      countdownDeadline = 0;
      return;
    }

    document.getElementById('autoReadLabel').textContent = auto.paused ? '已暂停·设置' : '自动阅读中·设置';
    autoReadButton.setAttribute('aria-label',
      auto.paused ? '自动阅读已暂停，打开自动阅读设置' : '自动阅读中，打开自动阅读设置');

    var deadline = auto.paused ? 0 : auto.deadline;
    var ring = document.getElementById('autoReadRing');
    ring.toggleAttribute('hidden', !deadline);
    ring.style.color = auto.accent;
    if (deadline === countdownDeadline) return;
    countdownDeadline = deadline;
    if (!deadline) return;

    var duration = auto.seconds * 1000;
    var delay = clamp(deadline - Date.now() - duration, -duration, 0);
    var arc = document.getElementById('autoReadArc');
    arc.style.animation = 'none';
    arc.getBoundingClientRect();
    arc.style.animation = 'autoReadCountdown ' + duration + 'ms linear ' + delay + 'ms both';
  }

  function setPaperStatus(info) {
    var header = document.getElementById('paperHeader');
    header.hidden = info.title === null;
    header.style.height = info.height + 'px';
    header.style.marginBottom = info.headerGap + 'px';
    document.getElementById('headerTitle').textContent = info.title;

    var footer = document.getElementById('paperFooter');
    footer.hidden = info.progress === null && !info.autoRead;
    footer.classList.toggle('with-auto-read', Boolean(info.autoRead));
    footer.style.height = info.height + 'px';
    setAutoReadStatus(info.autoRead);
    document.getElementById('footerProgress').hidden = info.progress === null;
    document.getElementById('footerDevice').hidden = info.progress === null;
    if (info.progress === null) return;
    var progress = info.progress.split(' · ');
    document.getElementById('footerChapter').textContent = progress[0];
    document.getElementById('footerBook').textContent = progress[1] || '';
    document.getElementById('footerClock').textContent = info.clock;
    var charge = document.getElementById('footerCharge');
    charge.hidden = typeof info.batteryLevel !== 'number';
    if (!charge.hidden) {
      var percent = Math.round(clamp(info.batteryLevel, 0, 1) * 100) + '%';
      document.getElementById('footerFill').style.width = percent;
      document.getElementById('footerPercent').textContent = percent;
    }
  }

  function applyStyle(style) {
    var root = document.documentElement;
    var insets = style.paperInsets || noInsets;
    state.paperInsets = insets;
    state.reportTurns = Boolean(style.reportTurns);
    stage.classList.toggle('full-paper', Boolean(style.paperInsets));
    root.style.setProperty('--footer-space', (style.footerSpace || 0) + 'px');
    root.style.setProperty('--paper-top', insets.top + 'px');
    root.style.setProperty('--paper-bottom', insets.bottom + 'px');
    root.style.setProperty('--paper-left', insets.left + 'px');
    root.style.setProperty('--paper-right', insets.right + 'px');
    root.style.setProperty('--bg', style.background);
    root.style.setProperty('--bg-veil', backgroundColorOverlay(style.background));
    root.style.setProperty('--text', style.text);
    root.style.setProperty('--muted', style.mutedText);
    root.style.setProperty('--shadow', style.shadow);
    root.style.setProperty('--font-family', style.fontFamily);
    root.style.setProperty('--font-size', style.fontSize + 'px');
    root.style.setProperty('--line-height', style.lineHeight + 'px');
    root.style.setProperty('--pad-x', style.paddingHorizontal + 'px');
    root.style.setProperty('--para-gap', style.paragraphSpacing + 'px');
    root.style.setProperty('--first-line-indent', (style.firstLineIndent || 0) + 'em');
    root.style.setProperty('--text-align', style.fullJustify === false ? 'left' : 'justify');
    root.style.setProperty('--letter-spacing', (style.letterSpacing || 0) + 'em');
    root.classList.toggle('cn-typography', style.chineseTypography === true);
    root.style.setProperty('--title-scale', String(style.titleScale || 1.22));
    root.style.setProperty('--title-weight', String(style.titleWeight || 600));
    root.style.setProperty('--tts-text', style.ttsText || '#b45309');
  }

  function clearCustomFont() {
    ++customFontVersion;
    customFontBytes = null;
    if (customFontFace) {
      document.fonts.delete(customFontFace);
      customFontFace = null;
      layout(true);
    }
  }

  // 在 WebView 内逐块解码到同一个缓冲区。切换字体会清空未完成的传输。
  function appendCustomFont(chunk, offset, size) {
    if (typeof FontFace !== 'function' || !document.fonts) return;
    if (offset === 0) customFontBytes = new Uint8Array(size);
    if (!customFontBytes || customFontBytes.length !== size) return;

    var binary = atob(chunk);
    for (var i = 0; i < binary.length; i++) {
      customFontBytes[offset + i] = binary.charCodeAt(i);
    }
    if (offset + binary.length !== size) return;

    var version = customFontVersion;
    var buffer = customFontBytes.buffer;
    customFontBytes = null;
    var face = new FontFace(CUSTOM_FONT_FAMILY, buffer);

    face
      .load()
      .then(function (loaded) {
        // 切回系统或选了另一种字体后，丢弃迟到的加载结果。
        if (version !== customFontVersion) return;
        if (customFontFace) {
          document.fonts.delete(customFontFace);
        }

        customFontFace = loaded;
        document.fonts.add(loaded);
        layout(true);
      })
      .catch(function () {
        // 字体文件损坏或格式不支持，保持回退字体
      });
  }

  /**
   * 正文插图加载完成前测量出的列数可能偏少（EPUB 图片为 data URL，在线图片为远程地址）。
   * 等本章图片全部加载或失败后重排一次，避免后续页留白。
   */
  function watchImages() {
    var token = ++imageWatchToken;
    if (imageLayoutTimer) {
      clearTimeout(imageLayoutTimer);
      imageLayoutTimer = null;
    }
    var images = track.querySelectorAll('img');

    if (images.length === 0) {
      return;
    }

    var pending = 0;

    function settle() {
      pending -= 1;

      if (pending === 0 && token === imageWatchToken) {
        scheduleImageLayout();
      }
    }

    for (var index = 0; index < images.length; index += 1) {
      var image = images[index];

      if (image.complete) {
        continue;
      }

      pending += 1;
      image.addEventListener('load', settle, { once: true });
      image.addEventListener('error', settle, { once: true });
    }

    if (pending === 0) {
      scheduleImageLayout();
    }
  }

  function scheduleImageLayout() {
    if (imageLayoutTimer) {
      clearTimeout(imageLayoutTimer);
    }

    imageLayoutTimer = window.setTimeout(function () {
      imageLayoutTimer = null;
      layout(true);
    }, 140);
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  /** .para-text 内可能因原书行内样式拆成多个文本节点，这里统一按字符偏移访问 */
  function textNodesOf(container) {
    var nodes = [];

    if (!container) {
      return nodes;
    }

    var walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null, false);

    while (walker.nextNode()) {
      nodes.push(walker.currentNode);
    }

    return nodes;
  }

  function textPointAt(container, offset) {
    var nodes = textNodesOf(container);
    var remaining = Math.max(0, offset);

    for (var i = 0; i < nodes.length; i++) {
      var len = nodes[i].nodeValue ? nodes[i].nodeValue.length : 0;

      if (remaining <= len || i === nodes.length - 1) {
        return { node: nodes[i], offset: Math.min(len, remaining) };
      }

      remaining -= len;
    }

    return null;
  }

  function rangeBetweenOffsets(container, from, to) {
    var start = textPointAt(container, from);
    var end = textPointAt(container, to);

    if (!start || !end) {
      return null;
    }

    var range = document.createRange();
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset);
    return range;
  }

  function offsetWithinTextElement(element, container, offset) {
    if (container && container.nodeType === 3) {
      var nodes = textNodesOf(element);
      var total = 0;

      for (var i = 0; i < nodes.length; i++) {
        if (nodes[i] === container) {
          return total + offset;
        }

        total += nodes[i].nodeValue ? nodes[i].nodeValue.length : 0;
      }
    }

    return element.textContent ? element.textContent.length : 0;
  }

  /** 段内二分查找：返回第一个落在指定页的字符偏移 */
  function firstCharOnPage(container, len, page, trackRect) {
    var low = 0;
    var high = len;

    while (low < high) {
      var mid = Math.floor((low + high) / 2);
      var range = rangeBetweenOffsets(container, mid, Math.min(len, mid + 1));

      if (!range) {
        break;
      }

      var rect = range.getBoundingClientRect();
      var column = Math.floor((rect.left - trackRect.left) / state.width);

      if (column >= page) {
        high = mid;
      } else {
        low = mid + 1;
      }
    }

    return low;
  }

  /**
   * 页首内容：找到第一个结束位置落在本页或本页之后的段落，
   * 返回段落下标和段内字符偏移。跨页段落会给出「本页剩余内容」的起点。
   */
  function pageStartInfo(page) {
    var nodes = track.querySelectorAll('.para[data-block-index]');
    var trackRect = track.getBoundingClientRect();

    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var textNode = node.querySelector('.para-text');
      var blockIndex = parseInt(node.getAttribute('data-block-index'), 10);

      if (!textNode || !textNode.textContent || isNaN(blockIndex)) {
        continue;
      }

      var len = textNode.textContent.length;

      if (len === 0) {
        continue;
      }

      var endRange = rangeBetweenOffsets(textNode, Math.max(0, len - 1), len);

      if (!endRange) {
        continue;
      }

      var endRect = endRange.getBoundingClientRect();
      var endPage = Math.floor((endRect.left - trackRect.left) / state.width);

      if (endPage < page) {
        continue;
      }

      return {
        block: blockIndex,
        offset: Math.min(firstCharOnPage(textNode, len, page, trackRect), len)
      };
    }

    return { block: -1, offset: 0 };
  }

  /**
   * 收集每页页首的段落与段内偏移，供 RN 侧按页切分朗读队列。
   * 从上一页命中的段落继续向后查找，避免每页都从头遍历所有段落。
   */
  function collectPageStarts() {
    var nodes = track.querySelectorAll('.para[data-block-index]');
    var trackRect = track.getBoundingClientRect();
    var starts = [];
    var cursor = 0;

    for (var page = 0; page < state.total; page++) {
      var found = null;
      var nextCursor = cursor;

      for (var i = cursor; i < nodes.length; i++) {
        var node = nodes[i];
        var textNode = node.querySelector('.para-text');
        var blockIndex = parseInt(node.getAttribute('data-block-index'), 10);

        if (!textNode || !textNode.textContent || isNaN(blockIndex)) {
          continue;
        }

        var len = textNode.textContent.length;

        if (len === 0) {
          continue;
        }

        var endRange = rangeBetweenOffsets(textNode, Math.max(0, len - 1), len);

        if (!endRange) {
          continue;
        }

        var endRect = endRange.getBoundingClientRect();
        var endPage = Math.floor((endRect.left - trackRect.left) / state.width);

        if (endPage < page) {
          nextCursor = i + 1;
          continue;
        }

        found = {
          block: blockIndex,
          offset: Math.min(firstCharOnPage(textNode, len, page, trackRect), len)
        };
        nextCursor = endPage === page ? i + 1 : i;
        break;
      }

      cursor = nextCursor;
      starts.push(found || { block: -1, offset: 0 });
    }

    return starts;
  }

  function measure() {
    state.width = Math.max(1, stage.clientWidth || window.innerWidth || 1);
    state.height = Math.max(1, stage.clientHeight || window.innerHeight || 1);
    document.documentElement.style.setProperty('--page-width', state.width + 'px');
  }

  /**
   * 列数按内容末尾标记的实际位置计算。
   * 多栏容器的 scrollWidth 在部分 WebView 上不包含溢出列，
   * 用最后一个元素相对长卷左边缘的横向距离更可靠。
   */
  function pageCount(paper) {
    var ends = paper.querySelectorAll('.track-end');
    var end = ends.length > 0 ? ends[ends.length - 1] : null;

    if (end) {
      var rect = end.getBoundingClientRect();
      var trackRect = paper.getBoundingClientRect();
      var offsetX = rect.left - trackRect.left;
      return Math.max(1, Math.round(offsetX / state.width) + 1, Math.round(paper.scrollWidth / state.width));
    }

    return Math.max(1, Math.ceil(paper.scrollWidth / state.width - 0.0005));
  }

  function isScrollLayout() {
    return state.layout === 'scroll';
  }

  function scrollMetrics() {
    var max = Math.max(0, stage.scrollHeight - stage.clientHeight);
    var top = stage.scrollTop;

    return {
      max: max,
      top: top,
      ratio: max > 0 ? clamp(top / max, 0, 1) : 0
    };
  }

  /** 滚动模式下视口顶部所在的段落，用于朗读起点 */
  function scrollStartInfo() {
    if (!isScrollLayout()) {
      return -1;
    }

    var nodes = track.querySelectorAll('.para[data-block-index]');
    var stageTop = stage.getBoundingClientRect().top;

    for (var i = 0; i < nodes.length; i++) {
      var rect = nodes[i].getBoundingClientRect();

      if (rect.bottom > stageTop + 1) {
        return parseInt(nodes[i].getAttribute('data-block-index'), 10);
      }
    }

    return -1;
  }

  /** 滚动模式下指定滚动位置视口顶部所在的段落，用于翻屏后同步朗读起点 */
  function scrollStartInfoAt(top) {
    if (!isScrollLayout()) {
      return -1;
    }

    var nodes = track.querySelectorAll('.para[data-block-index]');
    var stageTop = stage.getBoundingClientRect().top;
    var currentTop = stage.scrollTop;

    for (var i = 0; i < nodes.length; i++) {
      var rect = nodes[i].getBoundingClientRect();
      var contentBottom = rect.bottom - stageTop + currentTop;

      if (contentBottom > top + 1) {
        return parseInt(nodes[i].getAttribute('data-block-index'), 10);
      }
    }

    return -1;
  }

  function notifyScroll() {
    var metrics = scrollMetrics();
    state.scrollRatio = metrics.ratio;

    post({
      type: 'scroll',
      ratio: metrics.ratio,
      startBlock: state.scrollStart,
      atTop: metrics.top <= 1,
      atBottom: metrics.max > 0 && metrics.top >= metrics.max - 1
    });
  }

  var scrollStartTimer = null;

  /**
   * 视口顶部段落的计算要遍历所有段落，
   * 滚动结束后再算一次，避免长章节每一帧都做 DOM 测量。
   */
  function scheduleScrollStartInfo() {
    if (scrollStartTimer) {
      clearTimeout(scrollStartTimer);
    }

    scrollStartTimer = setTimeout(function () {
      scrollStartTimer = null;

      if (!isScrollLayout()) {
        return;
      }

      state.scrollStart = scrollStartInfo();
      notifyScroll();
    }, 160);
  }

  function scheduleScrollNotify() {
    if (state.scrollScheduled) {
      return;
    }

    state.scrollScheduled = true;
    requestAnimationFrame(function () {
      state.scrollScheduled = false;

      if (isScrollLayout()) {
        notifyScroll();
      }
    });
  }

  var autoScrollFrame = 0;
  var autoScrollLastTs = 0;

  /** 等待判定轻点、长按或拖动时，保留速度并停在按下的位置。 */
  function pauseAutoScrollFrame() {
    if (autoScrollFrame) {
      cancelAnimationFrame(autoScrollFrame);
      autoScrollFrame = 0;
    }

    autoScrollLastTs = 0;
  }

  /** 停掉平滑自动滚动；notify 为 true 时通知 RN 自动阅读已结束 */
  function endAutoScroll(notify) {
    pauseAutoScrollFrame();

    if (state.autoScrollSpeed > 0) {
      state.autoScrollSpeed = 0;

      if (notify) {
        post({ type: 'autoScrollStop' });
      }
    }

    scheduleScrollStartInfo();
  }

  function autoScrollTick(now) {
    if (state.autoScrollSpeed <= 0 || !isScrollLayout()) {
      autoScrollFrame = 0;
      return;
    }

    if (!autoScrollLastTs) {
      autoScrollLastTs = now;
    }

    // 后台恢复或掉帧时限制单帧位移，避免一次滚过一大段
    var dt = Math.min(64, Math.max(0, now - autoScrollLastTs));
    autoScrollLastTs = now;

    var metrics = scrollMetrics();
    var next = Math.min(metrics.max, stage.scrollTop + (state.autoScrollSpeed * dt) / 1000);

    stage.scrollTop = next;
    scheduleScrollNotify();

    // 本章不足一屏或已到底：结束滚动并交给 RN 切下一章
    if (metrics.max <= 0 || next >= metrics.max - 1) {
      state.autoScrollSpeed = 0;
      autoScrollFrame = 0;
      post({ type: 'boundary', direction: 1 });
      return;
    }

    autoScrollFrame = requestAnimationFrame(autoScrollTick);
  }

  /** 平滑自动滚动，screensPerSecond 表示每秒滚过几屏 */
  function beginAutoScroll(screensPerSecond) {
    if (!isScrollLayout()) {
      return;
    }

    endAutoScroll(false);

    var screens =
      typeof screensPerSecond === 'number' && screensPerSecond > 0 ? screensPerSecond : 0.1;
    state.autoScrollSpeed = Math.max(4, stage.clientHeight * screens);
    autoScrollLastTs = 0;
    autoScrollFrame = requestAnimationFrame(autoScrollTick);
  }

  function scrollToRatio(ratio, animate) {
    var metrics = scrollMetrics();
    var top = clamp(ratio, 0, 1) * metrics.max;
    state.scrollRatio = clamp(ratio, 0, 1);

    if (animate && stage.scrollTo) {
      stage.scrollTo({ top: top, behavior: 'smooth' });
      return;
    }

    stage.scrollTop = top;
  }

  /** 切换分页 / 滚动两套布局，DOM 结构不变，只换 CSS 与滚动容器 */
  function applyLayout(layout) {
    // 只有布局类型变化才需要停下自动滚动；同布局换章时让它继续
    if (state.layout !== layout) {
      endAutoScroll(false);
    }

    state.layout = layout;
    state.pinRatio = null;
    stage.style.overflowY = '';
    stage.classList.toggle('scroll-mode', layout === 'scroll');

    if (layout === 'scroll') {
      track.style.transition = 'none';
      track.style.transform = 'none';
      leaf.style.display = 'none';
      hideTurn();
      state.page = 0;
      state.ignoreTouch = false;
      state.boundaryFired = false;
      return;
    }

    stage.scrollTop = 0;
    state.scrollRatio = 0;
  }

  function setShadow(direction, progress) {
    if (direction === 1) {
      leafShadow.style.left = 'auto';
      leafShadow.style.right = '0';
      leafShadow.style.background =
        'linear-gradient(to left, rgba(0,0,0,0.42), rgba(0,0,0,0))';
    } else {
      leafShadow.style.right = 'auto';
      leafShadow.style.left = '0';
      leafShadow.style.background =
        'linear-gradient(to right, rgba(0,0,0,0.42), rgba(0,0,0,0))';
    }
    leafShadow.style.opacity = String(clamp(progress, 0, 1) * 0.9);
  }

  function setClip(element, path) {
    element.style.clipPath = path;
    element.style.webkitClipPath = path;
  }

  function hideTurn() {
    turn.style.display = 'none';
    turnShade.style.display = 'none';
    setClip(leaf, 'none');
    setClip(bendTrack.parentElement, 'none');
    setClip(backTrack.parentElement, 'none');
  }

  // 与 legado-ios 的 ReaderPageTurnView 一致。纵向拉动改变卷轴倾角，
  // 松手后锁定该角度，避免新触摸影响尚未结束的帧。
  function dragInclination() {
    var grab = state.startY / state.height;
    return 2 * grab - 1 + (grab - state.touchY / state.height) * 2.5;
  }

  /**
   * 在纸张原坐标中沿法线 n 量距离。平直部分止于 start，接下来的四分之一
   * 圆弧长为 πr/2，投影宽度为 r。背面从同一条轮廓线 edge 反向展开。
   * 整个卷轴从最远角走到最近角，斜向翻动也能完整覆盖首尾两帧。
   */
  function curlGeometry(fraction, inclination) {
    var width = state.width;
    var height = state.height;
    var angle = Math.min(0.75, Math.atan(width / height)) * clamp(inclination, -1, 1);
    var nx = Math.cos(angle);
    var ny = Math.sin(angle);
    var min = Math.min(0, ny * height);
    var max = nx * width + Math.max(0, ny * height);
    var radius = width * (0.05 + 0.055 * Math.sin(Math.PI * fraction));
    var start = max - (max - min + radius) * fraction;
    return {
      nx: nx, ny: ny, angle: angle, min: min, radius: radius,
      start: start, fold: start + Math.PI * radius / 2, edge: start + radius
    };
  }

  // 先裁原页，再只改变法向距离。切向位置不变，任意角度都不会拉斜整列文字。
  function clipPaper(element, curl, from, to) {
    var extent = state.width + state.height;
    function point(distance, tangent) {
      var x = distance * curl.nx - tangent * curl.ny;
      var y = distance * curl.ny + tangent * curl.nx;
      return x.toFixed(2) + 'px ' + y.toFixed(2) + 'px';
    }
    var polygon = 'polygon(' + [
      point(from, -extent), point(to, -extent), point(to, extent), point(from, extent)
    ].join(',') + ')';
    setClip(element, polygon);
  }

  function projectPaper(element, curl, scale, source, destination) {
    var x = curl.nx;
    var y = curl.ny;
    var offset = destination - scale * source;
    var cross = (scale - 1) * x * y;
    element.style.transform = 'matrix(' + [
      1 + (scale - 1) * x * x, cross, cross, 1 + (scale - 1) * y * y,
      offset * x, offset * y
    ].join(',') + ')';

    // 将屏幕正文区的四角逆投影回纸面。只裁正文窗口，纸背、折痕与阴影仍铺满全屏。
    // 沿法线反解投影距离，切向坐标不变。窗口不随列平移，跨页段落也只裁越界部分。
    var top = state.paperInsets.top;
    var bottom = state.height - state.paperInsets.bottom;
    if (!top && bottom === state.height) return;
    function unproject(px, py) {
      var distance = px * x + py * y;
      var shift = source + (distance - destination) / scale - distance;
      return (px + shift * x).toFixed(2) + 'px ' + (py + shift * y).toFixed(2) + 'px';
    }
    setClip(element.firstElementChild, 'polygon(' + [
      unproject(0, top), unproject(state.width, top),
      unproject(state.width, bottom), unproject(0, bottom)
    ].join(',') + ')');
  }

  function setLeafContent(html) {
    setPaperContent(leafTrack, html);
    setPaperContent(bendTrack, html);
    setPaperContent(backTrack, html);
  }

  function setPaperContent(paper, html) {
    paper.innerHTML = html;
    var end = paper.querySelector('.track-end');
    var last = end ? end.previousElementSibling : paper.lastElementChild;
    if (last && last.classList && last.classList.contains('block-image-single')) {
      last.classList.add('block-image-single-last');
    }
  }

  function clearChapterPaper(replacing) {
    if (!chapterPaper) return;
    if (chapterPaper.direction > 0) {
      otherTrack.style.display = 'none';
      otherTrack.innerHTML = '';
      track.style.visibility = '';
    } else if (!replacing) {
      setLeafContent(track.innerHTML);
    }
    chapterPaper = null;
  }

  // 保留当前正文轨道用于段落定位。只有跨章才临时借用另一章的纸面。
  function showNextChapter(html) {
    setPaperContent(otherTrack, html);
    otherTrack.style.display = 'block';
    track.style.visibility = 'hidden';
    chapterPaper = { direction: 1, front: state.page };
  }

  function previewChapter(contentKey, direction, html) {
    if (contentKey !== state.contentKey || direction !== previewDirection ||
        state.activeTurn || state.dragMode !== 'simulation' ||
        direction * state.rawDrag >= 0 || chapterPaper) return;

    var content = html + '<div class="track-end"></div>';
    if (direction > 0) {
      showNextChapter(content);
    } else {
      setLeafContent(content);
      leaf.style.display = 'block';
      chapterPaper = { direction: -1, front: pageCount(leafTrack) - 1 };
    }
    state.drag = clamp(state.rawDrag, -state.width, state.width);
    renderDuringDrag(state.drag);
  }

  function updateTurn(progress, direction, inclination) {
    // 两个方向翻动的始终是页码较小的那张纸，底页始终静止。
    var target = clamp(state.page + direction, 0, state.total - 1);
    var front = chapterPaper ? chapterPaper.front : Math.min(state.page, target);
    var bottom = chapterPaper ? 0 : Math.max(state.page, target);
    var fraction = direction > 0 ? progress : 1 - progress;
    if (fraction <= 0 || fraction >= 1) {
      hideTurn();
      // 跨章的正面与底页来自不同轨道，首帧不能在底页上查找上一章末页。
      leaf.style.display = chapterPaper && fraction <= 0 ? 'block' : 'none';
      if (chapterPaper && fraction <= 0) placeLeaf(front, 0, false);
      placeBase(!chapterPaper && fraction <= 0 ? front : bottom, false);
      return;
    }

    var curl = curlGeometry(fraction, inclination);
    var extent = state.width + state.height;
    placeBase(bottom, false);
    placeLeaf(front, 0, false);
    bendTrack.style.transform = leafTrack.style.transform;
    backTrack.style.transform = leafTrack.style.transform;
    leafShadow.style.opacity = '0';
    leaf.style.display = 'block';
    turn.style.display = 'block';
    turnShade.style.display = 'block';

    // 相邻面重叠不到一个像素，防止子像素裁剪时底页从接缝透出。
    clipPaper(leaf, curl, -extent, curl.start + 0.5);
    clipPaper(turnBend, curl, curl.start, curl.fold);
    projectPaper(turnBend, curl, 2 / Math.PI, curl.start, curl.start);
    clipPaper(turnBackFace, curl, curl.fold, extent);
    projectPaper(turnBackFace, curl, -1, curl.fold, curl.edge);

    // CSS 渐变从法向投影的最小值起算。纸面使用变换前的坐标，投影使用屏幕坐标。
    var angle = (90 + curl.angle * 180 / Math.PI) + 'deg';
    var radius = curl.radius + 'px';
    turn.style.setProperty('--curl-angle', angle);
    turn.style.setProperty('--curl-radius', radius);
    turn.style.setProperty('--curl-start', (curl.start - curl.min) + 'px');
    turn.style.setProperty('--curl-arc', (curl.fold - curl.start) + 'px');
    turn.style.setProperty('--curl-fold', (curl.fold - curl.min) + 'px');
    turnShade.style.setProperty('--curl-angle', angle);
    turnShade.style.setProperty('--curl-radius', radius);
    turnShade.style.setProperty('--curl-edge', (curl.edge - curl.min) + 'px');
    turnShade.style.opacity = String(0.68 * Math.min(1, fraction * 12, (1 - fraction) * 12));
  }

  function settleCurl(animation, direction, end, inclination, velocity, complete) {
    var start = clamp(-direction * state.drag / state.width, 0, 1);
    var remaining = Math.abs(end - start);
    if (remaining <= 0.001) {
      complete();
      return;
    }

    // 保留用户设置的全程时长。拖动过的距离越长或释放越快，剩余动画越短。
    var duration = Math.max(
      Math.min(110, SETTLE_MS),
      SETTLE_MS * remaining / Math.max(1, Math.abs(velocity) * 0.26)
    );
    var startTime;
    function frame(now) {
      if (state.activeTurn !== animation) return;
      if (startTime === undefined) startTime = now;
      var t = clamp((now - startTime) / duration, 0, 1);
      if (t >= 1) {
        complete();
        return;
      }
      var eased = start === 0 && end === 1 ? t * t * (3 - 2 * t) : 1 - (1 - t) * (1 - t);
      var progress = start + (end - start) * eased;
      updateTurn(progress, direction, inclination);
      postTurn('settle', direction, progress);
      requestAnimationFrame(frame);
    }
    // 首帧同步保持手指离开时的几何，点按时也不会提前闪出底页。
    updateTurn(start, direction, inclination);
    requestAnimationFrame(frame);
  }

  /** 底层长卷停到指定页 */
  function placeBase(page, animate) {
    track.style.transition = animate ? EASING : 'none';
    track.style.transform = 'translate3d(' + (-page * state.width) + 'px, 0, 0)';
  }

  /** 上层长卷固定在当前列，移动裁剪窗口，避免相邻列一起滑入。 */
  function placeLeaf(page, offset, animate) {
    leafTrack.style.transform = 'translate3d(' + (-page * state.width) + 'px, 0, 0)';
    leaf.style.transition = animate ? EASING : 'none';
    leaf.style.transform = 'translate3d(' + offset + 'px, 0, 0)';
  }

  /** 静止态：只显示当前页，上下两层完全对齐 */
  function settle(page, committed) {
    finishTurnSignal(committed);
    previewDirection = 0;
    clearChapterPaper();
    state.page = clamp(page, 0, state.total - 1);
    state.drag = 0;
    state.dragMode = null;
    state.activeTurn = null;
    placeBase(state.page, false);
    placeLeaf(state.page, 0, false);
    leaf.style.display = 'none';
    leafShadow.style.opacity = '0';
    hideTurn();
    showMarks();
    scheduleMarks();
  }

  function renderDuringDrag(offset) {
    if (state.dragMode === 'slide') {
      leaf.style.display = 'none';
      track.style.transition = 'none';
      track.style.transform =
        'translate3d(' + (-state.page * state.width + offset) + 'px, 0, 0)';
      return;
    }

    var direction = offset <= 0 ? 1 : -1;
    var target = clamp(state.page + direction, 0, state.total - 1);

    if (state.dragMode === 'simulation') {
      var progress = Math.abs(offset) / state.width;
      updateTurn(progress, direction, dragInclination());
      postTurn('drag', direction, progress);
      return;
    }

    hideTurn();
    leaf.style.display = 'block';
    if (direction === 1) {
      // 下一页：目标页在底层，当前页向左滑出。
      placeBase(target, false);
      placeLeaf(state.page, offset, false);
    } else {
      // 上一页：当前页在底层，目标页从左侧作为上层进入。
      placeBase(state.page, false);
      placeLeaf(target, -state.width + offset, false);
    }
    setShadow(direction, Math.abs(offset) / state.width);
  }

  function notifyPage(user) {
    var start = pageStartInfo(state.page);
    state.pageAnchor = state.page > 0 && start.block >= 0 ? start : null;
    post({
      type: 'page',
      page: state.page,
      total: state.total,
      startBlock: start.block,
      startOffset: start.offset,
      user: user === true
    });
  }

  function animateTurn(direction, autoAnimation, inclination, velocity) {
    var mode = autoAnimation || state.dragMode || state.mode;
    var target = state.page + direction;
    // 每次翻页单独标识，跳页或重排后，同章旧回调也不能提交页码。
    state.pinLastPage = false;
    var animation = { target: target, user: !autoAnimation, commit: true };

    function completeTurn() {
      if (state.activeTurn !== animation) return;
      settle(target, true);
      notifyPage(animation.user);
    }

    // 翻页后选区坐标失效，先收起并通知 RN
    clearSelection(true);
    hideMarks();
    state.activeTurn = animation;

    // 无动画：直接落到目标页并立即通知页码
    if (SETTLE_MS <= 0) {
      completeTurn();
      return;
    }

    if (mode === 'slide') {
      state.page = target;
      placeBase(target, true);
      window.setTimeout(completeTurn, SETTLE_MS + 10);
      return;
    }

    if (mode === 'simulation') {
      // 音量键和自动阅读没有触点，沿用参考实现的默认起手高度 84%。
      settleCurl(animation, direction, 1, inclination === undefined ? 0.68 : inclination,
        velocity || 0, completeTurn);
      return;
    }

    leaf.style.display = 'block';
    var leafPage = state.page;
    var endOffset;

    if (direction === 1) {
      // 下一页：当前页在上层，从当前跟手位置滑到左侧屏外。
      placeBase(target, false);
      placeLeaf(leafPage, state.drag, false);
      endOffset = -state.width;
    } else {
      // 上一页：上一页在上层，从左侧屏外滑到完整覆盖当前页。
      placeBase(state.page, false);
      leafPage = target;
      placeLeaf(leafPage, -state.width + state.drag, false);
      endOffset = 0;
    }
    setShadow(direction, 1);

    // 先应用松手位置（点按时为 0），再从这里过渡到页外。
    leaf.getBoundingClientRect();
    placeLeaf(leafPage, endOffset, true);
    window.setTimeout(completeTurn, SETTLE_MS + 10);
  }

  function cancelTurn(velocity) {
    // 动画期间忽略的触摸被系统取消时，不打断已经松手的翻页。
    if (state.activeTurn) return;

    var mode = state.dragMode || state.mode;
    if (SETTLE_MS <= 0 || (mode === 'simulation' && !state.drag)) {
      settle(state.page);
      return;
    }

    var rebound = { target: state.page, user: false };
    state.activeTurn = rebound;
    if (mode === 'simulation') {
      settleCurl(rebound, state.drag < 0 ? 1 : -1, 0, dragInclination(), velocity || 0, function () {
        settle(rebound.target);
      });
      return;
    }
    if (mode === 'slide') {
      placeBase(state.page, true);
    } else {
      if (state.drag > 0) {
        // 上一页未达到阈值时，目标页仍在上层，从当前位置退回左侧屏外。
        placeLeaf(clamp(state.page - 1, 0, state.total - 1), -state.width, true);
      } else {
        // 下一页未达到阈值时，当前页回到原位。
        placeLeaf(state.page, 0, true);
      }
    }
    window.setTimeout(function () {
      if (state.activeTurn === rebound) settle(rebound.target);
    }, SETTLE_MS + 10);
  }

  function requestChapter(direction, inclination, velocity) {
    if (state.activeTurn) return;
    // 宿主取回正文前保持松手时的纸面。只有请求被拒绝时才回弹。
    var id = ++boundarySequence;
    state.activeTurn = {
      boundary: id, target: state.page, user: false, direction: direction,
      mode: state.dragMode || state.mode,
      inclination: inclination, velocity: velocity || 0
    };
    post({ type: 'boundary', direction: direction, requestId: id });
  }

  function cancelBoundary(contentKey, id) {
    if (state.contentKey !== contentKey || !state.activeTurn || state.activeTurn.boundary !== id) return;
    var pending = state.activeTurn;
    clearPendingTap();
    state.activeTurn = null;
    if (pending.refresh) {
      pending.refresh.mode = state.mode;
      window.__reader.setContent(pending.refresh);
      return;
    }
    if (pending.relayout) {
      layout(true);
      return;
    }
    cancelTurn();
  }

  function finish(turn, direction, velocity) {
    if (state.activeTurn) {
      return;
    }

    var target = state.page + direction;
    var canCommit = turn && target >= 0 && target < state.total;

    if (!canCommit) {
      requestChapter(direction, dragInclination(), velocity);
      return;
    }

    animateTurn(direction, null, dragInclination(), velocity);
  }

  function goToPage(page) {
    state.pinLastPage = false;
    settle(page);
    notifyPage();
  }

  function clearSearchMarks() {
    for (var i = 0; i < pageTracks.length; i++) {
      var marked = pageTracks[i].querySelectorAll('.para-search');

      for (var j = 0; j < marked.length; j++) {
        marked[j].classList.remove('para-search');
      }
    }
  }

  function applySearchMark(blockIndex) {
    clearSearchMarks();

    if (typeof blockIndex !== 'number' || blockIndex < 0) {
      return;
    }

    for (var i = 0; i < pageTracks.length; i++) {
      var target = pageTracks[i].querySelector(
        '.para[data-block-index="' + blockIndex + '"] .para-text'
      );

      if (target) {
        target.classList.add('para-search');
      }
    }
  }

  /** 在正文中收集所有命中：记录段落、段内偏移与摘要，最多 SEARCH_MAX_MATCHES 条 */
  function collectSearchMatches(query) {
    var needle = query.toLowerCase();
    var matches = [];

    if (!needle) {
      return matches;
    }

    var nodes = track.querySelectorAll('.para[data-block-index] .para-text');

    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var blockNode = node.parentNode;
      var blockIndex = parseInt(blockNode.getAttribute('data-block-index'), 10);

      if (isNaN(blockIndex)) {
        continue;
      }

      var text = node.textContent ? node.textContent : '';
      var haystack = text.toLowerCase();
      var from = 0;

      while (matches.length < SEARCH_MAX_MATCHES) {
        var position = haystack.indexOf(needle, from);

        if (position < 0) {
          break;
        }

        matches.push({
          block: blockIndex,
          offset: position,
          excerpt: buildSearchExcerpt(text, position, needle.length)
        });
        from = position + Math.max(1, needle.length);
      }

      if (matches.length >= SEARCH_MAX_MATCHES) {
        break;
      }
    }

    return matches;
  }

  function postSearchResult() {
    var current = searchState.index >= 0 ? searchState.matches[searchState.index] : null;
    var items = [];

    for (var i = 0; i < searchState.matches.length && i < SEARCH_MAX_ITEMS; i++) {
      var match = searchState.matches[i];

      items.push({
        block: match.block,
        offset: match.offset,
        // 截断左侧时，摘要以一个省略号开头。
        matchStart: Math.min(match.offset, SEARCH_EXCERPT_RADIUS + 1),
        excerpt: match.excerpt
      });
    }

    post({
      type: 'search',
      query: searchState.query,
      total: searchState.matches.length,
      index: searchState.index,
      block: current ? current.block : -1,
      offset: current ? current.offset : 0,
      items: items
    });
  }

  function goToSearchIndex(index) {
    var total = searchState.matches.length;

    if (total === 0) {
      searchState.index = -1;
      applySearchMark(-1);
      postSearchResult();
      return;
    }

    searchState.index = ((index % total) + total) % total;

    var match = searchState.matches[searchState.index];

    applySearchMark(match.block);

    if (window.__reader && window.__reader.goToParagraph) {
      window.__reader.goToParagraph(match.block, match.offset);
    }

    postSearchResult();
  }

  function textNodeOf(blockIndex) {
    var block = track.querySelector('.para[data-block-index="' + blockIndex + '"]');
    var node = block ? block.querySelector('.para-text') : null;

    return node && node.textContent ? node : null;
  }

  function isWordBoundary(character) {
    if (!character) {
      return true;
    }

    var code = character.charCodeAt(0);

    // 空白、控制字符与 ASCII 标点
    if (code <= 32) {
      return true;
    }

    if (
      (code >= 33 && code <= 47) ||
      (code >= 58 && code <= 64) ||
      (code >= 91 && code <= 96) ||
      (code >= 123 && code <= 126)
    ) {
      return true;
    }

    return CJK_BOUNDARY.indexOf(character) >= 0;
  }

  /** 以落点字符为中心，向两侧扩展到标点或空白，作为长按选中的初始范围 */
  function wordRangeAt(text, offset) {
    var len = text.length;

    if (len === 0) {
      return { start: 0, end: 0 };
    }

    var index = clamp(offset, 0, len - 1);

    if (isWordBoundary(text.charAt(index))) {
      return { start: index, end: Math.min(len, index + 1) };
    }

    var start = index;
    var end = index + 1;

    while (start > 0 && !isWordBoundary(text.charAt(start - 1)) && index - start < WORD_MAX_LENGTH) {
      start--;
    }

    while (end < len && !isWordBoundary(text.charAt(end)) && end - index < WORD_MAX_LENGTH) {
      end++;
    }

    return { start: start, end: end };
  }

  /** 把触摸点换算成正文段落与段内字符偏移 */
  function caretAtExact(x, y) {
    var range = null;

    if (document.caretRangeFromPoint) {
      range = document.caretRangeFromPoint(x, y);
    } else if (document.caretPositionFromPoint) {
      var position = document.caretPositionFromPoint(x, y);

      if (position) {
        range = document.createRange();
        range.setStart(position.offsetNode, position.offset);
      }
    }

    if (!range || !range.startContainer) {
      return null;
    }

    var container = range.startContainer;
    var element = container.nodeType === 3 ? container.parentNode : container;

    while (element && element !== stage) {
      if (element.classList && element.classList.contains('para-text')) {
        var block = parseInt(element.parentNode.getAttribute('data-block-index'), 10);

        if (!isNaN(block)) {
          return {
            block: block,
            offset: offsetWithinTextElement(element, container, range.startOffset)
          };
        }
      }

      if (element.classList && element.classList.contains('para')) {
        var paraBlock = parseInt(element.getAttribute('data-block-index'), 10);
        var paraText = element.querySelector('.para-text');

        if (!isNaN(paraBlock) && paraText) {
          // 落在段尾空白或段间距时，贴到该段末尾
          return { block: paraBlock, offset: paraText.textContent.length };
        }
      }

      element = element.parentNode;
    }

    return null;
  }

  /**
   * 手柄停在行首/行尾，手指落点常在正文外侧，直接取点会拿不到字符偏移；
   * 以原点为准，失败后沿正文方向逐级扫描，再上下各偏一行覆盖行距。
   */
  function caretAtPoint(x, y, which) {
    var toward = which === 'start' ? 1 : -1;
    var dxs = [20, 40, 60, 80, 120, 160];
    var dys = [0, -14, 14, -28, 28];
    var probes = [[0, 0]];

    for (var i = 0; i < dys.length; i++) {
      for (var j = 0; j < dxs.length; j++) {
        probes.push([dxs[j] * toward, dys[i]]);
      }
    }

    for (var k = 0; k < probes.length; k++) {
      var caret = caretAtExact(x + probes[k][0], y + probes[k][1]);

      if (caret) {
        return caret;
      }
    }

    return null;
  }

  function rectsOfRange(node, start, end) {
    var len = node.textContent ? node.textContent.length : 0;
    var from = clamp(start, 0, len);
    var to = clamp(end, 0, len);

    if (to <= from) {
      return [];
    }

    try {
      var range = rangeBetweenOffsets(node, from, to);

      return range ? range.getClientRects() : [];
    } catch (error) {
      return [];
    }
  }

  function wavyLineImage(color) {
    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="4" viewBox="0 0 8 4">' +
      '<path d="M0 3 Q2 0 4 3 T8 3" fill="none" stroke="' +
      color +
      '" stroke-width="1.3" stroke-linecap="round"/></svg>';

    return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
  }

  function appendMarkLine(rect, colors, style) {
    if (!rect || rect.height < 1 || rect.width < 1) {
      return false;
    }

    if (lineLayer.childElementCount >= MARK_LINE_LIMIT) {
      return false;
    }

    var line = document.createElement('div');
    line.className = 'mark-line';
    line.style.left = Math.round(rect.left) + 'px';
    line.style.width = Math.ceil(rect.width) + 'px';

    var mode = style || 'background';
    var background = colors && colors.background ? colors.background : HIGHLIGHT_COLORS.yellow.background;
    var lineColor = colors && colors.line ? colors.line : HIGHLIGHT_COLORS.yellow.line;

    if (mode === 'underline') {
      line.style.top = Math.round(rect.bottom - 2) + 'px';
      line.style.height = '2px';
      line.style.backgroundColor = lineColor;
      line.style.borderRadius = '1px';
    } else if (mode === 'wavy') {
      line.style.top = Math.round(rect.bottom - 5) + 'px';
      line.style.height = '4px';
      line.style.backgroundImage = wavyLineImage(lineColor);
      line.style.backgroundRepeat = 'repeat-x';
      line.style.backgroundSize = '8px 4px';
      line.style.borderRadius = '0';
    } else if (mode === 'strike') {
      line.style.top = Math.round(rect.top + rect.height / 2 - 1) + 'px';
      line.style.height = '2px';
      line.style.backgroundColor = lineColor;
      line.style.borderRadius = '1px';
    } else {
      line.style.top = Math.round(rect.top) + 'px';
      line.style.height = Math.ceil(rect.height) + 'px';
      line.style.backgroundColor = background;
    }

    lineLayer.appendChild(line);

    return true;
  }

  /** 标签底色单独计数，避免占满划线的绘制额度 */
  function appendTagLine(rect, color) {
    if (!rect || rect.height < 1 || rect.width < 1) {
      return false;
    }

    if (tagLineCount >= TAG_LINE_LIMIT) {
      return false;
    }

    var line = document.createElement('div');
    line.className = 'mark-line';
    line.style.left = Math.round(rect.left) + 'px';
    line.style.top = Math.round(rect.top) + 'px';
    line.style.width = Math.ceil(rect.width) + 'px';
    line.style.height = Math.ceil(rect.height) + 'px';
    line.style.backgroundColor = color;
    lineLayer.appendChild(line);
    tagLineCount += 1;

    return true;
  }

  function createHandle(which) {
    var handle = document.createElement('div');
    handle.className = 'sel-handle';
    handle.setAttribute('data-handle', which);
    handle.addEventListener('touchstart', onHandleStart, { passive: false });
    markLayer.appendChild(handle);

    return handle;
  }

  function placeHandle(handle, left, top) {
    if (!handle) {
      return;
    }

    handle.style.left = Math.round(left) + 'px';
    handle.style.top = Math.round(top) + 'px';
    handle.classList.add('visible');
  }

  function hideHandle(handle) {
    if (handle) {
      handle.classList.remove('visible');
      handle.classList.remove('dragging');
    }
  }

  /** 拖动中的手柄直接跟手，避免按字符边界定位时来回跳 */
  function moveHandleToPointer(handle, point) {
    if (!handle) {
      return;
    }

    handle.style.left = Math.round(clamp(point.x - 15, 2, state.width - 32)) + 'px';
    handle.style.top = Math.round(clamp(point.y - 15, 2, window.innerHeight - 32)) + 'px';
  }

  /**
   * 翻页动画平移的是正文长卷，高亮层固定在视口上无法跟随，
   * 动画期间先整体隐藏，落页后再按新页面位置重绘，避免色块残留在旧位置。
   */
  function hideMarks() {
    if (marksHidden) {
      return;
    }

    marksHidden = true;
    lineLayer.style.visibility = 'hidden';
    hideHandle(startHandle);
    hideHandle(endHandle);
  }

  function showMarks() {
    marksHidden = false;
    lineLayer.style.visibility = '';
  }

  function redrawMarks() {
    if (!markLayer) {
      return;
    }

    lineLayer.innerHTML = '';
    tagLineCount = 0;

    // 标签高亮先画，作为底色；划线与选区随后叠加在上面
    var tagItems = tagMarkState.items;

    for (var tagIndex = 0; tagIndex < tagItems.length; tagIndex++) {
      var tagItem = tagItems[tagIndex];
      var tagNode = tagItem ? textNodeOf(tagItem.block) : null;

      if (!tagNode) {
        continue;
      }

      var tagRects = rectsOfRange(tagNode, tagItem.start, tagItem.end);

      for (var tagRectIndex = 0; tagRectIndex < tagRects.length; tagRectIndex++) {
        if (!appendTagLine(tagRects[tagRectIndex], tagItem.color)) {
          break;
        }
      }
    }

    var items = highlightState.items;

    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var node = item ? textNodeOf(item.block) : null;

      if (!node) {
        continue;
      }

      if (item.text != null) {
        var markText = node.textContent || '';
        var markFrom = clamp(item.start, 0, markText.length);
        var markTo = clamp(item.end, 0, markText.length);

        if (markTo <= markFrom || markText.slice(markFrom, markTo) !== item.text) {
          continue;
        }
      }

      var colors = HIGHLIGHT_COLORS[item.color] || HIGHLIGHT_COLORS.yellow;
      var rects = rectsOfRange(node, item.start, item.end);

      for (var j = 0; j < rects.length; j++) {
        if (!appendMarkLine(rects[j], colors, item.style)) {
          break;
        }
      }
    }

    if (!selectionState.active) {
      hideHandle(startHandle);
      hideHandle(endHandle);
      return;
    }

    var segments = selectionSegments();

    if (segments.length === 0) {
      hideHandle(startHandle);
      hideHandle(endHandle);
      return;
    }

    var firstRect = null;
    var lastRect = null;

    for (var s = 0; s < segments.length; s++) {
      var segment = segments[s];
      var segmentNode = textNodeOf(segment.block);

      if (!segmentNode) {
        continue;
      }

      var segmentRects = rectsOfRange(segmentNode, segment.start, segment.end);

      for (var r = 0; r < segmentRects.length; r++) {
        if (
          !appendMarkLine(
            segmentRects[r],
            { background: SELECTION_COLOR, line: SELECTION_COLOR },
            'background'
          )
        ) {
          break;
        }

        if (!firstRect) {
          firstRect = segmentRects[r];
        }

        lastRect = segmentRects[r];
      }
    }

    if (!firstRect || !lastRect) {
      hideHandle(startHandle);
      hideHandle(endHandle);
      return;
    }

    var pad = 15;

    placeHandle(
      startHandle,
      clamp(firstRect.left - pad, 2, state.width - 32),
      clamp(firstRect.top - pad, 2, window.innerHeight - 32)
    );
    placeHandle(
      endHandle,
      clamp(lastRect.right - pad, 2, state.width - 32),
      clamp(lastRect.bottom - pad, 2, window.innerHeight - 32)
    );
  }

  function scheduleMarks() {
    if (marksScheduled) {
      return;
    }

    marksScheduled = true;
    requestAnimationFrame(function () {
      marksScheduled = false;
      redrawMarks();
    });
  }

  /** 按文档顺序比较两个位置：负数表示前者在前 */
  function comparePosition(aBlock, aOffset, bBlock, bOffset) {
    if (aBlock !== bBlock) {
      return aBlock < bBlock ? -1 : 1;
    }

    if (aOffset !== bOffset) {
      return aOffset < bOffset ? -1 : 1;
    }

    return 0;
  }

  function blockLength(blockIndex) {
    var node = textNodeOf(blockIndex);
    return node && node.textContent ? node.textContent.length : 0;
  }

  /**
   * 把跨段选区拆成逐段片段。
   * 起始段从起点到段末，中间段整段，结束段从段首到终点。
   */
  function selectionSegments() {
    var segments = [];

    if (!selectionState.active) {
      return segments;
    }

    for (var block = selectionState.startBlock; block <= selectionState.endBlock; block++) {
      var node = textNodeOf(block);

      if (!node) {
        continue;
      }

      var len = node.textContent ? node.textContent.length : 0;
      var from = block === selectionState.startBlock ? selectionState.startOffset : 0;
      var to = block === selectionState.endBlock ? selectionState.endOffset : len;

      if (to > from) {
        segments.push({
          block: block,
          start: from,
          end: to,
          text: node.textContent.slice(from, to)
        });
      }
    }

    return segments;
  }

  function refreshSelectionText() {
    var segments = selectionSegments();
    var parts = [];

    for (var i = 0; i < segments.length; i++) {
      parts.push(segments[i].text);
    }

    selectionState.text = parts.join('\\n');
  }

  function postSelection() {
    if (!selectionState.active) {
      post({ type: 'selection', active: false });
      return;
    }

    post({
      type: 'selection',
      active: true,
      startBlock: selectionState.startBlock,
      startOffset: selectionState.startOffset,
      endBlock: selectionState.endBlock,
      endOffset: selectionState.endOffset,
      text: selectionState.text,
      parts: selectionSegments()
    });
  }

  function removeHandleListeners() {
    window.removeEventListener('touchmove', onHandleMove);
    window.removeEventListener('touchend', onHandleEnd);
    window.removeEventListener('touchcancel', onHandleEnd);
  }

  function clearSelection(notify) {
    if (!selectionState.active) {
      return;
    }

    selectionState.active = false;
    selectionState.startBlock = -1;
    selectionState.startOffset = 0;
    selectionState.endBlock = -1;
    selectionState.endOffset = 0;
    selectionState.text = '';
    dragHandle = null;
    removeHandleListeners();
    redrawMarks();

    if (notify !== false) {
      postSelection();
    }
  }

  function beginSelection(x, y) {
    var caret = caretAtPoint(x, y);

    if (!caret) {
      return;
    }

    var node = textNodeOf(caret.block);

    if (!node) {
      return;
    }

    var text = node.textContent ? node.textContent : '';
    var range = wordRangeAt(text, caret.offset);

    if (range.end <= range.start) {
      return;
    }

    selectionState.active = true;
    selectionState.startBlock = caret.block;
    selectionState.startOffset = range.start;
    selectionState.endBlock = caret.block;
    selectionState.endOffset = range.end;
    refreshSelectionText();
    state.ignoreTouch = true;
    redrawMarks();
    postSelection();
  }

  function onHandleStart(event) {
    dragHandle = this.getAttribute('data-handle');
    handleMovePoint = null;
    handleMoveFrame = 0;
    this.classList.add('dragging');

    // 手柄压在正文上，拖动期间退出命中测试，取词才能落到下面的文字
    startHandle.style.pointerEvents = 'none';
    endHandle.style.pointerEvents = 'none';
    event.preventDefault();
    event.stopPropagation();

    window.addEventListener('touchmove', onHandleMove, { passive: false });
    window.addEventListener('touchend', onHandleEnd, { passive: true });
    window.addEventListener('touchcancel', onHandleEnd, { passive: true });
  }

  /** 按最新的手指位置更新选区；一帧最多算一次，避免相邻字符之间来回跳 */
  function applyHandleMove() {
    if (!dragHandle || !handleMovePoint) {
      return;
    }

    var point = handleMovePoint;
    var caret = caretAtPoint(point.x, point.y, dragHandle);

    if (!caret) {
      return;
    }

    var offset = clamp(caret.offset, 0, blockLength(caret.block));
    var changed = false;

    if (dragHandle === 'start') {
      if (
        comparePosition(caret.block, offset, selectionState.endBlock, selectionState.endOffset) < 0
      ) {
        changed =
          caret.block !== selectionState.startBlock || offset !== selectionState.startOffset;
        selectionState.startBlock = caret.block;
        selectionState.startOffset = offset;
      } else {
        // 越过终点时贴到终点的前一个字符，保持起点在终点之前
        var limitBlock = selectionState.endBlock;
        var limitOffset = selectionState.endOffset;

        if (limitOffset > 0) {
          changed =
            limitBlock !== selectionState.startBlock ||
            limitOffset - 1 !== selectionState.startOffset;
          selectionState.startBlock = limitBlock;
          selectionState.startOffset = limitOffset - 1;
        } else if (limitBlock > 0) {
          var previousLength = Math.max(1, blockLength(limitBlock - 1));
          changed =
            limitBlock - 1 !== selectionState.startBlock ||
            previousLength - 1 !== selectionState.startOffset;
          selectionState.startBlock = limitBlock - 1;
          selectionState.startOffset = previousLength - 1;
        }
      }
    } else if (
      comparePosition(caret.block, offset, selectionState.startBlock, selectionState.startOffset) > 0
    ) {
      changed = caret.block !== selectionState.endBlock || offset !== selectionState.endOffset;
      selectionState.endBlock = caret.block;
      selectionState.endOffset = offset;
    } else {
      // 早于起点时贴到起点的后一个字符
      var startLength = blockLength(selectionState.startBlock);

      if (selectionState.startOffset + 1 <= startLength) {
        changed =
          selectionState.endBlock !== selectionState.startBlock ||
          selectionState.startOffset + 1 !== selectionState.endOffset;
        selectionState.endBlock = selectionState.startBlock;
        selectionState.endOffset = selectionState.startOffset + 1;
      } else {
        var nextBlock = selectionState.startBlock + 1;
        var nextLength = blockLength(nextBlock);

        if (nextLength > 0) {
          changed = nextBlock !== selectionState.endBlock || 1 !== selectionState.endOffset;
          selectionState.endBlock = nextBlock;
          selectionState.endOffset = 1;
        }
      }
    }

    if (changed) {
      refreshSelectionText();
      redrawMarks();
    }

    // 手柄贴着手指走，松手后再落到精确的字符边界
    moveHandleToPointer(dragHandle === 'start' ? startHandle : endHandle, point);
  }

  function onHandleMove(event) {
    if (!dragHandle || event.touches.length !== 1) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    handleMovePoint = {
      x: event.touches[0].clientX,
      y: event.touches[0].clientY
    };

    if (handleMoveFrame) {
      return;
    }

    handleMoveFrame = requestAnimationFrame(function () {
      handleMoveFrame = 0;
      applyHandleMove();
    });
  }

  function onHandleEnd() {
    if (handleMoveFrame) {
      cancelAnimationFrame(handleMoveFrame);
      handleMoveFrame = 0;
    }

    // 收尾时再按最后一个点算一次，避免最后一小段移动丢失
    applyHandleMove();

    dragHandle = null;
    handleMovePoint = null;
    startHandle.style.pointerEvents = '';
    endHandle.style.pointerEvents = '';
    startHandle.classList.remove('dragging');
    endHandle.classList.remove('dragging');
    removeHandleListeners();
    postSelection();
    redrawMarks();
  }

  function layout(keepPage, initial, crossing) {
    // 旧章图片或字体到达时不能解除跨章锁，也不能让旧章拖动先回弹。
    if (keepPage && !isScrollLayout() && state.activeTurn && state.activeTurn.boundary) {
      state.activeTurn.relayout = true;
      return;
    }
    measure();

    if (isScrollLayout()) {
      finishTurnSignal(false);
      clearChapterPaper();
      state.total = 1;
      state.page = 0;
      state.pageAnchor = null;
      state.activeTurn = null;

      var targetRatio =
        typeof state.pendingRatio === 'number'
          ? state.pendingRatio
          : keepPage
            ? state.scrollRatio
            : 0;

      state.pendingRatio = null;

      if (keepPage) {
        scrollToRatio(targetRatio, false);
      } else {
        // 新正文刚注入：上一章的惯性滚动还在原生滚动层里，
        // 先隐藏滚动一帧停住它，恢复后再定位；
        // 之后几百毫秒内由 scroll 监听把位置钉在目标上，直到用户触摸
        state.pinRatio = targetRatio;
        state.pinUntil = Date.now() + 600;
        stage.style.overflowY = 'hidden';

        requestAnimationFrame(function () {
          stage.style.overflowY = '';
          scrollToRatio(targetRatio, false);
        });
      }

      // 新章实际滚动在下一帧执行，先按目标位置回传视口首段，供暂停中的朗读定位。
      state.scrollStart = keepPage
        ? scrollStartInfo()
        : scrollStartInfoAt(clamp(targetRatio, 0, 1) * scrollMetrics().max);
      notifyScroll();

      post({
        type: 'layout',
        total: 1,
        page: 0,
        startBlock: state.scrollStart,
        startOffset: 0
      });
      showMarks();
      scheduleMarks();
      return;
    }

    state.total = pageCount(track);
    var pageStarts = collectPageStarts();
    // 图片加载、字体变化或旋转屏幕可能在松手后触发重排。直接落到目标页，
    // 由这次 layout 一并通知翻页来源，避免旧动画重复上报。
    var pendingTurn = keepPage ? state.activeTurn : null;
    var page = pendingTurn ? pendingTurn.target : state.page;
    // 页眉、页脚改变正文高度时，按原页首的文字定位。连续开关沿用同一处文字，避免逐次前移。
    var height = state.height - state.paperInsets.top - state.paperInsets.bottom;
    var anchor = keepPage && !pendingTurn && !state.pinLastPage && height !== state.contentHeight
      ? state.pageAnchor : null;
    state.contentHeight = height;
    if (anchor) {
      for (var i = pageStarts.length - 1; i >= 0; i--) {
        var start = pageStarts[i];
        if (start.block >= 0 && comparePosition(start.block, start.offset, anchor.block, anchor.offset) <= 0) {
          page = i;
          break;
        }
      }
    }
    if (initial) {
      page = initial.ratio > 0
        ? Math.round(clamp(initial.ratio, 0, 1) * (state.total - 1))
        : initial.startPage === 'last' ? state.total - 1 : initial.startPage || 0;
    }
    if (state.pinLastPage) page = state.total - 1;
    if (crossing) {
      state.page = clamp(page, 0, state.total - 1);
      if (crossing.direction < 0) chapterPaper.front = state.page;
      var animation = { target: state.page, user: false, commit: true };
      state.activeTurn = animation;
      hideMarks();
      settleCurl(animation, crossing.direction, 1, crossing.inclination, crossing.velocity, function () {
        settle(animation.target, true);
      });
    } else {
      settle(page, pendingTurn && pendingTurn.commit);
    }

    var pageStart = pageStarts[state.page];
    state.pageAnchor = anchor || (state.page > 0 && pageStart.block >= 0 ? pageStart : null);
    post({
      type: 'layout',
      total: state.total,
      page: state.page,
      user: pendingTurn ? pendingTurn.user : false,
      startBlock: pageStart.block,
      startOffset: pageStart.offset,
      pageStarts: pageStarts
    });
    scheduleMarks();
  }

  function onTouchStart(event) {
    boundaryTap = null;
    if (event.touches.length !== 1) {
      return;
    }

    // 整屏绘制不扩大原来的正文手势区，系统栏、页眉与页脚上的触摸不触发翻页。
    var touch = event.touches[0];
    var insets = state.paperInsets;
    if ((state.activeTurn && !state.activeTurn.boundary) ||
        touch.clientY < insets.top || touch.clientY >= state.height - insets.bottom ||
        touch.clientX < insets.left || touch.clientX >= state.width - insets.right) {
      state.ignoreTouch = true;
      return;
    }

    // 点击正文任意位置先收起选区，长按会重新选中
    if (selectionState.active) {
      clearSelection(true);
    }

    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }

    if (pendingTapTimer) {
      clearTimeout(pendingTapTimer);
      pendingTapTimer = null;
    }

    // 等待邻章时单独记录轻点，保留原来的拖动距离和倾角，供落页或回弹使用。
    if (state.activeTurn) {
      state.ignoreTouch = true;
      if (!isImageTarget(touch.target) && !findBubbleTarget(touch.target)) {
        boundaryTap = { turn: state.activeTurn, x: touch.clientX, y: touch.clientY, time: Date.now() };
      }
      return;
    }

    longPressTimer = window.setTimeout(function () {
      longPressTimer = null;

      if (state.moved || state.activeTurn) {
        return;
      }

      if (isImageTarget(touch.target)) {
        return;
      }

      // 先上报选区，让 RN 在停止自动滚动前保留当前布局。
      var selecting = state.longPressAction === 'selection';
      if (selecting) {
        beginSelection(touch.clientX, touch.clientY);
      }

      if (state.autoScrollSpeed > 0) {
        endAutoScroll(true);
      }
      if (selecting) return;

      clearPendingTap();
      state.ignoreTouch = true;
      performTapAction(state.longPressAction);
    }, LONG_PRESS_MS);

    state.startX = touch.clientX;
    state.startY = touch.clientY;
    state.touchY = touch.clientY;
    state.startTime = Date.now();
    state.dragMode = null;
    state.moved = false;
    state.drag = 0;
    state.rawDrag = 0;

    if (isScrollLayout()) {
      state.ignoreTouch = false;
      state.boundaryFired = false;
      state.edgeY = null;
      state.ignoreScrollTouch = false;
      // 用户主动开始滚动后不再钉住换章时的位置
      state.pinRatio = null;
      if (state.autoScrollSpeed > 0) {
        if (isImageTarget(touch.target) || findBubbleTarget(touch.target)) {
          endAutoScroll(true);
        } else {
          pauseAutoScrollFrame();
        }
      }
      return;
    }

    state.ignoreTouch = false;
  }

  function onTouchMove(event) {
    if (event.touches.length !== 1) {
      return;
    }

    if (boundaryTap && (Math.abs(event.touches[0].clientX - boundaryTap.x) > 10 ||
        Math.abs(event.touches[0].clientY - boundaryTap.y) > 10)) {
      boundaryTap = null;
    }
    if (state.ignoreTouch || state.activeTurn) {
      return;
    }

    var dx = event.touches[0].clientX - state.startX;
    var dy = event.touches[0].clientY - state.startY;

    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
      if (state.autoScrollSpeed > 0) {
        endAutoScroll(true);
      }
      state.moved = true;
      clearPendingTap();

      if (longPressTimer) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
      }
    }

    // 选区激活时忽略翻页手势，避免拖动手柄以外的滑动误触
    if (selectionState.active) {
      return;
    }

    // 滚动模式：原生滚动交给浏览器，只在顶/底继续拖动时切章
    if (isScrollLayout()) {
      // 切章后手指还没抬起时忽略后续拖动，避免连续触发边界
      if (state.ignoreScrollTouch || state.boundaryFired) {
        return;
      }

      var point = event.touches[0];
      var metrics = scrollMetrics();

      if (metrics.top <= 1) {
        if (state.edgeY === null) {
          state.edgeY = point.clientY;
        } else if (point.clientY - state.edgeY > 60) {
          state.boundaryFired = true;
          event.preventDefault();
          post({ type: 'boundary', direction: -1 });
        }
        return;
      }

      if (metrics.max > 0 && metrics.top >= metrics.max - 1) {
        if (state.edgeY === null) {
          state.edgeY = point.clientY;
        } else if (state.edgeY - point.clientY > 60) {
          state.boundaryFired = true;
          event.preventDefault();
          post({ type: 'boundary', direction: 1 });
        }
        return;
      }

      state.edgeY = null;
      return;
    }

    if (!state.dragMode) {
      if (Math.abs(dx) < 12) {
        return;
      }
      state.dragMode = state.mode;
      hideMarks();
    }

    event.preventDefault();

    state.rawDrag = dx;
    state.touchY = event.touches[0].clientY;

    var limited = clamp(dx, -state.width, state.width);

    var direction = dx < 0 ? 1 : -1;
    var atEdge = dx !== 0 && (direction > 0 ? state.page === state.total - 1 : state.page === 0);
    if (chapterPaper && (!atEdge || direction !== chapterPaper.direction)) {
      clearChapterPaper();
    }
    if (!atEdge) {
      previewDirection = 0;
    } else if (!chapterPaper) {
      // 已缓存的邻章可以直接跟手翻动。等待内容或全书已到头时仅露出纸边。
      if (state.dragMode === 'simulation' && previewDirection !== direction) {
        previewDirection = direction;
        post({ type: 'preview', direction: direction, contentKey: state.contentKey });
      }
      limited = clamp(limited * 0.25, -40, 40);
    }

    state.drag = limited;
    renderDuringDrag(limited);
  }

  function findBlockImage(node) {
    var current = node;

    while (current && current !== stage) {
      if (current.classList && (current.classList.contains('chapter-icon-action') ||
          current.classList.contains('inline-image') || current.classList.contains('block-image-action'))) {
        return current.querySelector('img');
      }
      if (current.tagName === 'IMG') {
        var parent = current.parentNode;
        if (parent && parent.classList && (parent.classList.contains('block-image') ||
            parent.classList.contains('inline-image') || parent.classList.contains('block-image-action') ||
            parent.classList.contains('chapter-icon-action'))) {
          return current;
        }

        return null;
      }

      current = current.parentNode;
    }

    return null;
  }

  function isImageTarget(node) {
    return findBlockImage(node) !== null;
  }

  function findBubbleTarget(node) {
    var current = node;

    while (current && current !== stage) {
      // 段评计数气泡的 data-url 为空串，触摸和点击都按属性是否存在判断。
      if (current.hasAttribute && current.hasAttribute('data-url')) {
        return current;
      }
      current = current.parentNode;
    }

    return null;
  }

  /** 点击区域动作按九宫格顺序（左上到右下）规范化，非法值回退默认行为 */
  function normalizeClickActions(actions) {
    var fallback = [2, 0, 1, 2, 0, 1, 2, 0, 1];
    var list = [];

    for (var i = 0; i < 9; i++) {
      var value = actions && actions.length === 9 ? actions[i] : undefined;
      list.push(typeof value === 'number' && isFinite(value) ? value : fallback[i]);
    }

    return list;
  }

  function normalizeDoubleTapAction(value) {
    return typeof value === 'number' && isFinite(value) ? value : -1;
  }

  function normalizeLongPressAction(value) {
    if (value === 'selection') {
      return 'selection';
    }

    return typeof value === 'number' && isFinite(value) ? value : 'selection';
  }

  function clickActionAtPoint(x, y) {
    var rect = stage.getBoundingClientRect();
    var insets = state.paperInsets;
    var width = Math.max(1, rect.width - insets.left - insets.right);
    var height = Math.max(1, rect.height - insets.top - insets.bottom);
    var col = clamp(Math.floor(((x - rect.left - insets.left) / width) * 3), 0, 2);
    var row = clamp(Math.floor(((y - rect.top - insets.top) / height) * 3), 0, 2);
    var actions = state.clickActions || [];
    var action = actions[row * 3 + col];

    return typeof action === 'number' ? action : 0;
  }

  /**
   * 滚动模式按一屏滚动，分页模式按当前翻页动画翻页；
   * 到达章首或章尾时回传 boundary，由 RN 切换章节。
   */
  function flipPageBy(direction) {
    var dir = direction < 0 ? -1 : 1;

    if (isScrollLayout()) {
      // 用户主动翻屏后解除换章时的位置钉住，避免平滑滚动被拉回
      state.pinRatio = null;
      state.pinUntil = 0;
      // 音量键或用户翻屏先停止自动滚动，避免与平滑滚动逐帧竞争
      endAutoScroll(true);

      var metrics = scrollMetrics();

      if (dir < 0 && metrics.top <= 1) {
        post({ type: 'boundary', direction: -1 });
        return;
      }

      if (dir > 0 && (metrics.max <= 0 || metrics.top >= metrics.max - 1)) {
        post({ type: 'boundary', direction: 1 });
        return;
      }

      var stride = Math.max(1, Math.round(stage.clientHeight * 0.85));
      var target = clamp(metrics.top + dir * stride, 0, metrics.max);
      var nextStart = scrollStartInfoAt(target);

      if (stage.scrollTo) {
        stage.scrollTo({ top: target, behavior: 'smooth' });
      } else {
        stage.scrollTop = target;
      }

      scheduleScrollNotify();
      scheduleScrollStartInfo();
      post({ type: 'userTurn', startBlock: nextStart, startOffset: 0 });
      return;
    }

    if (state.activeTurn) {
      return;
    }

    var next = state.page + dir;

    if (next < 0 || next >= state.total) {
      requestChapter(dir, 0.68, 0);
      return;
    }

    animateTurn(dir);
  }

  /**
   * 上翻/下翻动作：分页模式保持原有 finish 行为，
   * 滚动模式按一屏滚动，到章首/章尾自动切章。
   */
  function performPageAction(direction) {
    if (isScrollLayout()) {
      flipPageBy(direction);
      return;
    }

    finish(
      direction > 0 ? state.page < state.total - 1 : state.page > 0,
      direction > 0 ? 1 : -1
    );
  }

  /** 丢弃尚未执行的单击，双击判定或手势被打断时调用 */
  function clearPendingTap() {
    if (pendingTapTimer) {
      clearTimeout(pendingTapTimer);
      pendingTapTimer = null;
    }

    pendingTapPoint = null;
    pendingTapTime = 0;
  }

  function performSingleTap(x, y) {
    if (isScrollLayout()) {
      post({ type: 'chrome' });
      return;
    }

    performTapAction(clickActionAtPoint(x, y));
  }

  /** 单击/双击判定：仅配置了双击动作时延迟单击，等待第二次点击 */
  function handleTapCandidate(x, y) {
    if (state.doubleTapAction === -1) {
      performSingleTap(x, y);
      return;
    }

    var now = Date.now();

    if (pendingTapPoint && now - pendingTapTime <= DOUBLE_TAP_MS) {
      var offsetX = x - pendingTapPoint.x;
      var offsetY = y - pendingTapPoint.y;
      var previous = pendingTapPoint;
      clearPendingTap();

      if (offsetX * offsetX + offsetY * offsetY <= DOUBLE_TAP_DISTANCE * DOUBLE_TAP_DISTANCE) {
        performTapAction(state.doubleTapAction);
        return;
      }

      // 第二次点击离第一次太远：先补发第一次单击，再开始新的判定
      performSingleTap(previous.x, previous.y);
    } else if (pendingTapPoint) {
      var stale = pendingTapPoint;
      clearPendingTap();
      performSingleTap(stale.x, stale.y);
    }

    pendingTapPoint = { x: x, y: y };
    pendingTapTime = now;
    pendingTapTimer = window.setTimeout(function () {
      pendingTapTimer = null;
      var point = pendingTapPoint;
      clearPendingTap();

      if (point) {
        performSingleTap(point.x, point.y);
      }
    }, DOUBLE_TAP_MS);
  }

  /**
   * 点击动作分发：
   * 翻页与菜单在 Web 内直接处理（保证翻页动画与边界切章）；
   * 其余动作回传给 RN，由阅读页执行章节、书签、目录、搜索与朗读操作。
   */
  function performTapAction(action) {
    // 跨章请求尚未结束时只允许呼出或收起工具栏。
    if (action === -1 || (state.activeTurn && state.activeTurn.boundary && action !== 0)) {
      return;
    }

    if (action === 0) {
      post({ type: 'chrome' });
      return;
    }

    if (action === 1) {
      performPageAction(1);
      return;
    }

    if (action === 2) {
      performPageAction(-1);
      return;
    }

    post({ type: 'tapAction', action: action });
  }

  function onTouchEnd(event) {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }

    if (state.ignoreTouch) {
      state.ignoreTouch = false;
      var tap = boundaryTap;
      boundaryTap = null;
      if (tap && tap.turn === state.activeTurn && Date.now() - tap.time < 360) {
        handleTapCandidate(tap.x, tap.y);
      } else {
        clearPendingTap();
      }
      return;
    }

    // 轻点图片或段评交给 click。已开始的横滑必须完成翻页或回弹。
    if (!state.dragMode && event && (findBubbleTarget(event.target) || isImageTarget(event.target))) {
      clearPendingTap();
      return;
    }

    if (isScrollLayout()) {
      if (state.moved || Date.now() - state.startTime >= 360) {
        if (state.autoScrollSpeed > 0) {
          endAutoScroll(true);
        }
        clearPendingTap();
        return;
      }

      // 轻点只切换工具栏，松手后按原速继续，不补偿按住期间的位移。
      if (state.autoScrollSpeed > 0 && !autoScrollFrame) {
        autoScrollFrame = requestAnimationFrame(autoScrollTick);
      }
      handleTapCandidate(state.startX, state.startY);
      return;
    }

    var dx = state.rawDrag;
    var elapsed = Math.max(1, Date.now() - state.startTime);
    var velocity = state.width > 0 ? (dx / state.width) * (1000 / elapsed) : 0;

    if (state.dragMode) {
      var threshold = state.width * SWIPE_DISTANCE_RATIO;
      var wantsNext = dx < -threshold || velocity < -SWIPE_VELOCITY;
      var wantsPrev = dx > threshold || velocity > SWIPE_VELOCITY;
      var canNext = state.page < state.total - 1;
      var canPrev = state.page > 0;

      if (wantsNext && !canNext) {
        finish(false, 1, velocity);
        return;
      }
      if (wantsPrev && !canPrev) {
        finish(false, -1, velocity);
        return;
      }
      if (wantsNext) {
        finish(true, 1, velocity);
        return;
      }
      if (wantsPrev) {
        finish(true, -1, velocity);
        return;
      }

      cancelTurn(velocity);
      return;
    }

    if (state.moved || Date.now() - state.startTime >= 360) {
      clearPendingTap();
      return;
    }

    handleTapCandidate(state.startX, state.startY);
  }

  stage.addEventListener(
    'scroll',
    function () {
      if (!isScrollLayout()) {
        return;
      }

      // 换章后几百毫秒内把滚动位置钉在目标比例，抵消残留惯性
      if (state.pinRatio !== null) {
        var metrics = scrollMetrics();
        var target = clamp(state.pinRatio, 0, 1) * metrics.max;

        if (Date.now() > state.pinUntil) {
          state.pinRatio = null;
        } else if (Math.abs(metrics.top - target) > 1) {
          stage.scrollTop = target;
        }
      }

      scheduleScrollNotify();
      scheduleScrollStartInfo();
      scheduleMarks();
    },
    { passive: true }
  );

  document.getElementById('headerBack').addEventListener('click', function () {
    post({ type: 'headerBack', contentKey: state.contentKey });
  });
  autoReadButton.addEventListener('click', function () {
    if (!autoReadButton.hidden) post({ type: 'autoReadSettings', contentKey: state.contentKey });
  });
  stage.addEventListener('touchstart', onTouchStart, { passive: true });
  stage.addEventListener('touchmove', onTouchMove, { passive: false });
  stage.addEventListener('touchend', onTouchEnd, { passive: true });
  stage.addEventListener(
    'touchcancel',
    function () {
      boundaryTap = null;
      state.ignoreTouch = false;
      if (longPressTimer) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
      }
      clearPendingTap();
      if (isScrollLayout()) {
        endAutoScroll(true);
      } else {
        cancelTurn();
      }
    },
    { passive: true }
  );

  stage.addEventListener(
    'click',
    function (event) {
      var image = findBlockImage(event.target);

      if (image) {
        event.preventDefault();
        event.stopPropagation();
        var figure = image.parentNode;
        var blockAttr =
          figure && figure.getAttribute ? figure.getAttribute('data-block-index') : null;
        var blockIndex = blockAttr === null ? -1 : parseInt(blockAttr, 10);
        var rawSrc = image.getAttribute('src') || '';

        var titleIcon = image.classList.contains('chapter-title-icon');
        var reviewIcon = image.classList.contains('chapter-review-icon');
        post({
          type: 'image',
          titleIcon: titleIcon,
          reviewIcon: reviewIcon,
          contentKey: state.contentKey,
          // 动作图片与 data URL 都由 RN 按位置回查，避免在消息里复制带参数的请求地址。
          src: titleIcon || reviewIcon || figure.tagName === 'BUTTON' || rawSrc.indexOf('data:') === 0 ? '' : rawSrc,
          alt: image.getAttribute('alt') || '',
          block: isNaN(blockIndex) ? -1 : blockIndex,
        });
        return;
      }

      var node = findBubbleTarget(event.target);
      if (node) {
        event.preventDefault();
        event.stopPropagation();
        var paraIndexAttr = node.getAttribute('data-para-index');
        var paraIndex = paraIndexAttr === null ? NaN : parseInt(paraIndexAttr, 10);
        post({
          type: 'review',
          url: node.getAttribute('data-url'),
          kind: node.getAttribute('data-kind') === 'chapter' ? 'chapter' : 'para',
          paraIndex: isNaN(paraIndex) ? null : paraIndex,
          paraData: node.getAttribute('data-para-data') || '',
        });
      }
    },
    true
  );

  window.__reader = {
    previewChapter: previewChapter,
    cancelBoundary: cancelBoundary,
    setPaperStatus: setPaperStatus,
    setAnimationDuration: function (duration) {
      applyAnimationDuration(duration);
    },
    setGestureThresholds: function (value) {
      applyGestureThresholds(value);
    },
    setClickActions: function (actions) {
      state.clickActions = normalizeClickActions(actions);
    },
    setGestureActions: function (value) {
      var next = value || {};
      state.doubleTapAction = normalizeDoubleTapAction(next.doubleTapAction);
      state.longPressAction = normalizeLongPressAction(next.longPressAction);
    },
    setContent: function (payload) {
      var boundary = state.activeTurn && state.activeTurn.boundary ? state.activeTurn : null;
      if (boundary && payload.contentKey === state.contentKey && payload.mode === state.mode) {
        // 旧章段评更新晚于松手，只在切章失败时补上。
        boundary.refresh = payload;
        return;
      }
      if (payload.style) {
        applyStyle(payload.style);
      }
      if (payload.mode) {
        state.mode = payload.mode;
      }

      var nextLayout = payload.mode === 'scroll' ? 'scroll' : 'paged';
      // 停止自动阅读和切章可能同时发生，只有同一章才能沿用上次的位置。
      var chapterChanged = state.chapterKey !== payload.chapterKey;
      var layoutChanged = !chapterChanged && state.layout !== nextLayout;
      var previousLayout = state.layout;
      var previousPage = state.page;
      var previousTotal = state.total;
      var previousRatio = state.scrollRatio;

      var entryMode = boundary && chapterChanged && nextLayout === 'paged' ? boundary.mode : state.mode;
      var crossing = boundary && chapterChanged &&
        entryMode === 'simulation' && SETTLE_MS > 0 ? boundary : null;
      // 换章和重排不沿用上一次触摸或动画。松手后的卷页只由本次响应接续。
      if (!crossing) finishTurnSignal(state.activeTurn && (state.activeTurn.commit ||
        (boundary && chapterChanged)));
      previewDirection = 0;
      clearChapterPaper(true);
      state.activeTurn = null;
      state.dragMode = null;
      state.rawDrag = 0;
      // startPage 是进章时的目标。同章从滚动切回分页时，位置由实时滚动比例决定。
      state.pinLastPage = nextLayout === 'paged' && (chapterChanged
        ? payload.startPage === 'last'
        : state.pinLastPage && state.contentKey === payload.contentKey);
      applyLayout(nextLayout);

      state.textLength = Math.max(1, payload.textLength || 0);
      // 新正文注入后旧的命中位置全部失效
      searchState.query = '';
      searchState.matches = [];
      searchState.index = -1;
      clearSelection(true);
      clearPendingTap();
      showMarks();
      state.chapterKey = payload.chapterKey;
      state.contentKey = payload.contentKey;
      var html = payload.html + '<div class="track-end"></div>';
      if (crossing && crossing.direction < 0) {
        // 返回上一章，旧章首页仍在底层，新章末页从卷起状态展开。
        showNextChapter(track.innerHTML);
      }
      setPaperContent(track, html);
      if (crossing && crossing.direction > 0) {
        // 向后翻，保留旧章末页的三个纸面，落页时再同步为新章。
        chapterPaper = { direction: -1, front: previousPage };
      } else {
        setLeafContent(html);
      }
      watchImages();

      if (nextLayout === 'scroll') {
        var initialRatio = 0;

        if (layoutChanged && previousLayout !== 'scroll') {
          // 与滚动转分页、进度条使用同一比例，往返切换时避免页码前移。
          initialRatio = previousTotal > 1 ? previousPage / (previousTotal - 1) : 0;
        } else if (payload.startPage === 'last') {
          initialRatio = 1;
        } else if (typeof payload.ratio === 'number' && payload.ratio > 0) {
          initialRatio = clamp(payload.ratio, 0, 1);
        }

        // 切章后手指可能还按在屏幕上，忽略这一次触摸直到重新开始
        state.ignoreScrollTouch = true;
        state.edgeY = null;
        state.pendingRatio = initialRatio;
        layout(false);
        post({ type: 'ready' });
        return;
      }

      // 一次排版直接报告最终落点，避免先报第 0 页再跳到末页。
      var initial = layoutChanged && previousLayout === 'scroll'
        ? { ratio: previousRatio, startPage: 0 }
        : payload;
      layout(false, initial, crossing);
      if (payload.animateIn && SETTLE_MS > 0 && entryMode !== 'simulation') {
        var incoming = payload.startPage === 'last' ? -1 : 1;
        placeBase(state.page - incoming, false);
        track.getBoundingClientRect();
        placeBase(state.page, true);
      }
      post({ type: 'ready' });
    },
    setStyle: function (style) {
      applyStyle(style);
      layout(true);
    },
    clearCustomFont: clearCustomFont,
    appendCustomFont: appendCustomFont,
    /** 下发阅读背景图：完整 data URL，null 表示清除 */
    setBackgroundImage: function (data) {
      applyBackgroundImage(data);
    },
    setMode: function (mode) {
      state.mode = mode;
      // 分页动画只影响下一次翻页，保留当前纸面、标记和进行中的动画。
      var nextLayout = mode === 'scroll' ? 'scroll' : 'paged';
      if (nextLayout === state.layout) return;
      applyLayout(nextLayout);
      layout(true);
    },
    goToPage: goToPage,
    /**
     * 自动阅读：按指定动画翻到下一页。
     * animation 指定本次翻页动画，'none' 时直接切换；
     * 已在本章最后一页则不动作，交给 RN 决定是否切章。
     */
    turnPage: function (animation) {
      if (isScrollLayout() || state.activeTurn) {
        return;
      }

      var next = state.page + 1;

      if (next >= state.total) {
        return;
      }

      if (animation === 'none') {
        goToPage(next);
        return;
      }

      animateTurn(1, animation);
    },
    /**
     * 音量键翻页：分页模式按当前动画翻一页，滚动模式按一屏滚动。
     * 到达章首或章尾时回传 boundary，由 RN 切换章节。
     */
    flipPage: function (direction) {
      flipPageBy(direction < 0 ? -1 : 1);
    },
    /** 滚动模式下按章内比例定位（0~1） */
    goToRatio: function (ratio) {
      if (!isScrollLayout()) {
        return;
      }

      scrollToRatio(ratio, false);
      state.scrollStart = scrollStartInfo();
      notifyScroll();
    },
    /**
     * 自动阅读：滚动模式下启动平滑滚动。
     * screensPerSecond 表示每秒滚过几屏，0.1 即 10 秒一屏。
     */
    startAutoScroll: function (screensPerSecond) {
      beginAutoScroll(screensPerSecond);
    },
    stopAutoScroll: function () {
      endAutoScroll(false);
    },
    /** 跳到指定段落的指定字符位置（跨页段落可定位到本页剩余内容） */
    goToParagraph: function (blockIndex, offset) {
      try {
        var block = track.querySelector('.para[data-block-index="' + blockIndex + '"]');

        if (!block) {
          return;
        }

        if (isScrollLayout()) {
          var stageRect = stage.getBoundingClientRect();
          var blockRect = block.getBoundingClientRect();
          stage.scrollTop = Math.max(0, stage.scrollTop + blockRect.top - stageRect.top - 24);
          state.scrollStart = blockIndex;
          scheduleScrollNotify();
          return;
        }

        var node = block.querySelector('.para-text');

        if (!node || !node.textContent) {
          return;
        }

        var len = node.textContent.length;

        if (len === 0) {
          return;
        }

        var index = Math.max(0, Math.min(len - 1, Math.round(offset) || 0));
        var range = rangeBetweenOffsets(node, index, Math.min(len, index + 1));

        if (!range) {
          return;
        }

        var rect = range.getBoundingClientRect();
        var trackRect = track.getBoundingClientRect();
        var page = Math.floor((rect.left - trackRect.left) / state.width);

        goToPage(page);
      } catch (error) {
        // 定位失败时保持当前位置
      }
    },
    /**
     * 朗读高亮：blockIndex 传 -1 清除。
     * 所有纸面同步标记，拖动和翻页时保持高亮。
     */
    setTtsParagraph: function (blockIndex) {
      for (var i = 0; i < pageTracks.length; i++) {
        var marked = pageTracks[i].querySelectorAll('.para-tts');

        for (var j = 0; j < marked.length; j++) {
          marked[j].classList.remove('para-tts');
        }

        if (typeof blockIndex === 'number' && blockIndex >= 0) {
          var target = pageTracks[i].querySelector(
            '.para[data-block-index="' + blockIndex + '"] .para-text'
          );

          if (target) {
            target.classList.add('para-tts');
          }
        }
      }
    },
    goToChar: function (charIndex) {
      try {
        var nodes = track.querySelectorAll('.para-text');
        var acc = 0;

        for (var i = 0; i < nodes.length; i++) {
          var node = nodes[i];
          var len = node.textContent ? node.textContent.length : 0;

          if (charIndex < acc + len && node.textContent) {
            if (isScrollLayout()) {
              var block = node.parentNode;
              var stageRect = stage.getBoundingClientRect();
              var blockRect = block.getBoundingClientRect();
              stage.scrollTop = Math.max(0, stage.scrollTop + blockRect.top - stageRect.top - 24);
              scheduleScrollNotify();
              return;
            }

            var offset = Math.max(0, Math.min(len - 1, charIndex - acc));
            var range = rangeBetweenOffsets(node, offset, Math.min(len, offset + 1));

            if (!range) {
              return;
            }

            var rect = range.getBoundingClientRect();
            var trackRect = track.getBoundingClientRect();
            var page = Math.floor((rect.left - trackRect.left) / state.width);

            goToPage(page);
            return;
          }

          acc += len;
        }
      } catch (error) {
        // 定位失败时保持当前位置
      }
    },
    /** 在已渲染的本章正文中搜索并定位到第一处命中 */
    search: function (query) {
      var text = String(query || '').trim();

      searchState.query = text;
      searchState.matches = text ? collectSearchMatches(text) : [];
      searchState.index = searchState.matches.length > 0 ? 0 : -1;

      if (searchState.index >= 0) {
        goToSearchIndex(0);
        return;
      }

      applySearchMark(-1);
      postSearchResult();
    },
    /** 在当前命中前后切换，direction 为 1 或 -1 */
    searchNext: function (direction) {
      if (searchState.matches.length === 0) {
        postSearchResult();
        return;
      }

      goToSearchIndex(searchState.index + (direction < 0 ? -1 : 1));
    },
    /** 跳到指定下标的命中 */
    searchTo: function (index) {
      if (searchState.matches.length === 0) {
        return;
      }

      goToSearchIndex(index);
    },
    clearSearch: function () {
      searchState.query = '';
      searchState.matches = [];
      searchState.index = -1;
      applySearchMark(-1);
      postSearchResult();
    },
    /** 下发本章的划线列表，重新排版后由 RN 再次调用即可恢复 */
    setHighlights: function (items) {
      var list = [];

      if (items && items.length) {
        for (var i = 0; i < items.length; i++) {
          var item = items[i];

          if (!item || typeof item.block !== 'number') {
            continue;
          }

          list.push({
            block: item.block,
            start: Math.max(0, item.start || 0),
            end: Math.max(0, item.end || 0),
            color: item.color || 'yellow',
            style: typeof item.style === 'string' ? item.style : 'background',
            text: typeof item.text === 'string' ? item.text : null
          });
        }
      }

      highlightState.items = list;
      redrawMarks();
    },
    /**
     * 下发正文标签高亮。颜色由 RN 侧按规则算好（rgba），
     * 与划线共用 #mark-lines 图层，重排版后由 RN 再次下发恢复。
     */
    setTagHighlights: function (items) {
      var list = [];

      if (items && items.length) {
        for (var i = 0; i < items.length; i++) {
          var item = items[i];

          if (!item || typeof item.block !== 'number' || typeof item.color !== 'string') {
            continue;
          }

          list.push({
            block: item.block,
            start: Math.max(0, item.start || 0),
            end: Math.max(0, item.end || 0),
            color: item.color
          });
        }
      }

      tagMarkState.items = list;
      redrawMarks();
    },
    /** 收起当前选区，不改变已保存的划线 */
    clearSelection: function () {
      clearSelection(true);
    }
  };

  window.addEventListener('resize', function () {
    layout(true);
  });

  function boot() {
    measure();
    post({ type: 'boot' });
  }

  if (document.readyState === 'complete') {
    boot();
  } else {
    window.addEventListener('load', boot);
  }
})();
</script>
</body>
</html>`;
