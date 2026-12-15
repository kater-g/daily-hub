import { useEffect, useId, useRef, useState } from "react";
import { ExternalLink, Languages, ThumbsUp, ThumbsDown } from "lucide-react";
import { Title } from "@/components/shared/title";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { NewsArticle } from "@/lib/news";
import { INTERESTS } from "@/lib/interests";
import { useProfileStore } from "@/stores/profile-store";
import {
  TRANSLATION_CACHE_TTL_MS,
  cachedTranslation,
  translationKey,
} from "@/lib/translations";
import { useTranslationsStore } from "@/stores/translations-store";
import { useNewsReactionsStore } from "@/stores/news-reactions-store";

type NewsCardProps = { article: NewsArticle };

export function NewsCard({ article }: NewsCardProps) {
  const titleId = useId();
  const reasonId = `${titleId}-reason`;
  const interests = useProfileStore((state) => state.profile?.interests);
  const matchingInterests = INTERESTS.filter(
    ({ id }) => interests?.includes(id) && article.categories.includes(id),
  );
  const reaction = useNewsReactionsStore(
    (state) => state.reactions[article.id],
  );
  const reactionsHydrated = useNewsReactionsStore((state) => state.isHydrated);
  const reactionsSaving = useNewsReactionsStore((state) => state.isSaving);
  const setReaction = useNewsReactionsStore((state) => state.setReaction);
  const cardRef = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(
    () => typeof IntersectionObserver === "undefined",
  );
  const [summaryChoice, setSummaryChoice] = useState<string | null>(null);
  const titleKey = translationKey(article.title);
  const summaryKey = translationKey(article.summary ?? "");
  const titleTranslation = useTranslationsStore((state) =>
    cachedTranslation(state.entries, article.title),
  );
  const summaryTranslation = useTranslationsStore((state) =>
    cachedTranslation(state.entries, article.summary ?? ""),
  );
  const titleRequest = useTranslationsStore(
    (state) => state.requests[titleKey],
  );
  const summaryRequest = useTranslationsStore(
    (state) => state.requests[summaryKey],
  );
  const translate = useTranslationsStore((state) => state.translate);
  const title = titleTranslation?.translatedText ?? article.title;
  const showSummary = summaryChoice === summaryKey;
  const summary =
    showSummary && summaryTranslation
      ? summaryTranslation.translatedText
      : article.summary;
  const summaryLoading =
    showSummary && !summaryTranslation && summaryRequest?.status === "loading";
  const titleFailure =
    !titleTranslation && titleRequest?.status === "error"
      ? titleRequest.failure
      : null;
  const summaryFailure =
    showSummary && !summaryTranslation && summaryRequest?.status === "error"
      ? summaryRequest.failure
      : null;
  const hasTitleTranslation = Boolean(titleTranslation);
  const titleReceivedAt = titleTranslation?.receivedAt ?? null;
  const hasSummaryTranslation = showSummary && Boolean(summaryTranslation);
  const translationNotice =
    hasTitleTranslation && hasSummaryTranslation
      ? "Заголовок и описание: машинный перевод."
      : hasTitleTranslation
        ? "Заголовок: машинный перевод."
        : hasSummaryTranslation
          ? "Описание: машинный перевод."
          : "";
  const titleLoadingNotice =
    !hasTitleTranslation && titleRequest?.status === "loading"
      ? "Переводим заголовок…"
      : "";
  const publishedAt = article.publishedAt
    ? new Date(article.publishedAt)
    : null;
  const hasPublicationTime =
    publishedAt !== null && Number.isFinite(publishedAt.getTime());

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const latest = entries.at(-1);
        if (latest) setVisible(latest.isIntersecting);
      },
      { rootMargin: "80px" },
    );
    observer.observe(card);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (visible) void translate(article.title);
  }, [visible, article.title, hasTitleTranslation, translate]);

  useEffect(() => {
    if (!visible || titleReceivedAt === null) return;
    const remaining = titleReceivedAt + TRANSLATION_CACHE_TTL_MS - Date.now();
    const timer = setTimeout(
      () => void translate(article.title),
      Math.max(0, remaining) + 1,
    );
    return () => clearTimeout(timer);
  }, [visible, article.title, titleReceivedAt, translate]);

  function translateSummary() {
    if (!article.summary?.trim()) return;
    setSummaryChoice(summaryKey);
    void translate(article.summary, { retry: true });
  }

  return (
    <article
      ref={cardRef}
      aria-labelledby={titleId}
      aria-describedby={matchingInterests.length ? reasonId : undefined}
      className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-xs font-medium text-muted-foreground wrap-anywhere">
          {article.source.name}
        </p>
        <Badge variant="outline" title="Язык оригинала: английский">
          <span className="sr-only">Язык оригинала: английский. </span>EN
        </Badge>
      </div>
      {matchingInterests.length > 0 && (
        <Badge
          id={reasonId}
          variant="secondary"
          className="max-w-full rounded-md whitespace-normal text-left leading-relaxed wrap-anywhere"
        >
          По вашим интересам:{" "}
          {matchingInterests.map(({ label }) => label).join(", ")}
        </Badge>
      )}
      <Title
        as="h3"
        id={titleId}
        lang={titleTranslation ? "ru" : "en"}
        className="text-base leading-snug wrap-anywhere"
      >
        {title}
      </Title>
      <p
        role="status"
        aria-atomic="true"
        className="text-xs leading-relaxed text-muted-foreground"
      >
        {[translationNotice, titleLoadingNotice].filter(Boolean).join(" ")}
      </p>
      {titleFailure && (
        <div
          role="alert"
          className="flex flex-col items-start gap-2 text-xs leading-relaxed"
        >
          <p className="text-destructive wrap-anywhere">
            {titleFailure.message}
          </p>
          {titleFailure.retryAt !== null && (
            <p>
              Повторите после{" "}
              {new Date(titleFailure.retryAt).toLocaleString("ru-RU")}.
            </p>
          )}
          {titleFailure.retryable && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-auto max-w-full whitespace-normal text-left"
              onClick={() => void translate(article.title, { retry: true })}
            >
              Повторить перевод заголовка
            </Button>
          )}
        </div>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground wrap-anywhere">
        {hasPublicationTime && publishedAt ? (
          <>
            Опубликовано:{" "}
            <time dateTime={article.publishedAt ?? undefined}>
              {new Intl.DateTimeFormat("ru-RU", {
                day: "numeric",
                month: "long",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              }).format(publishedAt)}
            </time>
          </>
        ) : article.publicationLabel ? (
          <>Опубликовано: {article.publicationLabel}. Часовой пояс не указан.</>
        ) : (
          "Дата публикации не указана."
        )}
      </p>
      <p
        lang={
          summary
            ? showSummary && summaryTranslation
              ? "ru"
              : "en"
            : undefined
        }
        className="line-clamp-3 text-sm leading-relaxed wrap-anywhere"
      >
        {summary || "Источник не предоставил краткое описание."}
      </p>
      {summaryFailure && (
        <div
          role="alert"
          className="flex flex-col gap-1 text-xs leading-relaxed"
        >
          <p className="text-destructive wrap-anywhere">
            {summaryFailure.message}
          </p>
          {summaryFailure.retryAt !== null && (
            <p>
              Повторите после{" "}
              {new Date(summaryFailure.retryAt).toLocaleString("ru-RU")}.
            </p>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {article.summary?.trim() && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={
              summaryLoading ||
              (summaryFailure !== null && !summaryFailure.retryable)
            }
            className="h-auto max-w-full whitespace-normal text-left"
            onClick={
              showSummary && summaryTranslation
                ? () => setSummaryChoice(null)
                : translateSummary
            }
          >
            <Languages aria-hidden="true" />
            {summaryLoading
              ? "Переводим описание…"
              : showSummary && summaryTranslation
                ? "Показать оригинал"
                : summaryFailure
                  ? "Повторить перевод описания"
                  : "Перевести описание"}
          </Button>
        )}
        <Button asChild size="sm" variant="outline" className="max-w-full">
          <a
            href={article.originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Открыть источник новости «${title}» (новая вкладка)`}
          >
            Открыть источник <ExternalLink aria-hidden="true" />
          </a>
        </Button>
      </div>
      <div
        role="group"
        aria-label="Реакция на новость"
        aria-busy={reactionsSaving}
        className="flex flex-wrap gap-2"
      >
        <Button
          type="button"
          size="sm"
          variant={reaction === "like" ? "default" : "outline"}
          disabled={!reactionsHydrated || reactionsSaving}
          aria-pressed={reaction === "like"}
          aria-label={`Интересно: ${title}`}
          onClick={() =>
            void setReaction(
              article.id,
              reaction === "like" ? null : "like",
              title,
            )
          }
        >
          <ThumbsUp aria-hidden="true" /> Интересно
        </Button>
        <Button
          type="button"
          size="sm"
          variant={reaction === "dislike" ? "default" : "outline"}
          disabled={!reactionsHydrated || reactionsSaving}
          aria-pressed={reaction === "dislike"}
          aria-label={`Не интересно: ${title}`}
          onClick={() =>
            void setReaction(
              article.id,
              reaction === "dislike" ? null : "dislike",
              title,
            )
          }
        >
          <ThumbsDown aria-hidden="true" /> Не интересно
        </Button>
      </div>
    </article>
  );
}
