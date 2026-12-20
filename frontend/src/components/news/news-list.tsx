import type { RankedNewsArticle } from "@/lib/news-ranking";
import { NewsCard } from "./news-card";

type NewsListProps = { items: readonly RankedNewsArticle[] };

export function NewsList({ items }: NewsListProps) {
  return (
    <ul
      role="list"
      aria-label="Подборка новостей"
      tabIndex={0}
      className="flex max-h-80 min-w-0 flex-col gap-3 overflow-y-auto overscroll-contain rounded-xl p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {items.map(({ article, orderReason }) => (
        <li key={article.id} className="min-w-0">
          <NewsCard article={article} orderReason={orderReason} />
        </li>
      ))}
    </ul>
  );
}
