import { parse } from 'node-html-parser';
import { processColor } from 'react-native';

import { maskSensitiveResponse } from '@/engine/legado-js/transport';

import type { RssSource } from './rssSources';

type ResourcePolicy = Pick<RssSource, 'contentWhitelist' | 'contentBlacklist'>;

function splitRules(text: string) {
  return text
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

/** ReadRssActivity 优先使用非空黑名单，按前缀或完整正则匹配。 */
export function rssResourcePolicy(source: ResourcePolicy) {
  const blacklist = splitRules(source.contentBlacklist);
  const deny = blacklist.length > 0;
  const rules = deny ? blacklist : splitRules(source.contentWhitelist);
  const filters = new Set<string>();
  const matchers = rules.map((prefix) => {
    const literal = '^' + prefix.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&');
    try {
      const regex = new RegExp('^(?:' + prefix + ')$');
      if (/^https?:\/\//i.test(prefix)) filters.add(literal);
      filters.add((prefix.startsWith('^') ? '' : '^') + prefix + (prefix.endsWith('$') ? '' : '$'));
      return (url: string) => url.startsWith(prefix) || regex.test(url);
    } catch {
      filters.add(literal);
      return (url: string) => url.startsWith(prefix);
    }
  });
  const allows = (url: string) => !rules.length || matchers.some((test) => test(url)) !== deny;
  if (!rules.length) return { allows, encoded: undefined };

  // WKContentRuleList 在请求子资源前执行，不依赖网页 JS 和 DOM 加载时机。
  const actions = Array.from(filters, (pattern) => ({
    trigger: { 'url-filter': pattern, 'url-filter-is-case-sensitive': true },
    action: { type: deny ? 'block' : 'ignore-previous-rules' },
  }));
  if (!deny)
    actions.unshift({
      trigger: { 'url-filter': '^https?://', 'url-filter-is-case-sensitive': true },
      action: { type: 'block' },
    });
  return { allows, encoded: JSON.stringify(actions) };
}

// 只给没有自带配色的文档套用应用主题。单独指定文字或底色时，另一侧使用
// 对应明暗模式的浏览器默认色，避免将源里的黑字叠在应用的深色背景上。
function sourceColorScheme(html: string, css: string) {
  const styles = [css];
  let external = false;
  if (/<(?:style|link|font|body)\b|\s(?:style|bgcolor)\s*=/i.test(html)) {
    const root = parse(html);
    const styledNodes = root.querySelectorAll(
      'style, [style], [bgcolor], body[text], font[color], link[rel]',
    );
    for (const node of styledNodes) {
      if (node.tagName === 'STYLE') styles.push(node.rawText);
      if (node.tagName === 'LINK' && /\bstylesheet\b/i.test(node.getAttribute('rel') ?? '')) {
        external = true;
      }
      const background = node.getAttribute('bgcolor');
      const color = node.getAttribute(node.tagName === 'BODY' ? 'text' : 'color');
      if (background) styles.push('background-color:' + background);
      if (color) styles.push('color:' + color);
      const inline = node.getAttribute('style');
      if (inline) styles.push(inline);
    }
  }

  const rules = styles.join(';').replace(/\/\*[\s\S]*?\*\//g, '');
  const declarations = /(?:^|[;{])\s*(background(?:-color)?|color)\s*:\s*([^;!}]+)/gi;
  let scheme: 'light' | 'dark' | undefined;
  for (const [, property, value] of rules.matchAll(declarations)) {
    const literal = value.trim().toLowerCase();
    if (/^(?:none|inherit|unset|revert|currentcolor)$/.test(literal)) continue;
    // background 简写中可能在底色后面继续指定平铺或位置。
    const color = processColor(literal) ?? processColor(literal.split(/\s+/, 1)[0]);
    if (typeof color !== 'number') {
      scheme ??= 'light';
      continue;
    }
    if (color >>> 24 === 0) continue;
    const red = (color >>> 16) & 255;
    const green = (color >>> 8) & 255;
    const blue = color & 255;
    const dark = red * 0.299 + green * 0.587 + blue * 0.114 < 128;
    if (property.toLowerCase() !== 'color') return dark ? 'dark' : 'light';
    scheme ??= dark ? 'light' : 'dark';
  }
  return scheme ?? (external || /@import\b/i.test(rules) ? 'light' : undefined);
}

export function styleRssHtml(html: string, css: string, start = false, themeCss = '') {
  const marker = start ? '<meta name="readflow-rss-start" content="1">' : '';
  const viewport = /<meta\s+[^>]*name=["']?viewport/i.test(html)
    ? ''
    : '<meta name="viewport" content="width=device-width, initial-scale=1">';
  // 分开写入，订阅源 CSS 开头的 @import 仍然有效。
  const styleTag = (text: string, tag = '<style>') =>
    text.trim() ? tag + text.replace(/<\/style/gi, '<\\/style') + '</style>' : '';
  const scheme = themeCss ? sourceColorScheme(html, css) : undefined;
  // 自带配色的页面不加动态主题标记，起始页换色脚本也不会改写它。
  const defaults = scheme
    ? styleTag(
        `@layer { :where(html) { color-scheme: ${scheme}; background-color: Canvas; color: CanvasText; } }`,
      )
    : styleTag(themeCss, '<style data-readflow-rss-theme>');
  const style = marker + viewport + defaults + styleTag(css);
  return /<\/head\s*>/i.test(html)
    ? html.replace(/<\/head\s*>/i, (end) => style + end)
    : /<html\b[^>]*>/i.test(html)
      ? html.replace(/<html\b[^>]*>/i, (open) => open + '<head>' + style + '</head>')
      : '<!DOCTYPE html><html><head>' + style + '</head><body>' + html + '</body></html>';
}

/** 只更新应用生成的样式，起始页跳转到其他网站后不修改站点内容。 */
export function rssThemeScript(css: string) {
  return `(function(){
    var style = document.querySelector('style[data-readflow-rss-theme]');
    var css = ${JSON.stringify(css)};
    if (style && style.textContent !== css) style.textContent = css;
  })();true;`;
}

const ARTICLES_BRIDGE = `(function(){
  if (window.top !== window) return;
  var java = window.java || (window.java = {});
  java.navigateToArticles = function(value) {
    if (value != null && typeof value !== 'string') return;
    window.ReactNativeWebView.postMessage(JSON.stringify({type:'rss.articles',sortUrl:value || ''}));
  };
})();`;

export function readRssArticlesMessage(raw: string): string | null {
  if (raw.length > 16384 || !raw.includes('rss.articles')) return null;
  try {
    const message = JSON.parse(raw);
    return message?.type === 'rss.articles' && typeof message.sortUrl === 'string'
      ? message.sortUrl.trim()
      : null;
  } catch {
    return null;
  }
}

const WEB_LOG_BRIDGE = `(function(){
  var count = 0;
  ['log','info','warn','error'].forEach(function(level){
    var original = console[level];
    console[level] = function(){
      original.apply(console, arguments);
      if (++count > 80) return;
      try {
        var text = Array.prototype.map.call(arguments, String).join(' ').slice(0,1200);
        window.ReactNativeWebView.postMessage(JSON.stringify({type:'rss.log',level:level,text:text}));
      } catch (_) {}
    };
  });
})();`;

function wrapped(script: string) {
  return script.trim()
    ? '(function(){try{\n' + script + '\n}catch(e){console.error(String(e))}})();\n'
    : '';
}

export function rssWebScripts(
  source: RssSource,
  start: boolean,
): { injectedJavaScriptBeforeContentLoaded?: string; injectedJavaScript?: string } {
  if (!source.enableJs) return {};
  const before =
    ARTICLES_BRIDGE + (source.showWebLog ? WEB_LOG_BRIDGE : '') + wrapped(source.preloadJs);
  const initial =
    start && source.startJs.trim()
      ? 'if(document.querySelector(\'meta[name="readflow-rss-start"]\')){' +
        wrapped(source.startJs) +
        '}'
      : '';
  const after = initial + wrapped(source.injectJs);
  return {
    injectedJavaScriptBeforeContentLoaded: before ? before + '\ntrue;' : undefined,
    injectedJavaScript: after ? after + '\ntrue;' : undefined,
  };
}

export function readRssWebLog(raw: string): string | null {
  if (raw.length > 5000) return null;
  try {
    const event = JSON.parse(raw);
    if (
      event?.type !== 'rss.log' ||
      typeof event.text !== 'string' ||
      !['log', 'info', 'warn', 'error'].includes(event.level)
    )
      return null;
    const text = event.text.slice(0, 1200).replace(/[\r\n]+/g, ' ');
    if (/(?:cookie|password|authorization|token|secret|session|密码)\s*["']?\s*[:=]/i.test(text)) {
      return '[' + event.level + '] 已隐藏敏感网页日志';
    }
    return '[' + event.level + '] ' + maskSensitiveResponse(text);
  } catch {
    return null;
  }
}
