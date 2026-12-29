import { base64DecodeToBytes } from '@/engine/legado-js/encoding';
import { MAX_AUDIO_BYTES, storeTtsAudioBytes } from './httpTts';
import { readMimoKey } from './mimoKey';
import { normalizeMimoVoiceId } from './mimoVoices';
import type { ReaderTtsParagraph } from './useReaderTts';

const MIMO_ENDPOINT = 'https://api.xiaomimimo.com/v1/chat/completions';
const REQUEST_TIMEOUT_MS = 60_000;

// 限制单次合成的等待时间，长段落优先在标点处断开，保留原文定位。
const CHUNK_SIZE = 240;

export function splitMimoParagraphs(queue: ReaderTtsParagraph[], startIndex = 0) {
  if (!queue.some(({ text }) => text.length > CHUNK_SIZE)) {
    return { paragraphs: queue, target: startIndex };
  }
  const paragraphs: ReaderTtsParagraph[] = [];
  let target = 0;
  queue.forEach((paragraph, index) => {
    if (index === startIndex) target = paragraphs.length;
    const { text } = paragraph;
    if (text.length <= CHUNK_SIZE) {
      paragraphs.push(paragraph);
      return;
    }
    let offset = 0;
    while (offset < text.length) {
      let end = Math.min(offset + CHUNK_SIZE, text.length);
      if (end < text.length) {
        const window = text.slice(offset, end);
        const boundary = Math.max(
          ...['。', '！', '？', '；', '.', '!', '?', '，', ' '].map((mark) =>
            window.lastIndexOf(mark),
          ),
        );
        if (boundary >= CHUNK_SIZE / 2) end = offset + boundary + 1;
        else if (/[\uDC00-\uDFFF]/.test(text[end])) end--;
      }
      const part = text.slice(offset, end);
      if (part.trim()) {
        paragraphs.push({
          ...paragraph,
          startOffset: (paragraph.startOffset ?? 0) + offset,
          text: part,
        });
      }
      offset = end;
    }
  });
  return { paragraphs, target };
}

interface MimoResponse {
  choices?: {
    finish_reason?: string;
    message?: { audio?: { data?: unknown } };
  }[];
}

function requestError(status: number) {
  if (status === 401 || status === 403) {
    return '小米 MiMo 鉴权失败，请检查 API Key 和语音合成权限。';
  }
  if (status === 402) return '小米 MiMo 账户余额不足，请检查可用额度。';
  if (status === 429) return '小米 MiMo 请求受限，请稍后重试或检查可用额度。';
  return `小米 MiMo 请求失败（HTTP ${status}），请稍后重试。`;
}

/** 只读取约定的音频字段，避免在错误提示中回显原文或鉴权信息。 */
function decodeMimoAudio(result: MimoResponse | null) {
  const choice = result?.choices?.[0];
  if (choice?.finish_reason === 'content_filter') {
    throw new Error('小米 MiMo 无法合成此段内容，请跳到下一段。');
  }
  if (choice?.finish_reason === 'length') {
    throw new Error('小米 MiMo 返回的音频不完整，请缩短朗读内容。');
  }
  const data = choice?.message?.audio?.data;
  if (typeof data !== 'string' || !data) {
    throw new Error('小米 MiMo 未返回音频，请重试。');
  }
  if (data.length > Math.ceil(MAX_AUDIO_BYTES / 3) * 4) {
    throw new Error('小米 MiMo 单段音频超过 8 MB。');
  }
  if (data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    throw new Error('小米 MiMo 返回的音频编码无效。');
  }
  const bytes = base64DecodeToBytes(data);
  if (bytes.length > MAX_AUDIO_BYTES) throw new Error('小米 MiMo 单段音频超过 8 MB。');
  return bytes;
}

export async function requestMimoTtsAudio(
  voiceId: string,
  text: string,
  draftKey?: string,
  signal?: AbortSignal,
) {
  const key = draftKey ?? (await readMimoKey());
  if (signal?.aborted) throw new Error('已取消试听。');
  if (!key) throw new Error('请先在「朗读引擎」中填写小米 MiMo API Key。');

  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, REQUEST_TIMEOUT_MS);
  let result: MimoResponse | null;
  let response: Response | undefined;
  try {
    response = await fetch(MIMO_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-key': key },
      body: JSON.stringify({
        model: 'mimo-v2.5-tts',
        messages: [{ role: 'assistant', content: text }],
        audio: { format: 'mp3', voice: normalizeMimoVoiceId(voiceId) },
        stream: false,
      }),
      signal: controller.signal,
    });
    result = response.ok ? await response.json() : null;
  } catch {
    if (signal?.aborted) throw new Error('已取消试听。');
    if (controller.signal.aborted) throw new Error('小米 MiMo 合成超时，请稍后重试。');
    if (!response) throw new Error('无法连接小米 MiMo，请检查网络。');
    throw new Error('小米 MiMo 返回的数据格式有误。');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
  if (signal?.aborted) throw new Error('已取消试听。');
  if (!response.ok) throw new Error(requestError(response.status));
  const bytes = decodeMimoAudio(result);
  try {
    return await storeTtsAudioBytes(bytes, 'mp3');
  } catch {
    throw new Error('无法缓存小米 MiMo 音频，请检查设备存储空间。');
  }
}
