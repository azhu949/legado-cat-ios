import { RNHostView } from '@expo/ui/swift-ui';
import { View } from 'react-native';

import { BookCover } from '@/features/bookshelf/components/BookCover';
import { coverToneIndex } from '@/features/bookshelf/utils/coverTone';
import type { ReadingHistoryEntry } from '@/services/readingHistory';
import { useAppTheme } from '@/theme';

interface ReadingHistoryCoverProps {
  entry: ReadingHistoryEntry;
  width: number;
  height: number;
  borderRadius?: number;
  recycled?: boolean;
}

/** 复用书架的封面与加载失败回退，点击和读屏都交给外层 SwiftUI 按钮。 */
export function ReadingHistoryCover({
  entry,
  width,
  height,
  borderRadius,
  recycled,
}: ReadingHistoryCoverProps) {
  const theme = useAppTheme();

  return (
    <RNHostView matchContents>
      <View collapsable={false} pointerEvents="none" accessibilityElementsHidden>
        <BookCover
          key={entry.bookId}
          title={entry.bookTitle}
          author={entry.bookAuthor ?? undefined}
          coverUrl={entry.bookCoverUrl}
          toneIndex={coverToneIndex(entry.bookId, theme.coverTones.length)}
          width={width}
          height={height}
          borderRadius={borderRadius}
          transitionRole={recycled ? 'recycled' : undefined}
        />
      </View>
    </RNHostView>
  );
}
