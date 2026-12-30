import * as Speech from 'expo-speech';

export interface ReaderTtsVoice {
  id: string;
  name: string;
  language: string;
  /** 'Enhanced' 表示已下载增强音质；同名音色优先保留增强版 */
  quality?: string;
}

export const DEFAULT_LANGUAGE = 'zh-CN';

/** 读取系统音色，中文排在最前，供朗读面板展示 */
export async function listReaderTtsVoices(): Promise<ReaderTtsVoice[]> {
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    const unique = new Map<string, ReaderTtsVoice>();

    for (const voice of voices) {
      if (!unique.has(voice.identifier)) {
        unique.set(voice.identifier, {
          id: voice.identifier,
          name: voice.name,
          language: voice.language ?? '',
          quality: voice.quality,
        });
      }
    }

    return [...unique.values()].sort((left, right) => {
      const leftChinese = /^zh(?:[-_]|$)/i.test(left.language) ? 0 : 1;
      const rightChinese = /^zh(?:[-_]|$)/i.test(right.language) ? 0 : 1;

      if (leftChinese !== rightChinese) {
        return leftChinese - rightChinese;
      }

      const leftEnhanced = left.quality === 'Enhanced' ? 0 : 1;
      const rightEnhanced = right.quality === 'Enhanced' ? 0 : 1;

      if (leftEnhanced !== rightEnhanced) {
        return leftEnhanced - rightEnhanced;
      }

      return left.name.localeCompare(right.name);
    });
  } catch {
    return [];
  }
}

/**
 * 优先使用用户选中的音色；未选择时挑系统里的中文音色，
 * 拿不到语音列表时回退到 language。
 */
export async function resolveSpeechVoice(
  voiceId: string,
): Promise<{ language: string; voice?: string }> {
  const fallback = { language: DEFAULT_LANGUAGE };

  try {
    const voices = await Speech.getAvailableVoicesAsync();

    if (voiceId) {
      const chosen = voices.find((voice) => voice.identifier === voiceId);

      if (chosen) {
        return {
          language: DEFAULT_LANGUAGE,
          voice: chosen.identifier,
        };
      }
    }

    const chinese = voices.filter((voice) => /^zh(?:[-_]|$)/i.test(voice.language));
    const mainlandChinese = chinese.filter((voice) => /^zh[-_](CN|Hans)/i.test(voice.language));
    const preferred =
      mainlandChinese.find((voice) => voice.quality === 'Enhanced') ??
      mainlandChinese[0] ??
      chinese.find((voice) => voice.quality === 'Enhanced') ??
      chinese[0];

    return preferred ? { language: fallback.language, voice: preferred.identifier } : fallback;
  } catch {
    return fallback;
  }
}
