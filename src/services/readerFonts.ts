import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as FileSystem from 'expo-file-system/legacy';

import type { ReaderFontRecord } from '@/theme/readerFonts';

/**
 * 阅读器自定义字体的文件处理。
 *
 * 字体文件复制到应用文档目录后长期保留，阅读时再读成 base64，
 * 交给 WebView 以 @font-face 注册，避免依赖系统是否内置该字体。
 */

/** 用户导入单个字体的体积上限。目录字体由下载服务单独校验。 */
export const READER_FONT_MAX_BYTES = 12 * 1024 * 1024;

const FONT_DIRECTORY_NAME = 'fonts';

export type PickReaderFontResult =
  | { status: 'cancelled' }
  | { status: 'ok'; font: ReaderFontRecord }
  | { status: 'error'; message: string };

function fontDirectory(): string {
  const base = FileSystem.documentDirectory ?? Paths.document.uri;
  return `${base}${FONT_DIRECTORY_NAME}/`;
}

function sanitizeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_');
}

function stripExtension(name: string): string {
  return name.replace(/\.[^./\\]+$/, '').trim() || '自定义字体';
}

/** 选择并保存字体文件；失败时返回可直接展示的错误信息 */
export async function pickReaderFontFile(): Promise<PickReaderFontResult> {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: '*/*',
      copyToCacheDirectory: true,
      multiple: false,
    });

    if (result.canceled) {
      return { status: 'cancelled' };
    }

    const asset = result.assets?.[0];

    if (!asset) {
      return { status: 'cancelled' };
    }

    const lowerName = asset.name.toLowerCase();

    if (!lowerName.endsWith('.ttf') && !lowerName.endsWith('.otf')) {
      return { status: 'error', message: '请选择 TTF 或 OTF 格式的字体文件。' };
    }

    if ((asset.size ?? new File(asset.uri).size) > READER_FONT_MAX_BYTES) {
      return { status: 'error', message: '字体文件不能超过 12MB。' };
    }

    const directory = fontDirectory();
    await FileSystem.makeDirectoryAsync(directory, { intermediates: true }).catch(() => undefined);

    const id = `font-${Date.now()}`;
    const destination = `${directory}${id}-${sanitizeFileName(asset.name)}`;
    await FileSystem.copyAsync({ from: asset.uri, to: destination });

    return { status: 'ok', font: { id, name: stripExtension(asset.name), uri: destination } };
  } catch {
    return { status: 'error', message: '字体导入失败，请重试。' };
  }
}

/** 每次最多传 512 KiB 的 base64，避免在 RN 中保留整份字库及其脚本副本。 */
export async function readReaderFontChunks(
  uri: string,
  signal: AbortSignal,
  onChunk: (base64: string, offset: number, size: number) => void,
): Promise<void> {
  const size = new File(uri).size;
  const chunkSize = 384 * 1024;
  for (let offset = 0; offset < size && !signal.aborted; offset += chunkSize) {
    const length = Math.min(chunkSize, size - offset);
    const base64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
      position: offset,
      length,
    });
    if (signal.aborted) return;
    if (base64.length !== Math.ceil(length / 3) * 4) throw new Error('字体文件读取不完整');
    onChunk(base64, offset, size);
  }
}

/** 删除已导入的字体文件；文件不存在时忽略 */
export async function deleteReaderFontFile(uri: string | null): Promise<void> {
  if (!uri) {
    return;
  }

  await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
}
