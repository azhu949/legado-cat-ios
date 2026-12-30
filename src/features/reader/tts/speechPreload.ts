export type SpeechRequestMode = 'current' | 'preload' | 'retry';

export interface SpeechAudioRequest {
  key: string;
  load: (signal: AbortSignal, mode: SpeechRequestMode) => Promise<string>;
}

interface AudioEntry {
  audio: Promise<string>;
  controller: AbortController | null;
}

// 保留当前段和最近播放的两段，回退时不必重新合成。
const RECENT_LIMIT = 3;

/** 只预取当前朗读队列内的音频，播放与预取共用同一个请求。 */
export class SpeechPreloader {
  private cache = new Map<string, AudioEntry>();
  private waiting: SpeechAudioRequest[] = [];
  private recent: string[] = [];
  private maxPending = 2;

  clear() {
    this.cancelPending();
    this.recent = [];
    this.cache.clear();
  }

  /** 让出合成连接，已完成的正文音频留给续播复用。 */
  cancelPending() {
    this.waiting = [];
    for (const [key, entry] of this.cache) {
      if (!entry.controller) continue;
      this.cache.delete(key);
      entry.controller.abort();
    }
  }

  /** 首项是当前段。跳转或缩小范围时取消无关请求，保留仍可复用的音频。 */
  update(requests: SpeechAudioRequest[], playing: boolean, maxPending: 1 | 2 = 2) {
    this.maxPending = maxPending;
    if (playing && requests.length) {
      const current = requests[0].key;
      this.recent = [current, ...this.recent.filter((key) => key !== current)].slice(
        0,
        RECENT_LIMIT,
      );
    }
    const keep = new Set(requests.map((request) => request.key));
    for (const [key, entry] of this.cache) {
      if (keep.has(key) || this.recent.includes(key)) continue;
      entry.controller?.abort();
      this.cache.delete(key);
    }
    this.waiting = playing ? requests.slice(1) : [];
    this.fill();
  }

  async current(request: SpeechAudioRequest, valid: () => boolean): Promise<string> {
    this.waiting = [];
    const cached = this.cache.get(request.key);
    if (cached) {
      try {
        return await cached.audio;
      } catch (error) {
        // 预取失败只在轮到该段播放时重试一次，跳转或停止后不再重试。
        if (!valid() || this.cache.get(request.key) !== cached) throw error;
      }
    }
    // 段内跳转后，下一段可能仍在预取范围内。单连接引擎要先让当前段合成。
    if (this.maxPending === 1) this.cancelPending();
    return this.load(request, cached ? 'retry' : 'current');
  }

  private fill() {
    let free = this.maxPending;
    for (const entry of this.cache.values()) {
      if (entry.controller) free--;
    }
    while (free > 0 && this.waiting.length) {
      const request = this.waiting.shift()!;
      if (this.cache.has(request.key)) continue;
      free--;
      void this.load(request, 'preload');
    }
  }

  private load({ key, load }: SpeechAudioRequest, mode: SpeechRequestMode) {
    const controller = new AbortController();
    const audio = load(controller.signal, mode);
    const entry: AudioEntry = { audio, controller };
    this.cache.set(key, entry);
    void audio.then(
      () => {
        if (this.cache.get(key) !== entry) return;
        entry.controller = null;
        this.fill();
      },
      () => {
        // 在预取范围内保留失败结果，避免队列每前进一步都再次请求。
        if (this.cache.get(key) !== entry) return;
        entry.controller = null;
        this.waiting = [];
      },
    );
    return audio;
  }
}
