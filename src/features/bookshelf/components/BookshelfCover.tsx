import { Link } from 'expo-router';

import type { BookWithProgress } from '@/domain';
import { useAppTheme } from '@/theme';
import { coverToneIndex } from '../utils/coverTone';
import { BookCover } from './BookCover';

interface BookshelfCoverProps {
  book: BookWithProgress;
  width: number;
  height: number;
  showAuthor?: boolean;
  /** 仅在 BookContextMenu 的阅读链接内启用。 */
  zoomOnOpen?: boolean;
}

export function BookshelfCover({
  book,
  width,
  height,
  showAuthor,
  zoomOnOpen,
}: BookshelfCoverProps) {
  const theme = useAppTheme();
  const cover = (
    <BookCover
      title={book.title}
      author={showAuthor ? (book.author ?? undefined) : undefined}
      coverUrl={book.coverUrl}
      toneIndex={coverToneIndex(book.id, theme.coverTones.length)}
      width={width}
      height={height}
      borderRadius={theme.radius.xs}
      transitionRole={zoomOnOpen ? 'source' : undefined}
    />
  );

  // 整行仍由 Link.Trigger 响应点按，只从封面展开，角标和进度留在书架上。
  return zoomOnOpen ? <Link.AppleZoom>{cover}</Link.AppleZoom> : cover;
}
