import { useEffect, useMemo, useState } from 'react';

import { parsePlayUrlSource, PLAYBACK_HEADER_ERROR } from '@/features/reader/utils/videoSource';
import { loadVideoPlaybackHeaders } from '@/services/reader';
import { InvalidRequestHeaderError } from '@/utils/errors';

/** 播放请求头的空表常量：不随渲染新建对象，避免播放器重复解析请求头 */
const EMPTY_HEADERS: Record<string, string> = {};

/** 音频、视频和小窗共用。只接受当前书源和纯地址的结果，切章时丢弃旧回调。 */
export function usePlaybackHeaders(
  sourceId: string | null,
  rawUrl: string | null,
  chapterId?: string,
) {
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
            headers: EMPTY_HEADERS,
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
    headers: matched?.headers ?? EMPTY_HEADERS,
    pending: Boolean(sourceId) && !parseError && !matched,
    error: parseError ?? matched?.error ?? null,
  };
}
