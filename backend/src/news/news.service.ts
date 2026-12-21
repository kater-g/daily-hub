import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { env } from "../config/env.js";
import { RequestBudget } from "../common/request-budget.js";
import {
  ApiError,
  fetchJson,
  invalid,
  object,
  SourceError,
  text,
} from "../common/api.js";

type Article = {
  id: string;
  categories: string[];
  title: string;
  summary: string | null;
  language: "en";
  source: { name: string; url: string };
  originalUrl: string;
  publishedAt: null;
  publicationLabel: string | null;
  imageUrl: string | null;
};

type Snapshot = {
  articles: Article[];
  fetchedAt: string;
};

type CategoryIssue = {
  code: string;
  message: string;
  retryable: true;
  retryAfterSeconds: number | null;
};

type CategoryOutcome = {
  category: string;
  attemptedAt: string;
} & (
  | { status: "fresh"; snapshot: Snapshot; issue: null }
  | { status: "stale"; snapshot: Snapshot; issue: CategoryIssue }
  | { status: "unavailable"; snapshot: null; issue: CategoryIssue }
);

type CategoryResult = {
  category: string;
  attemptedAt: string;
} & (
  | {
      status: "fresh";
      fetchedAt: string;
      articleIds: string[];
      issue: null;
    }
  | {
      status: "stale";
      fetchedAt: string;
      articleIds: string[];
      issue: CategoryIssue;
    }
  | {
      status: "unavailable";
      fetchedAt: null;
      articleIds: [];
      issue: CategoryIssue;
    }
);

const MAX_NEWS_RESPONSE_BYTES = 2 * 1024 * 1024;
const FRESH_TTL_MS = 15_000;

function httpUrl(value: unknown): URL | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url
      : null;
  } catch {
    return null;
  }
}

function article(value: unknown, category: string): Article | null {
  const item = object(value);
  const title = text(item?.title);
  const original = httpUrl(item?.readMoreUrl);
  if (!item || !title || !original) return null;
  // Нормализует только ключ: изменение query может сломать подписанную ссылку.
  const canonical = new URL(original.href);
  canonical.hash = "";
  for (const key of [...canonical.searchParams.keys()]) {
    if (/^utm_/i.test(key) || ["fbclid", "gclid"].includes(key.toLowerCase()))
      canonical.searchParams.delete(key);
  }
  canonical.searchParams.sort();
  return {
    id: `news_${createHash("sha256").update(canonical.href).digest("hex")}`,
    categories: [category],
    title,
    summary: text(item.content),
    language: "en",
    source: { name: original.hostname, url: `${original.origin}/` },
    originalUrl: original.href,
    // У date/time источника нет надёжного часового пояса.
    publishedAt: null,
    publicationLabel:
      [text(item.date), text(item.time)].filter(Boolean).join(" ") || null,
    imageUrl: httpUrl(item.imageUrl)?.href ?? null,
  };
}

function normalizeArticles(value: unknown, category: string): Article[] {
  const body = object(value);
  if (
    !body ||
    body.success !== true ||
    body.category !== category ||
    !Array.isArray(body.data)
  ) {
    throw new SourceError("UPSTREAM_INVALID_RESPONSE");
  }

  const articles = new Map<string, Article>();
  for (const value of body.data) {
    const normalized = article(value, category);
    if (normalized && !articles.has(normalized.id))
      articles.set(normalized.id, normalized);
  }
  if (body.data.length && !articles.size)
    throw new SourceError("UPSTREAM_INVALID_RESPONSE");
  return [...articles.values()];
}

@Injectable()
export class NewsService {
  readonly categories = [
    { id: "technology", label: "Технологии" },
    { id: "science", label: "Наука" },
    { id: "startup", label: "Стартапы" },
    { id: "business", label: "Бизнес" },
    { id: "sports", label: "Спорт" },
    { id: "entertainment", label: "Развлечения" },
    { id: "automobile", label: "Автомобили" },
    { id: "politics", label: "Политика" },
    { id: "world", label: "Мировые новости" },
  ] as const;

  // Ключи ограничены каталогом: максимум девять успешных снимков.
  private readonly snapshots = new Map<string, Snapshot>();
  private readonly inFlight = new Map<string, Promise<CategoryOutcome>>();
  private readonly budget = new RequestBudget(60);

  private loadCategory(category: string): Promise<CategoryOutcome> {
    const snapshot = this.snapshots.get(category);
    if (snapshot && Date.parse(snapshot.fetchedAt) + FRESH_TTL_MS > Date.now()) {
      return Promise.resolve({ category, attemptedAt: new Date().toISOString(), status: "fresh", snapshot, issue: null });
    }
    const pending = this.inFlight.get(category);
    if (pending) return pending;

    const request = this.fetchCategory(category).finally(() => {
      this.inFlight.delete(category);
    });
    this.inFlight.set(category, request);
    return request;
  }

  private async fetchCategory(category: string): Promise<CategoryOutcome> {
    const attemptedAt = new Date().toISOString();
    try {
      this.budget.take();
      const url = new URL(env.inshortsApiUrl);
      url.searchParams.set("category", category);
      const articles = normalizeArticles(
        await fetchJson(url, 10_000, undefined, MAX_NEWS_RESPONSE_BYTES),
        category,
      );
      const snapshot = { articles, fetchedAt: new Date().toISOString() };
      // Корректный пустой ответ тоже заменяет предыдущий снимок.
      this.snapshots.set(category, snapshot);
      return { category, attemptedAt, status: "fresh", snapshot, issue: null };
    } catch (error) {
      if (!(error instanceof SourceError)) throw error;
      const snapshot = this.snapshots.get(category) ?? null;
      const issue: CategoryIssue = {
        code: error.code,
        message: snapshot
          ? "Не удалось обновить категорию. Показаны сохранённые данные."
          : "Не удалось загрузить категорию.",
        retryable: true,
        retryAfterSeconds: error.retryAfterSeconds,
      };
      if (snapshot)
        return { category, attemptedAt, status: "stale", snapshot, issue };
      return {
        category,
        attemptedAt,
        status: "unavailable",
        snapshot: null,
        issue,
      };
    }
  }

  async list(input: unknown) {
    if (input !== undefined && typeof input !== "string")
      invalid("categories", "Ожидается список категорий через запятую.");
    const requested = [
      ...new Set(
        (input ?? "technology,science,world")
          .split(",")
          .map((value) => value.trim()),
      ),
    ];
    if (
      requested.some(
        (id) => !this.categories.some((category) => category.id === id),
      )
    ) {
      invalid("categories", "Укажите категории из каталога.");
    }

    const results = await Promise.all(
      requested.map((category) => this.loadCategory(category)),
    );
    const merged = new Map<string, { article: Article; fetchedAt: string }>();
    for (const { snapshot } of results) {
      if (!snapshot) continue;
      for (const item of snapshot.articles) {
        const existing = merged.get(item.id);
        if (!existing) {
          // Слияние категорий ответа не должно менять сохранённый снимок.
          merged.set(item.id, {
            article: { ...item, categories: [...item.categories] },
            fetchedAt: snapshot.fetchedAt,
          });
          continue;
        }
        const categories = [
          ...new Set([...existing.article.categories, ...item.categories]),
        ];
        const newer = snapshot.fetchedAt > existing.fetchedAt;
        merged.set(item.id, {
          article: { ...(newer ? item : existing.article), categories },
          fetchedAt: newer ? snapshot.fetchedAt : existing.fetchedAt,
        });
      }
    }
    const categoryResults = results.map((result): CategoryResult => {
      const common = {
        category: result.category,
        attemptedAt: result.attemptedAt,
      };
      if (result.status === "unavailable") {
        return {
          ...common,
          status: "unavailable",
          fetchedAt: null,
          articleIds: [],
          issue: result.issue,
        };
      }
      const snapshotFields = {
        ...common,
        fetchedAt: result.snapshot.fetchedAt,
        articleIds: result.snapshot.articles.map((item) => item.id),
      };
      if (result.status === "fresh")
        return { ...snapshotFields, status: "fresh", issue: null };
      return { ...snapshotFields, status: "stale", issue: result.issue };
    });
    const data = {
      articles: [...merged.values()].map((item) => item.article),
      categoryResults,
    };
    const available = categoryResults.some(
      (result) => result.status !== "unavailable",
    );
    const meta = {
      provider: "inshorts",
      status: !available
        ? "unavailable"
        : categoryResults.every((result) => result.status === "fresh")
          ? "fresh"
          : categoryResults.every((result) => result.status === "stale")
            ? "stale"
            : "partial",
      requestedCategories: requested,
    };
    if (!available)
      throw new ApiError(
        503,
        "NEWS_UNAVAILABLE",
        "Не удалось загрузить новости запрошенных категорий.",
        { data, meta },
      );
    return { data, meta };
  }
}
