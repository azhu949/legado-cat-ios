import { Directory, File, Paths } from 'expo-file-system';

import type { ReaderFontRecord } from '@/theme/readerFonts';
import { createId } from '@/utils/id';

// 固定 Google Fonts 常规字重及文楷发布快照。换源时仍须匹配同一份原始 TTF。
const wenKaiRevision = 'd19cb582f3e1ec1881fc4c6df5d281642594c9c3';
const wenKaiPath = 'fonts/TTF/LXGWWenKaiLite-Regular.ttf';

function googleFontUrls(path: string) {
  return [`https://fonts.gstatic.cn/s/${path}`, `https://fonts.gstatic.com/s/${path}`];
}

// 使用含简体中文的整份字库。相同字体的拉丁文子集也可能带有 .ttf 后缀。
export const READER_FONT_CATALOG = [
  {
    id: 'noto-serif-sc',
    name: '谷歌宋体',
    bytes: 14807636,
    sha256: 'c358a69de3df5f423a8946a7b03e3126fb6ba116f1130a463455b4e39e1f0742',
    urls: googleFontUrls(
      'notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7SCqyWv847hdDWC.ttf',
    ),
  },
  {
    id: 'lxgw-wenkai-lite',
    name: '霞鹜文楷轻便版',
    bytes: 13957892,
    sha256: '15297081a7837f455e952e9ccc696f524b4f5b60e871d92bdc834f119c075803',
    urls: [
      `https://cdn.jsdelivr.net/gh/lxgw/LxgwWenKai-Lite@${wenKaiRevision}/${wenKaiPath}`,
      `https://raw.githubusercontent.com/lxgw/LxgwWenKai-Lite/${wenKaiRevision}/${wenKaiPath}`,
    ],
  },
  {
    id: 'ma-shan-zheng',
    name: '马善政楷书',
    bytes: 5857052,
    sha256: '7aeadc89ef360fd53085a83a08c0062b08dae43d0b70c367c4170bf1f1f53696',
    urls: googleFontUrls('mashanzheng/v18/NaPecZTRCLxvwo41b4gvzkXaRMQ.ttf'),
  },
  {
    id: 'zcool-kuaile',
    name: '站酷快乐体',
    bytes: 1513964,
    sha256: 'b3ed6f358cb69f9232eb7e794267767e51d8aeeeeeb612a81a24efb52f0b6bae',
    urls: googleFontUrls('zcoolkuaile/v22/tssqApdaRQokwFjFJjvM6h2Wpg.ttf'),
  },
] as const;

export type CatalogFont = (typeof READER_FONT_CATALOG)[number];

function fontFile(font: CatalogFont) {
  return new File(Paths.document, 'fonts', `${font.id}.ttf`);
}

export function isReaderFontDownloaded(font: CatalogFont): boolean {
  const file = fontFile(font);
  return file.exists && file.size === font.bytes;
}

/** 只保存选中项的 ID。重启或恢复备份后根据本机文档目录判断能否离线使用。 */
export function getDownloadedReaderFonts(): ReaderFontRecord[] {
  return READER_FONT_CATALOG.filter(isReaderFontDownloaded).map((font) => ({
    id: font.id,
    name: font.name,
    uri: fontFile(font).uri,
  }));
}

export function deleteDownloadedReaderFont(font: CatalogFont) {
  const file = fontFile(font);
  if (file.exists) file.delete();
}

const DOWNLOAD_IDLE_MS = 15_000;

/** 没有收到新数据才超时，慢速网络上仍在前进的下载可以继续。 */
async function downloadFromSource(
  font: CatalogFont,
  url: string,
  temporary: File,
  signal: AbortSignal,
  onProgress: (percent: number) => void,
) {
  const request = new AbortController();
  const cancel = () => request.abort();
  signal.addEventListener('abort', cancel);
  let timer = setTimeout(cancel, DOWNLOAD_IDLE_MS);
  let received = 0;
  let percent = 0;
  try {
    await File.downloadFileAsync(url, temporary, {
      signal: request.signal,
      onProgress: ({ bytesWritten, totalBytes }) => {
        if (bytesWritten > font.bytes || totalBytes > font.bytes) {
          cancel();
          return;
        }
        if (bytesWritten <= received) return;
        received = bytesWritten;
        clearTimeout(timer);
        timer = setTimeout(cancel, DOWNLOAD_IDLE_MS);
        const next = Math.floor((received / font.bytes) * 100);
        if (next !== percent) {
          percent = next;
          onProgress(next);
        }
      },
    });
    return !request.signal.aborted && temporary.size === font.bytes;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

/** 目录中的大字体仅在校验通过后才落入字体目录，不放宽用户导入文件的限制。 */
export async function downloadReaderFont(
  font: CatalogFont,
  signal: AbortSignal,
  onProgress: (percent: number) => void,
): Promise<boolean> {
  const destination = fontFile(font);
  new Directory(Paths.document, 'fonts').create({ idempotent: true, intermediates: true });
  for (const url of font.urls) {
    if (signal.aborted) return false;
    const temporary = new File(Paths.cache, `${createId(font.id)}.part`);
    let installed = false;
    try {
      onProgress(0);
      const complete = await downloadFromSource(font, url, temporary, signal, onProgress).catch(
        () => false,
      );
      if (!complete || signal.aborted) continue;
      if ((await temporary.digest('SHA-256')) !== font.sha256) continue;
      if (signal.aborted) return false;
      // move 成功后 temporary 的 URI 也会指向目标文件。
      await temporary.move(destination, { overwrite: true });
      installed = true;
      return true;
    } finally {
      if (!installed && temporary.exists) temporary.delete();
    }
  }
  return false;
}
