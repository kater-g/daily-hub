import type { NewsArticle } from "@/lib/news";
import type { NewsReaction } from "@/stores/news-reactions-store";

type RankingRule = { priority: number; reason: string };
export type RankedNewsArticle = { article: NewsArticle; orderReason: string };

const REACTION_RULES: Record<NewsReaction, RankingRule> = {
  like: {
    priority: 2,
    reason: "Приоритет повышен: вы отметили «интересно».",
  },
  dislike: {
    priority: 0,
    reason: "Приоритет снижен: вы отметили «не интересно».",
  },
};
const NO_REACTION: RankingRule = {
  priority: 1,
  reason: "Без реакции: исходный порядок среди новостей без отметки.",
};

/** Ранжирует копию подборки. При равном приоритете сохраняет исходный порядок. */
export function rankNewsArticles(
  articles: readonly NewsArticle[],
  reactions: Readonly<Partial<Record<string, NewsReaction>>>,
): RankedNewsArticle[] {
  return articles
    .map((article, index) => {
      const reaction = reactions[article.id];
      const rule = reaction ? REACTION_RULES[reaction] : NO_REACTION;
      return {
        article,
        index,
        priority: rule.priority,
        orderReason: rule.reason,
      };
    })
    .sort(
      (left, right) =>
        right.priority - left.priority || left.index - right.index,
    )
    .map(({ article, orderReason }) => ({ article, orderReason }));
}
