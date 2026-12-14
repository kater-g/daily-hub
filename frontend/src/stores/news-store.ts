import { create } from "zustand";
import { INTERESTS, isInterestId } from "@/lib/interests";
import type { InterestId } from "@/lib/interests";
import {
  DEFAULT_NEWS_CATEGORIES,
  mergeNewsArticles,
  mergeNewsSnapshots,
  newsFallbackNotice,
  parseNewsResponse,
  unavailableNewsCategory,
} from "@/lib/news";
import type {
  NewsArticle,
  NewsCategoryResult,
  NewsCategoryState,
  NewsIssue,
  NewsSnapshots,
} from "@/lib/news";
import { readNewsCache, writeNewsCache } from "@/lib/news-storage";

type NewsStatus =
  | "idle"
  | "loading"
  | "fresh"
  | "stale"
  | "partial"
  | "unavailable";
type NewsStore = {
  articles: NewsArticle[];
  categoryResults: NewsCategoryState[];
  requestedCategories: InterestId[];
  snapshots: NewsSnapshots;
  status: NewsStatus;
  error: string | null;
  storageReadError: string | null;
  storageWriteError: string | null;
  storageError: string | null;
  isHydrated: boolean;
  hydrate: () => void;
  loadNews: (categories?: readonly InterestId[]) => Promise<void>;
};

const REQUEST_TIMEOUT_MS = 15_000;

function storageErrors(readError: string | null, writeError: string | null) {
  return {
    storageReadError: readError,
    storageWriteError: writeError,
    storageError: readError ?? writeError,
  };
}

function retryAfterSeconds(header: string | null): number | null {
  if (!header) return null;
  const value = header.trim();
  if (/^\d+$/.test(value)) {
    const seconds = Number(value);
    return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : null;
  }
  const date = Date.parse(value);
  const remaining = Math.ceil((date - Date.now()) / 1000);
  return Number.isSafeInteger(remaining) && remaining > 0 ? remaining : null;
}

class NewsHttpError extends Error {
  readonly issue: NewsIssue;

  constructor(response: Response) {
    const message = `Сервер новостей вернул HTTP ${response.status}.`;
    super(message);
    this.issue = {
      code: "CLIENT_HTTP_ERROR",
      message,
      retryable:
        [408, 425, 429].includes(response.status) || response.status >= 500,
      retryAfterSeconds: retryAfterSeconds(response.headers.get("Retry-After")),
    };
  }
}

function applyClientFallback(
  result: NewsCategoryResult,
  snapshots: NewsSnapshots,
): NewsCategoryResult {
  if (result.status === "fresh") return result;
  const snapshot = snapshots[result.category];
  if (
    !snapshot ||
    (result.snapshot && result.snapshot.fetchedAt >= snapshot.fetchedAt)
  )
    return result;
  return {
    ...result,
    status: "stale",
    source: "client",
    snapshot,
    notice: newsFallbackNotice(snapshot.fetchedAt),
  };
}

export const useNewsStore = create<NewsStore>()((set, get) => {
  let active: {
    key: string;
    controller: AbortController;
    promise: Promise<void>;
  } | null = null;

  return {
    articles: [],
    categoryResults: [],
    requestedCategories: [],
    snapshots: {},
    status: "idle",
    error: null,
    ...storageErrors(null, null),
    isHydrated: false,
    hydrate: () => {
      const saved = readNewsCache();
      set({
        snapshots: mergeNewsSnapshots(get().snapshots, saved.snapshots),
        ...storageErrors(saved.error, get().storageWriteError),
        isHydrated: true,
      });
    },
    loadNews: (input = DEFAULT_NEWS_CATEGORIES) => {
      if (!Array.isArray(input) || !input.every(isInterestId)) {
        active?.controller.abort();
        active = null;
        set({
          status: "unavailable",
          error: "Выберите интересы из доступного списка.",
          requestedCategories: [],
          articles: [],
          categoryResults: [],
        });
        return Promise.resolve();
      }
      const requested = [
        ...new Set(input.length ? input : DEFAULT_NEWS_CATEGORIES),
      ];
      const key = requested.join(",");
      if (active?.key === key) return active.promise;
      active?.controller.abort();
      // Этот сигнал отменяет всю операцию, включая ожидание записи кэша.
      const controller = new AbortController();
      const promise = Promise.resolve()
        .then(async () => {
          if (active?.controller !== controller) return;
          const attemptedAt = new Date().toISOString();
          const networkController = new AbortController();
          const abortNetwork = () => networkController.abort();
          controller.signal.addEventListener("abort", abortNetwork, {
            once: true,
          });
          const timer = setTimeout(
            () => networkController.abort(),
            REQUEST_TIMEOUT_MS,
          );
          let outcomes: NewsCategoryResult[];
          try {
            const base = import.meta.env.VITE_API_BASE_URL?.trim();
            if (!base) throw new Error("Missing API URL");
            const url = new URL(
              `${base.replace(/\/$/, "")}/news`,
              window.location.origin,
            );
            url.searchParams.set("categories", key);
            const response = await fetch(url, {
              signal: networkController.signal,
              headers: { Accept: "application/json" },
              cache: "no-store",
            });
            if (!response.ok && response.status !== 503) {
              const error = new NewsHttpError(response);
              await response.body?.cancel().catch(() => undefined);
              throw error;
            }
            let body: unknown;
            try {
              body = await response.json();
            } catch (error) {
              if (!response.ok && !networkController.signal.aborted)
                throw new NewsHttpError(response);
              throw error;
            }
            outcomes = parseNewsResponse(body, requested, attemptedAt);
            if (!response.ok) {
              const httpIssue = new NewsHttpError(response).issue;
              outcomes = outcomes.map((result) => {
                if (
                  result.status === "unavailable" &&
                  result.issue.code !== "CLIENT_INVALID_RESPONSE"
                ) {
                  return {
                    ...result,
                    issue: {
                      ...result.issue,
                      retryAfterSeconds:
                        result.issue.retryAfterSeconds ??
                        httpIssue.retryAfterSeconds,
                    },
                  };
                }
                return unavailableNewsCategory(
                  result.category,
                  httpIssue,
                  attemptedAt,
                );
              });
            }
          } catch (error) {
            if (active?.controller !== controller) return;
            const issue: NewsIssue =
              error instanceof NewsHttpError
                ? error.issue
                : {
                    code: networkController.signal.aborted
                      ? "CLIENT_TIMEOUT"
                      : error instanceof SyntaxError
                        ? "CLIENT_INVALID_RESPONSE"
                        : "CLIENT_NETWORK_ERROR",
                    message: networkController.signal.aborted
                      ? "Сервер не ответил вовремя."
                      : error instanceof SyntaxError
                        ? "Сервер вернул некорректный ответ."
                        : "Не удалось связаться с сервером новостей.",
                    retryable: true,
                    retryAfterSeconds: null,
                  };
            outcomes = requested.map((category) =>
              unavailableNewsCategory(category, issue, attemptedAt),
            );
          } finally {
            clearTimeout(timer);
            controller.signal.removeEventListener("abort", abortNetwork);
          }
          if (active?.controller !== controller) return;
          const saved = readNewsCache();
          let snapshots = mergeNewsSnapshots(get().snapshots, saved.snapshots);
          const acceptedFresh = new Set<InterestId>();
          for (const result of outcomes) {
            if (!result.snapshot) continue;
            const previous = snapshots[result.category];
            if (!previous || result.snapshot.fetchedAt >= previous.fetchedAt) {
              snapshots[result.category] = result.snapshot;
              if (result.status === "fresh") acceptedFresh.add(result.category);
            }
          }
          // Передаёт только изменения. Сюда входят и снимки, не записанные ранее.
          const updates: NewsSnapshots = {};
          for (const { id } of INTERESTS) {
            const snapshot = snapshots[id];
            const persisted = saved.snapshots[id];
            if (
              snapshot &&
              (!persisted ||
                snapshot.fetchedAt > persisted.fetchedAt ||
                acceptedFresh.has(id))
            )
              updates[id] = snapshot;
          }
          let readError = saved.error;
          let writeError = get().storageWriteError;
          if (Object.keys(updates).length || writeError) {
            const written = await writeNewsCache(updates, controller.signal);
            if (active?.controller !== controller) return;
            snapshots = mergeNewsSnapshots(snapshots, written.snapshots);
            readError =
              written.readError === undefined ? readError : written.readError;
            writeError = written.writeError;
          }
          snapshots = mergeNewsSnapshots(snapshots, get().snapshots);
          const categoryResults = outcomes.map((result) =>
            applyClientFallback(result, snapshots),
          );
          const available = categoryResults.some(
            (result) => result.status !== "unavailable",
          );
          const fresh = categoryResults.every(
            (result) => result.status === "fresh",
          );
          const stale = categoryResults.every(
            (result) => result.status === "stale",
          );
          const status: NewsStatus = !available
            ? "unavailable"
            : fresh
              ? "fresh"
              : stale
                ? "stale"
                : "partial";
          const error = fresh
            ? null
            : !available
              ? "Не удалось загрузить новости. Сохранённых данных для выбранных категорий нет."
              : categoryResults.some((result) => result.status === "fresh")
                ? "Часть категорий не удалось обновить."
                : "Не удалось обновить новости. Показаны сохранённые данные.";
          set({
            snapshots,
            articles: mergeNewsArticles(categoryResults),
            categoryResults,
            requestedCategories: requested,
            status,
            error,
            ...storageErrors(readError, writeError),
            isHydrated: true,
          });
        })
        .finally(() => {
          if (active?.controller === controller) active = null;
        });
      active = { key, controller, promise };
      const saved = readNewsCache();
      const snapshots = mergeNewsSnapshots(get().snapshots, saved.snapshots);
      const categoryResults = requested.map((category): NewsCategoryState => {
        const snapshot = snapshots[category];
        return snapshot
          ? {
              category,
              attemptedAt: null,
              status: "loading",
              source: "client",
              snapshot,
              issue: null,
              notice: "Сохранённые данные. Обновляем…",
            }
          : {
              category,
              attemptedAt: null,
              status: "loading",
              source: null,
              snapshot: null,
              issue: null,
              notice: null,
            };
      });
      set({
        snapshots,
        ...storageErrors(saved.error, get().storageWriteError),
        isHydrated: true,
        requestedCategories: requested,
        status: "loading",
        error: null,
        articles: mergeNewsArticles(categoryResults),
        categoryResults,
      });
      return promise;
    },
  };
});
