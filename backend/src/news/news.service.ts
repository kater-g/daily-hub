import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { env } from "../config/env.js";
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
  original.hash = "";
  for (const key of [...original.searchParams.keys()]) {
    if (/^utm_/i.test(key) || ["fbclid", "gclid"].includes(key.toLowerCase()))
      original.searchParams.delete(key);
  }
  original.searchParams.sort();
  return {
    id: `news_${createHash("sha256").update(original.href).digest("hex")}`,
    categories: [category],
    title,
    summary: text(item.content),
    language: "en",
    source: { name: original.hostname, url: `${original.origin}/` },
    originalUrl: original.href,
    publishedAt: null,
    publicationLabel:
      [text(item.date), text(item.time)].filter(Boolean).join(" ") || null,
    imageUrl: httpUrl(item.imageUrl)?.href ?? null,
  };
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
  ];

  async list(input: unknown) {
    if (input !== undefined && typeof input !== "string")
      invalid("categories", "Ожидается список категорий через запятую.");
    const requested = [
      ...new Set(
        ((input as string | undefined) ?? "technology,science,world")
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
      requested.map(async (category) => {
        const attemptedAt = new Date().toISOString();
        try {
          const url = new URL(env.inshortsApiUrl);
          url.searchParams.set("category", category);
          const body = object(await fetchJson(url, 10_000));
          if (
            !body ||
            body.success !== true ||
            body.category !== category ||
            !Array.isArray(body.data)
          ) {
            throw new SourceError("UPSTREAM_INVALID_RESPONSE");
          }
          const articles = body.data
            .map((value) => article(value, category))
            .filter((value): value is Article => value !== null);
          if (body.data.length && !articles.length)
            throw new SourceError("UPSTREAM_INVALID_RESPONSE");
          return {
            articles,
            categoryResult: {
              category,
              status: "fresh",
              fetchedAt: new Date().toISOString(),
              attemptedAt,
              articleIds: [...new Set(articles.map((item) => item.id))],
              issue: null,
            },
          };
        } catch (error) {
          if (!(error instanceof SourceError)) throw error;
          return {
            articles: [] as Article[],
            categoryResult: {
              category,
              status: "unavailable",
              fetchedAt: null,
              attemptedAt,
              articleIds: [],
              issue: {
                code: error.code,
                message: "Не удалось загрузить категорию.",
                retryable: true,
                retryAfterSeconds: error.retryAfterSeconds,
              },
            },
          };
        }
      }),
    );
    const merged = new Map<string, { article: Article; fetchedAt: string }>();
    for (const result of results) {
      for (const item of result.articles) {
        const existing = merged.get(item.id);
        const fetchedAt = result.categoryResult.fetchedAt!;
        if (!existing) merged.set(item.id, { article: item, fetchedAt });
        else {
          const categories = [
            ...new Set([...existing.article.categories, ...item.categories]),
          ];
          const selected =
            fetchedAt > existing.fetchedAt ? item : existing.article;
          merged.set(item.id, {
            article: { ...selected, categories },
            fetchedAt:
              fetchedAt > existing.fetchedAt ? fetchedAt : existing.fetchedAt,
          });
        }
      }
    }
    const data = {
      articles: [...merged.values()].map((item) => item.article),
      categoryResults: results.map((item) => item.categoryResult),
    };
    const available = results.filter(
      (result) => result.categoryResult.status === "fresh",
    ).length;
    const meta = {
      provider: "inshorts",
      status:
        available === results.length
          ? "fresh"
          : available
            ? "partial"
            : "unavailable",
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
