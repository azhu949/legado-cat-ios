import { truncateRssSummary, type RssArticle } from '@/services/rss';
import type { RssSource } from '@/services/rssSources';

export interface RssArticleRowProps {
  items: RssArticle[];
  source: RssSource;
  readLinks: Set<string>;
  onOpen: (item: RssArticle) => void;
}

/** 瀑布布局分小批排两列，保留列表的虚拟化，避免整页图片同时解码。 */
export function rssArticleRows(articles: RssArticle[], layout: number) {
  const size = layout === 3 ? 10 : layout === 2 ? 2 : layout === 4 ? 3 : 1;
  const rows: RssArticle[][] = [];
  for (let i = 0; i < articles.length; i += size) rows.push(articles.slice(i, i + size));
  return rows;
}

export function rssArticleColumns(items: RssArticle[], layout: number) {
  const count = layout === 4 ? 3 : layout >= 2 ? 2 : 1;
  return Array.from({ length: count }, (_, column) =>
    items.filter((_, index) => index % count === column),
  );
}

export function rssArticlePreview(item: RssArticle, source: RssSource, readLinks: Set<string>) {
  const read = source.enableReadRecord && readLinks.has(item.link);
  return {
    read,
    summary: source.articleStyle === 0 ? truncateRssSummary(item.summary) : '',
    image: item.image && /^(?:https?:\/\/|data:image\/)/i.test(item.image) ? item.image : null,
    meta: [read ? '已读' : '', item.pubDate].filter(Boolean).join(' · '),
  };
}
