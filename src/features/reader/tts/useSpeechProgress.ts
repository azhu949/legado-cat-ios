import { useCallback, useEffect, useState } from 'react';

import type { SpeechPlaybackTimeline } from './speechTimeline';
import type { ReaderTtsParagraph } from './useReaderTts';

export const SPEECH_SAMPLE_MS = 250;

/** 只在显示进度的控件内采样。暂停时切段或跳转也要同步一次。 */
export function useSpeechProgress(
  timeline: SpeechPlaybackTimeline,
  paragraph: ReaderTtsParagraph | null,
  paused: boolean,
) {
  const [position, setPosition] = useState(() => timeline.read());
  const refresh = useCallback(() => {
    const next = timeline.read();
    setPosition((last) =>
      last.currentTime === next.currentTime &&
      last.duration === next.duration &&
      last.playing === next.playing
        ? last
        : next,
    );
  }, [timeline]);

  useEffect(() => {
    const frame = requestAnimationFrame(refresh);
    const timer = paused ? undefined : setInterval(refresh, SPEECH_SAMPLE_MS);
    return () => {
      cancelAnimationFrame(frame);
      if (timer) clearInterval(timer);
    };
  }, [refresh, paused, paragraph]);

  return { position, refresh };
}
