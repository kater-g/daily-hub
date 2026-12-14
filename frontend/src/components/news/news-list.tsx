import type { NewsArticle } from "@/lib/news";
import { NewsCard } from "./news-card";

type NewsListProps = { articles: readonly NewsArticle[] };

export function NewsList({ articles }: NewsListProps) {
  return (
    <ul
      role="list"
      aria-label="Подборка новостей"
      tabIndex={0}
      className="flex max-h-107 min-w-0 flex-col gap-3 overflow-y-auto overscroll-contain rounded-xl p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {articles.map((article) => (
        <li key={article.id} className="min-w-0">
          <NewsCard article={article} />
        </li>
      ))}
    </ul>
  );
}
