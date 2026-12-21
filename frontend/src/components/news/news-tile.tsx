import { useEffect, useMemo } from "react";
import { Newspaper, RefreshCw, SlidersHorizontal } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Tile } from "@/components/shared/tile";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { INTERESTS, isInterestId } from "@/lib/interests";
import { rankNewsArticles } from "@/lib/news-ranking";
import { useNewsStore } from "@/stores/news-store";
import { useProfileStore } from "@/stores/profile-store";
import { NewsList } from "./news-list";
import { useTranslationsStore } from "@/stores/translations-store";
import {
  NEWS_REACTIONS_STORAGE_KEY,
  useNewsReactionsStore,
} from "@/stores/news-reactions-store";

export function NewsTile() {
  const reactions = useNewsReactionsStore((state) => state.reactions);
  const reactionCount = useNewsReactionsStore(
    (state) => Object.keys(state.reactions).length,
  );
  const reactionsHydrated = useNewsReactionsStore((state) => state.isHydrated);
  const reactionError = useNewsReactionsStore((state) => state.storageError);
  const reactionWarning = useNewsReactionsStore(
    (state) => state.storageWarning,
  );
  const reactionsSaving = useNewsReactionsStore((state) => state.isSaving);
  const reactionAnnouncement = useNewsReactionsStore(
    (state) => state.announcement,
  );
  const clearReactions = useNewsReactionsStore((state) => state.clearReactions);
  const retryReactions = useNewsReactionsStore((state) => state.retrySave);
  const refreshReactions = useNewsReactionsStore(
    (state) => state.refreshStorage,
  );

  useEffect(() => {
    refreshReactions();
    function syncReactions(event: StorageEvent) {
      if (event.key !== NEWS_REACTIONS_STORAGE_KEY && event.key !== null)
        return;
      try {
        if (event.storageArea === localStorage) refreshReactions();
      } catch {
        refreshReactions();
      }
    }
    window.addEventListener("storage", syncReactions);
    return () => window.removeEventListener("storage", syncReactions);
  }, [refreshReactions]);
  const interestKey = useProfileStore(
    (state) => state.profile?.interests.join(",") ?? "",
  );
  const articles = useNewsStore((state) => state.articles);
  const categoryResults = useNewsStore((state) => state.categoryResults);
  const requestedKey = useNewsStore((state) =>
    state.requestedCategories.join(","),
  );
  const status = useNewsStore((state) => state.status);
  const storageReadError = useNewsStore((state) => state.storageReadError);
  const storageWriteError = useNewsStore((state) => state.storageWriteError);
  const loadNews = useNewsStore((state) => state.loadNews);
  const translationReadError = useTranslationsStore(
    (state) => state.storageReadError,
  );
  const translationWriteError = useTranslationsStore(
    (state) => state.storageWriteError,
  );
  const hasInterests = interestKey.length > 0;
  const matchesInterests = requestedKey === interestKey;
  const isLoading =
    hasInterests &&
    (!matchesInterests || status === "idle" || status === "loading");
  const visibleArticles = matchesInterests ? articles : [];
  const rankedArticles = useMemo(
    () => (matchesInterests ? rankNewsArticles(articles, reactions) : []),
    [matchesInterests, articles, reactions],
  );
  const visibleResults = matchesInterests ? categoryResults : [];
  const unavailable = matchesInterests && status === "unavailable";

  function refresh() {
    if (hasInterests)
      void loadNews(interestKey.split(",").filter(isInterestId));
  }

  useEffect(() => {
    if (interestKey) void loadNews(interestKey.split(",").filter(isInterestId));
  }, [interestKey, loadNews]);

  const badge = !hasInterests
    ? null
    : isLoading
      ? "Обновляем…"
      : status === "stale"
        ? "Сохранённые"
        : status === "partial"
          ? "Часть данных"
          : unavailable
            ? "Недоступны"
            : null;
  const chooseInterests = (
    <Button asChild variant="secondary" size="sm">
      <a href="#profile">
        {hasInterests ? "Изменить интересы" : "Выбрать интересы"}
      </a>
    </Button>
  );
  const statusMessage = !hasInterests
    ? ""
    : isLoading
      ? "Обновляем новости."
      : visibleArticles.length
        ? `В подборке ${visibleArticles.length} новостей.${status === "fresh" ? " Данные обновлены." : " Есть категории, которые не удалось обновить."}`
        : "";

  return (
    <Tile
      area="news"
      title="Новости"
      icon={Newspaper}
      contentClassName="flex flex-col gap-3"
      headerActions={
        <>
          {badge && <Badge variant="secondary">{badge}</Badge>}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={refresh}
            disabled={!hasInterests || isLoading}
            aria-label="Обновить новости"
          >
            <RefreshCw aria-hidden="true" /> Обновить
          </Button>
        </>
      }
    >
      <p role="status" aria-atomic="true" className="sr-only">
        {statusMessage}
      </p>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {reactionsSaving ? "Сохраняем реакции…" : `Реакций: ${reactionCount}`}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={
              !reactionsHydrated ||
              reactionsSaving ||
              (reactionCount === 0 && !reactionError && !reactionWarning)
            }
            onClick={() => void clearReactions()}
          >
            Сбросить реакции
          </Button>
        </div>
        <p role="status" aria-atomic="true" className="sr-only">
          {reactionsSaving ? "Сохраняем реакции…" : reactionAnnouncement}
        </p>
        {visibleArticles.length > 0 && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            Сначала «интересно», затем без реакции и «не интересно». Сброс
            возвращает исходный порядок, сохраняя интересы.
          </p>
        )}
      </div>
      {reactionWarning && (
        <p
          role="status"
          className="text-xs text-muted-foreground wrap-anywhere"
        >
          {reactionWarning}
        </p>
      )}
      {reactionError && (
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="text-xs text-destructive wrap-anywhere">
            {reactionError}
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void retryReactions()}
            disabled={reactionsSaving}
            aria-label="Повторить чтение или сохранение реакций"
          >
            Повторить
          </Button>
        </div>
      )}
      {!hasInterests ? (
        <EmptyState
          icon={SlidersHorizontal}
          title="Что вам интересно?"
          description="Выберите интересы в профиле — соберём новости по вашим темам."
          action={chooseInterests}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs leading-relaxed text-muted-foreground">
            <p className="wrap-anywhere">
              Темы:{" "}
              {INTERESTS.filter(({ id }) => interestKey.split(",").includes(id))
                .map(({ label }) => label)
                .join(", ")}
              .
            </p>
            <a
              href="#profile"
              className="w-fit rounded-sm text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
            >
              Изменить интересы
            </a>
          </div>
          {!unavailable && visibleResults.some(
            (result) => result.notice || result.status === "unavailable",
          ) && (
            <ul
              aria-label="Состояние категорий"
              className="flex flex-col gap-2 rounded-lg bg-secondary p-3 text-xs leading-relaxed"
            >
              {visibleResults.map((result) => {
                const message =
                  result.notice ??
                  (result.status === "unavailable"
                    ? "Источник временно недоступен. Попробуйте обновить позже."
                    : null);
                if (!message) return null;
                return (
                  <li key={result.category} className="wrap-anywhere">
                    <span className="font-medium">
                      {INTERESTS.find(({ id }) => id === result.category)
                        ?.label ?? result.category}
                      :{" "}
                    </span>
                    {message}
                  </li>
                );
              })}
            </ul>
          )}
          {[
            storageReadError,
            storageWriteError,
            translationReadError,
            translationWriteError,
          ]
            .filter((message): message is string => Boolean(message))
            .map((message) => (
              <p
                key={message}
                role="alert"
                className="text-xs leading-relaxed text-destructive wrap-anywhere"
              >
                {message}
              </p>
            ))}
          <div aria-busy={isLoading} className="flex min-w-0 flex-col gap-3">
            {visibleArticles.length > 0 ? (
              <NewsList items={rankedArticles} />
            ) : isLoading ? (
              <div aria-hidden="true" className="flex flex-col gap-3">
                {[0, 1, 2].map((item) => (
                  <div
                    key={item}
                    className="flex flex-col gap-3 rounded-xl border p-4"
                  >
                    <Skeleton className="h-3 w-24 motion-reduce:animate-none" />
                    <Skeleton className="h-5 w-full motion-reduce:animate-none" />
                    <Skeleton className="h-16 w-full motion-reduce:animate-none" />
                    <Skeleton className="h-8 w-40 motion-reduce:animate-none" />
                  </div>
                ))}
              </div>
            ) : unavailable ? (
              <ErrorState
                message="Не удалось загрузить новости. Попробуйте ещё раз позже."
                onRetry={refresh}
              />
            ) : (
              <EmptyState
                icon={Newspaper}
                title="Пока нет новостей"
                description="В доступной подборке нет материалов по этим темам. Попробуйте обновить новости позже или изменить интересы."
                action={chooseInterests}
              />
            )}
          </div>
        </>
      )}
    </Tile>
  );
}
