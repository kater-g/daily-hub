import { useId } from "react";
import { ExternalLink } from "lucide-react";
import { Title } from "@/components/shared/title";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { NewsArticle } from "@/lib/news";

type NewsCardProps = { article: NewsArticle };

export function NewsCard({ article }: NewsCardProps) {
  const titleId = useId();
  const publishedAt = article.publishedAt
    ? new Date(article.publishedAt)
    : null;
  const hasPublicationTime =
    publishedAt !== null && Number.isFinite(publishedAt.getTime());

  return (
    <article
      aria-labelledby={titleId}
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
      <Title
        as="h3"
        id={titleId}
        className="text-base leading-snug wrap-anywhere"
      >
        {article.title}
      </Title>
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
      <p className="line-clamp-3 text-sm leading-relaxed wrap-anywhere">
        {article.summary || "Источник не предоставил краткое описание."}
      </p>
      <div>
        <Button asChild size="sm" variant="outline" className="max-w-full">
          <a
            href={article.originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Открыть источник новости «${article.title}» (новая вкладка)`}
          >
            Открыть источник <ExternalLink aria-hidden="true" />
          </a>
        </Button>
      </div>
    </article>
  );
}
