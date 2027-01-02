import { Link, router } from 'expo-router';
import { useContext, useLayoutEffect, useRef, type ReactElement, type RefObject } from 'react';

import type { BookGroup, BookWithProgress } from '@/domain';
import { bookActionLabel, shelfBookKind } from '@/features/book/bookKind';
import { BookOpeningContext } from './BookOpening';

export type BookMenuContent = (props: {
  book: BookWithProgress;
  zoomOnOpen: boolean;
  onPress?: () => void;
}) => ReactElement;

interface BookContextMenuProps {
  book: BookWithProgress;
  /** 可移入的自定义分组；没有分组时不显示「移动到分组」 */
  groups: readonly BookGroup[];
  onOpenDetail: (book: BookWithProgress) => void;
  onToggleFavorite: (book: BookWithProgress) => void;
  /** groupId 为 null 表示移出分组，回到「未分组」 */
  onMoveToGroup: (book: BookWithProgress, groupId: string | null) => void;
  onRemove: (book: BookWithProgress) => void;
  children: BookMenuContent;
}

// 菜单和点按共用 Link 注入的跳转，才能从同一个封面展开阅读页。
function BookReadTrigger({
  readRef,
  onPress,
  render,
}: {
  readRef: RefObject<(() => void) | null>;
  onPress?: () => void;
  render: (onPress?: () => void) => ReactElement;
}) {
  useLayoutEffect(() => {
    readRef.current = onPress ?? null;
    return () => {
      readRef.current = null;
    };
  }, [onPress, readRef]);

  return render(onPress);
}

/**
 * 长按书籍弹出系统上下文菜单（iOS 原生 UIContextMenu，长按时书籍会被抬起），点按直接进入阅读页。
 *
 * 借用 expo-router 的 Link.Menu 实现：不传 Link.Preview 时，抬起的预览就是书籍视图本身，
 * 也不用给每本书单独挂一个 SwiftUI 宿主视图。
 */
export function BookContextMenu({
  book,
  groups,
  onOpenDetail,
  onToggleFavorite,
  onMoveToGroup,
  onRemove,
  children,
}: BookContextMenuProps) {
  const currentGroupId = book.groupId ?? null;
  const openCover = useContext(BookOpeningContext);
  const zoomOnOpen = openCover !== null;
  const readRef = useRef<(() => void) | null>(null);
  const href = { pathname: '/reader/[id]', params: { id: book.id } } as const;

  return (
    <Link
      href={href}
      push
      asChild
      onPress={(event) => {
        if (!event?.defaultPrevented) openCover?.(book);
      }}
    >
      <Link.Trigger>
        <BookReadTrigger
          readRef={readRef}
          render={(onPress) => children({ book, zoomOnOpen, onPress })}
        />
      </Link.Trigger>

      <Link.Menu>
        <Link.MenuAction
          icon={shelfBookKind(book) === 'audio' ? 'headphones' : 'book'}
          onPress={() => {
            if (readRef.current) {
              readRef.current();
            } else {
              openCover?.(book);
              router.push(href);
            }
          }}
        >
          {bookActionLabel(shelfBookKind(book) === 'audio', book.lastReadAt !== null)}
        </Link.MenuAction>

        <Link.MenuAction icon="info.circle" onPress={() => onOpenDetail(book)}>
          书籍详情
        </Link.MenuAction>

        <Link.MenuAction
          icon={book.isFavorite ? 'star.slash' : 'star'}
          onPress={() => onToggleFavorite(book)}
        >
          {book.isFavorite ? '取消收藏' : '收藏'}
        </Link.MenuAction>

        {groups.length > 0 ? (
          <Link.Menu title="移动到分组" icon="folder">
            <Link.MenuAction
              isOn={currentGroupId === null}
              onPress={() => onMoveToGroup(book, null)}
            >
              未分组
            </Link.MenuAction>

            {groups.map((group) => (
              <Link.MenuAction
                key={group.id}
                isOn={currentGroupId === group.id}
                onPress={() => onMoveToGroup(book, group.id)}
              >
                {group.name}
              </Link.MenuAction>
            ))}
          </Link.Menu>
        ) : null}

        {/* 危险操作单独成组，菜单里会用分隔线隔开 */}
        <Link.Menu inline>
          <Link.MenuAction icon="trash" destructive onPress={() => onRemove(book)}>
            移出书架
          </Link.MenuAction>
        </Link.Menu>
      </Link.Menu>
    </Link>
  );
}
