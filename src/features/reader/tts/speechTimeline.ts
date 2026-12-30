import type { ReaderTtsParagraph } from './useReaderTts';

export interface SpeechPosition {
  block: number;
  offset: number;
}

interface Span {
  block: number;
  text: string;
  start: number;
  duration: number;
}

export function safeSpeechOffset(text: string, offset: number) {
  if (!text || !Number.isFinite(offset)) return 0;
  const index = Math.min(text.length - 1, Math.max(0, Math.floor(offset)));
  // 避免从代理对的后半个字符开始合成。
  return index > 0 && /[\uDC00-\uDFFF]/.test(text[index]) ? index - 1 : index;
}

/** 系统语音与未合成的段落没有媒体时长。按全文估算，已取得的整段音频使用实测秒数。 */
export function createSpeechTimeline(paragraphs: readonly ReaderTtsParagraph[], rate: number) {
  const spans: Span[] = [];
  const byBlock = new Map<number, Span>();
  let duration = 0;
  for (const { text, blockIndex } of paragraphs) {
    if (blockIndex === undefined || !text.length) continue;
    // 按普通话约每秒 4.5 字，西文约每秒 2.5 词，并计入标点停顿。
    const units = text.replace(/[a-zA-Z]+/g, 'aa').replace(/\s+/g, '').length;
    const pauses = text.match(/[，。？！、；：,.?!;:]/g)?.length ?? 0;
    const seconds = Math.max(0.4, units / 4.5 + pauses * 0.12) / rate;
    const span = { block: blockIndex, text, start: duration, duration: seconds };
    spans.push(span);
    byBlock.set(blockIndex, span);
    duration += seconds;
  }

  function measure(paragraph: ReaderTtsParagraph, seconds: number) {
    const span = byBlock.get(paragraph.blockIndex ?? -1);
    if (!span || span.text !== paragraph.text || !(seconds > 0) || !Number.isFinite(seconds))
      return;
    const delta = seconds - span.duration;
    if (Math.abs(delta) < 0.01) return;
    span.duration = seconds;
    duration += delta;
    for (let i = spans.indexOf(span) + 1; i < spans.length; i++) spans[i].start += delta;
  }

  function range(paragraph: ReaderTtsParagraph) {
    const span = byBlock.get(paragraph.blockIndex ?? -1);
    if (!span) return { start: 0, length: 0 };
    const step = span.duration / span.text.length;
    return {
      start: span.start + (paragraph.startOffset ?? 0) * step,
      length: paragraph.text.length * step,
    };
  }

  function locate(seconds: number): SpeechPosition | null {
    if (!spans.length || !Number.isFinite(seconds)) return null;
    let low = 0;
    let high = spans.length;
    while (low + 1 < high) {
      const mid = (low + high) >>> 1;
      if (spans[mid].start <= seconds) low = mid;
      else high = mid;
    }
    const span = spans[low];
    const offset = ((seconds - span.start) / span.duration) * span.text.length;
    return { block: span.block, offset: safeSpeechOffset(span.text, offset + 1e-7) };
  }

  return {
    range,
    locate,
    measure,
    get duration() {
      return duration;
    },
  };
}

/** 段内时钟独立于阅读页渲染。等待合成和暂停时不累计时间。 */
export class SpeechClock {
  paragraph: ReaderTtsParagraph | null = null;
  private startedAt: number | null = null;
  private boundary: number | null = null;
  private seconds = 0;
  private audioDuration = 0;
  private audioPlaying = false;

  reset(paragraph: ReaderTtsParagraph | null) {
    this.paragraph = paragraph;
    this.startedAt = null;
    this.boundary = null;
    this.seconds = 0;
    this.audioDuration = 0;
    this.audioPlaying = false;
  }

  start() {
    this.startedAt = Date.now();
  }

  pause() {
    if (this.startedAt !== null) this.seconds += (Date.now() - this.startedAt) / 1000;
    this.startedAt = null;
    this.audioPlaying = false;
  }

  word(index: number) {
    this.boundary = index;
  }

  audio(seconds: number, duration: number, timeline: ReturnType<typeof createSpeechTimeline>) {
    this.audioPlaying = true;
    if (!Number.isFinite(seconds) || seconds < 0) return;
    // 流式音源可能先给出播放位置，稍后才有时长。等待期间沿用段落的估算时长。
    this.seconds = seconds;
    if (duration > 0 && Number.isFinite(duration)) {
      this.audioDuration = duration;
      // 短音频可能在界面下一次刷新前就播放完，必须在换段前记录时长。
      if (this.paragraph) timeline.measure(this.paragraph, duration);
    }
  }

  get resumeOffset() {
    if (this.paragraph && this.audioDuration > 0) {
      return (this.seconds / this.audioDuration) * this.paragraph.text.length;
    }
    return this.boundary ?? 0;
  }

  /** 音频和段落都使用原速秒数。仅在显示与定位之间换算本地倍速，暂停时也能立即调速。 */
  playback(timeline: ReturnType<typeof createSpeechTimeline>, speed: number) {
    return {
      get duration() {
        return timeline.duration / speed;
      },
      read: () => ({
        currentTime: this.currentTime(timeline) / speed,
        duration: timeline.duration / speed,
        playing: this.startedAt !== null || this.audioPlaying,
      }),
      locate: (seconds: number) => timeline.locate(seconds * speed),
    };
  }

  private currentTime(timeline: ReturnType<typeof createSpeechTimeline>) {
    const paragraph = this.paragraph;
    if (!paragraph) return 0;
    const { start, length } = timeline.range(paragraph);
    const elapsed =
      this.seconds + (this.startedAt === null ? 0 : (Date.now() - this.startedAt) / 1000);
    const progress = this.audioDuration
      ? elapsed / this.audioDuration
      : this.boundary !== null
        ? this.boundary / paragraph.text.length
        : length > 0
          ? elapsed / length
          : 0;
    return start + length * Math.max(0, Math.min(1, progress));
  }
}

export type SpeechPlaybackTimeline = ReturnType<SpeechClock['playback']>;
