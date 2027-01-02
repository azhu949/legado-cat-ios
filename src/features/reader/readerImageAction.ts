import { Alert } from 'react-native';

import type { LegadoJsAction } from '@/engine/legado-js/types';
import { decodeDataPage, openSourceBrowserPage } from '@/services/sourceBrowser';
import { runSourceImageAction, type SourceImageActionInput } from '@/services/sourceImageAction';

import { imageReviewKind, type ReviewPage } from './utils/chapterReviews';

interface ReaderImageAction extends Omit<SourceImageActionInput, 'hooks'> {
  action: string;
  reviewIcon?: boolean;
  inReviewPanel: boolean;
  signal: AbortSignal;
  isActive: () => boolean;
  onSourceAction: (action: LegadoJsAction) => void;
}

/** 同一次点击只执行一次脚本。已打开评论抽屉时，提示和失败都交给抽屉展示。 */
export async function runReaderImageAction({
  action,
  reviewIcon,
  inReviewPanel,
  signal,
  isActive,
  onSourceAction,
  ...image
}: ReaderImageAction): Promise<ReviewPage | null> {
  const handled = new Set<string>();
  const dispatch = (item: LegadoJsAction) => {
    if (!isActive()) return;
    const key =
      item.type === 'searchBook' ? `searchBook:${item.key}:${item.searchScope}` : item.type;
    if (handled.has(key)) return;
    handled.add(key);
    onSourceAction(item);
  };

  const notices: string[] = [];
  let page: ReviewPage | null = null;
  const result = await runSourceImageAction({
    ...image,
    hooks: {
      signal,
      onSourceAction: dispatch,
      onToast: (message) => {
        if (isActive() && message.trim()) notices.push(message.trim());
      },
      onOpenUrl: (url, title, html, options) => {
        if (!isActive()) return;
        const uri = url.trim();
        // 内嵌页没有可用于判断段落的 HTTP 地址，沿用点击时识别的评论类型。
        const inline =
          inReviewPanel && (!uri || uri === 'about:blank' || /^data:text\/html[;,]/i.test(uri));
        const content = inline ? decodeDataPage(uri) || html : html;
        if (inline && !content?.trim()) return;
        const kind = imageReviewKind(action, inline ? undefined : uri, title, reviewIcon);
        if (!kind && inReviewPanel) return;
        const notice = notices.at(-1);
        notices.length = 0;
        if (kind) {
          page = {
            uri: inline ? 'about:blank' : uri,
            kind,
            html: content,
            preloadJs: options?.preloadJs,
            notice,
          };
        } else {
          openSourceBrowserPage(url, title, html, { ...options, notice }, signal);
        }
      },
    },
  });
  if (!isActive() || result.cancelled) return null;
  // 有些宿主动作只在执行结束时返回，避免和即时回调重复分发。
  result.actions.forEach(dispatch);
  if (!result.ok) throw new Error(result.error ?? '书源脚本执行失败');
  if (!page && notices.length) {
    if (inReviewPanel) throw new Error(notices.at(-1));
    Alert.alert('提示', notices.join('\n'));
  }
  return page;
}
