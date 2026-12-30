import type { ReaderTtsParagraph } from './useReaderTts';

export function listeningHeading(title: string | undefined, index: number, total: number) {
  const full = title?.trim() || '第 ' + (index + 1) + ' 章';
  const match =
    /^(第\s*[〇零一二三四五六七八九十百千万两\d０-９]+\s*[章节回卷篇部集])[\s:：、·—-]*(.*)$/u.exec(
      full,
    );
  if (match?.[2]) return { label: match[1], title: match[2] };
  return { label: total > 1 ? index + 1 + ' / ' + total : '', title: full };
}

interface Line {
  text: string;
  start: number;
}

/** 只为当前段分行。偏移保留 JS 字符串的 UTF-16 单位，与朗读时钟一致。 */
function splitLines(text: string, limit: number) {
  const lines: Line[] = [];
  let start = 0;
  let width = 0;
  let index = 0;
  let pendingBreak = false;
  for (const character of text) {
    index += character.length;
    width += character.charCodeAt(0) < 128 ? 0.6 : 1;
    const next = text[index] ?? '';
    // 句末可能有连续标点或多层引号，保留断行意图直到收尾符号全部读完。
    pendingBreak ||=
      /[。！？!?；\n]/.test(character) ||
      (character === '.' && /[\s”’」』）"']/.test(next)) ||
      (width >= limit * 0.6 && /[，、,：:\s]/.test(character)) ||
      width >= limit;
    if (!next || (pendingBreak && !/[。！？!?；，、”’」』）"']/.test(next))) {
      const line = text.slice(start, index).trim();
      if (line) lines.push({ text: line, start });
      start = index;
      width = 0;
      pendingBreak = false;
    }
  }
  return lines;
}

/** 选区、分页和拖动可能只播放原段的一部分，上下文仍取自原文。 */
export function listeningLines(
  paragraphs: readonly ReaderTtsParagraph[],
  current: ReaderTtsParagraph,
  limit: number,
) {
  const index =
    current.blockIndex === undefined
      ? -1
      : paragraphs.findIndex((item) => item.blockIndex === current.blockIndex);
  const start = current.startOffset ?? 0;
  const end = start + current.text.length;
  const source = paragraphs[index]?.text ?? '';
  const before = source.slice(0, start) || paragraphs[index - 1]?.text || '';
  const after = source.slice(end) || (index >= 0 ? paragraphs[index + 1]?.text : '') || '';
  return {
    lines: splitLines(current.text, limit),
    previous: splitLines(before.slice(-limit * 3), limit).at(-1)?.text,
    next: splitLines(after.slice(0, limit * 3), limit)[0]?.text,
  };
}

export function activeLineIndex(lines: readonly Line[], offset: number) {
  let low = 0;
  let high = lines.length;
  while (low + 1 < high) {
    const mid = (low + high) >>> 1;
    if (lines[mid].start <= offset) low = mid;
    else high = mid;
  }
  return low;
}
