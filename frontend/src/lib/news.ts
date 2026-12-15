import { isInterestId } from "@/lib/interests";
import type { InterestId } from "@/lib/interests";

export const DEFAULT_NEWS_CATEGORIES: readonly InterestId[] = [
  "technology",
  "science",
  "world",
];

export type NewsArticle = {
  id: string;
  categories: InterestId[];
  title: string;
  summary: string | null;
  language: "en";
  source: { name: string; url: string };
  originalUrl: string;
  publishedAt: string | null;
  publicationLabel: string | null;
  imageUrl: string | null;
};

export type NewsSnapshot = { articles: NewsArticle[]; fetchedAt: string };
export type NewsSnapshots = Partial<Record<InterestId, NewsSnapshot>>;
export type NewsIssue = {
  code: string;
  message: string;
  retryable: boolean;
  retryAfterSeconds: number | null;
};

export type NewsCategoryResult = {
  category: InterestId;
  attemptedAt: string | null;
} & (
  | {
      status: "fresh";
      source: "server";
      snapshot: NewsSnapshot;
      issue: null;
      notice: null;
    }
  | {
      status: "stale";
      source: "server" | "client";
      snapshot: NewsSnapshot;
      issue: NewsIssue;
      notice: string;
    }
  | {
      status: "unavailable";
      source: null;
      snapshot: null;
      issue: NewsIssue;
      notice: null;
    }
);

export type NewsCategoryState =
  | NewsCategoryResult
  | ({
      category: InterestId;
      attemptedAt: null;
      status: "loading";
      issue: null;
    } & (
      | { source: "client"; snapshot: NewsSnapshot; notice: string }
      | { source: null; snapshot: null; notice: null }
    ));
export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function isNewsId(value: unknown): value is string {
  return typeof value === "string" && /^news_[a-f0-9]{64}$/.test(value);
}

function isTimestamp(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return false;
  const iso = date.toISOString();
  return value === iso || value === iso.replace(".000Z", "Z");
}

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

function nullableText(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function parseArticle(value: unknown): NewsArticle | null {
  if (
    !isRecord(value) ||
    !isNewsId(value.id) ||
    !Array.isArray(value.categories) ||
    !value.categories.length ||
    !value.categories.every(isInterestId) ||
    typeof value.title !== "string" ||
    !value.title.trim() ||
    !nullableText(value.summary) ||
    value.language !== "en" ||
    !isRecord(value.source) ||
    typeof value.source.name !== "string" ||
    !value.source.name.trim() ||
    !isHttpUrl(value.source.url) ||
    !isHttpUrl(value.originalUrl) ||
    (value.publishedAt !== null && !isTimestamp(value.publishedAt)) ||
    !nullableText(value.publicationLabel) ||
    (value.imageUrl !== null && !isHttpUrl(value.imageUrl))
  )
    return null;
  return {
    id: value.id,
    categories: [...new Set(value.categories)],
    title: value.title,
    summary: value.summary,
    language: "en",
    source: { name: value.source.name, url: value.source.url },
    originalUrl: value.originalUrl,
    publishedAt: value.publishedAt,
    publicationLabel: value.publicationLabel,
    imageUrl: value.imageUrl,
  };
}

export function parseNewsSnapshot(
  value: unknown,
  category: InterestId,
): NewsSnapshot | null {
  if (
    !isRecord(value) ||
    !isTimestamp(value.fetchedAt) ||
    !Array.isArray(value.articles)
  )
    return null;
  const articles = new Map<string, NewsArticle>();
  for (const raw of value.articles) {
    const article = parseArticle(raw);
    if (!article || !article.categories.includes(category)) return null;
    if (!articles.has(article.id))
      articles.set(article.id, { ...article, categories: [category] });
  }
  return {
    articles: [...articles.values()],
    fetchedAt: new Date(value.fetchedAt).toISOString(),
  };
}

function parseIssue(value: unknown): NewsIssue | null {
  if (
    !isRecord(value) ||
    typeof value.code !== "string" ||
    !value.code ||
    typeof value.message !== "string" ||
    !value.message ||
    typeof value.retryable !== "boolean" ||
    (value.retryAfterSeconds !== null &&
      (typeof value.retryAfterSeconds !== "number" ||
        !Number.isSafeInteger(value.retryAfterSeconds) ||
        value.retryAfterSeconds < 1))
  )
    return null;
  return {
    code: value.code,
    message: value.message,
    retryable: value.retryable,
    retryAfterSeconds: value.retryAfterSeconds,
  };
}

export function unavailableNewsCategory(
  category: InterestId,
  issue: NewsIssue,
  attemptedAt: string | null,
): NewsCategoryResult {
  return {
    category,
    attemptedAt,
    status: "unavailable",
    source: null,
    snapshot: null,
    issue,
    notice: null,
  };
}

export function newsFallbackNotice(fetchedAt: string): string {
  const date = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(fetchedAt));
  return `Не удалось обновить. Данные от ${date}.`;
}

export function parseNewsResponse(
  value: unknown,
  requested: readonly InterestId[],
  attemptedAt: string,
): NewsCategoryResult[] {
  const invalid = (category: InterestId) =>
    unavailableNewsCategory(
      category,
      {
        code: "CLIENT_INVALID_RESPONSE",
        message: "Сервер вернул некорректные данные категории.",
        retryable: true,
        retryAfterSeconds: null,
      },
      attemptedAt,
    );
  const data = isRecord(value) ? value.data : null;
  if (
    !isRecord(data) ||
    !Array.isArray(data.articles) ||
    !Array.isArray(data.categoryResults)
  )
    return requested.map(invalid);

  const articles = new Map<string, NewsArticle>();
  const duplicates = new Set<string>();
  for (const raw of data.articles) {
    const article = parseArticle(raw);
    if (!article) continue;
    if (articles.has(article.id)) duplicates.add(article.id);
    else articles.set(article.id, article);
  }
  const rows = data.categoryResults;
  return requested.map((category): NewsCategoryResult => {
    const matches = rows.filter(
      (row: unknown) => isRecord(row) && row.category === category,
    );
    const row: unknown = matches[0];
    if (
      matches.length !== 1 ||
      !isRecord(row) ||
      !isTimestamp(row.attemptedAt) ||
      !Array.isArray(row.articleIds)
    )
      return invalid(category);
    const common = {
      category,
      attemptedAt: new Date(row.attemptedAt).toISOString(),
    };
    const issue = parseIssue(row.issue);
    if (row.status === "unavailable") {
      if (row.fetchedAt !== null || row.articleIds.length || !issue)
        return invalid(category);
      return unavailableNewsCategory(category, issue, common.attemptedAt);
    }
    if (
      (row.status !== "fresh" && row.status !== "stale") ||
      !isTimestamp(row.fetchedAt) ||
      (row.status === "fresh" ? row.issue !== null : !issue)
    )
      return invalid(category);
    const selected = new Map<string, NewsArticle>();
    for (const id of row.articleIds) {
      if (typeof id !== "string" || selected.has(id) || duplicates.has(id))
        return invalid(category);
      const article = articles.get(id);
      if (!article || !article.categories.includes(category))
        return invalid(category);
      selected.set(id, { ...article, categories: [category] });
    }
    for (const article of articles.values()) {
      if (article.categories.includes(category) && !selected.has(article.id))
        return invalid(category);
    }
    const snapshot = {
      articles: [...selected.values()],
      fetchedAt: new Date(row.fetchedAt).toISOString(),
    };
    if (row.status === "fresh")
      return {
        ...common,
        status: "fresh",
        source: "server",
        snapshot,
        issue: null,
        notice: null,
      };
    if (!issue) return invalid(category);
    return {
      ...common,
      status: "stale",
      source: "server",
      snapshot,
      issue,
      notice: newsFallbackNotice(snapshot.fetchedAt),
    };
  });
}

export function mergeNewsSnapshots(
  current: NewsSnapshots,
  incoming: NewsSnapshots,
): NewsSnapshots {
  const merged = { ...current };
  for (const [key, snapshot] of Object.entries(incoming)) {
    if (!isInterestId(key) || !snapshot) continue;
    const previous = merged[key];
    if (!previous || snapshot.fetchedAt > previous.fetchedAt)
      merged[key] = snapshot;
  }
  return merged;
}

export function mergeNewsArticles(
  results: readonly NewsCategoryState[],
): NewsArticle[] {
  const merged = new Map<string, { article: NewsArticle; fetchedAt: string }>();
  for (const result of results) {
    if (!result.snapshot) continue;
    for (const article of result.snapshot.articles) {
      const previous = merged.get(article.id);
      if (!previous) {
        merged.set(article.id, {
          article: { ...article, categories: [result.category] },
          fetchedAt: result.snapshot.fetchedAt,
        });
        continue;
      }
      const categories = [
        ...new Set([...previous.article.categories, result.category]),
      ];
      const newer = result.snapshot.fetchedAt > previous.fetchedAt;
      merged.set(article.id, {
        article: { ...(newer ? article : previous.article), categories },
        fetchedAt: newer ? result.snapshot.fetchedAt : previous.fetchedAt,
      });
    }
  }
  return [...merged.values()].map(({ article }) => article);
}
