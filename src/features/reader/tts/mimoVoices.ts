/** MiMo-V2.5-TTS 的预置音色，中文名称也是接口使用的 Voice ID。 */
export const MIMO_VOICES = [
  { id: 'mimo_default', name: 'MiMo 默认（随服务区域）' },
  { id: '冰糖', name: '冰糖（中文女声）' },
  { id: '茉莉', name: '茉莉（中文女声）' },
  { id: '苏打', name: '苏打（中文男声）' },
  { id: '白桦', name: '白桦（中文男声）' },
  { id: 'Mia', name: 'Mia（英文女声）' },
  { id: 'Chloe', name: 'Chloe（英文女声）' },
  { id: 'Milo', name: 'Milo（英文男声）' },
  { id: 'Dean', name: 'Dean（英文男声）' },
] as const;

export const DEFAULT_MIMO_VOICE_ID = '冰糖';

export function normalizeMimoVoiceId(value: unknown) {
  return MIMO_VOICES.find((voice) => voice.id === value)?.id ?? DEFAULT_MIMO_VOICE_ID;
}
