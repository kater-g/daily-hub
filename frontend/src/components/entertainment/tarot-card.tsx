import { useEffect, useId } from "react";
import { Title } from "@/components/shared/title";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { formatCalendarDate } from "@/lib/date";
import { getTarotCard } from "@/lib/tarot-data";
import { useCalendarStore } from "@/stores/calendar-store";
import { TAROT_STORAGE_KEY, useTarotStore } from "@/stores/tarot-store";

export function TarotCard() {
  const titleId = useId();
  const ruleId = useId();
  const selectedDate = useCalendarStore((state) => state.selectedDate);
  const cardId = useTarotStore((state) => state.cardsByDate[selectedDate]);
  const isHydrated = useTarotStore((state) => state.isHydrated);
  const drawingDate = useTarotStore((state) => state.drawingDate);
  const error = useTarotStore((state) => state.error);
  const hydrate = useTarotStore((state) => state.hydrate);
  const drawCard = useTarotStore((state) => state.drawCard);
  const card = getTarotCard(cardId);
  const isCardDamaged = cardId === null;
  const dateLabel = formatCalendarDate(selectedDate);
  const isDrawing = drawingDate !== null;
  const pendingMessage = drawingDate
    ? `Вытягиваем карту на ${formatCalendarDate(drawingDate)}.`
    : null;

  useEffect(() => {
    hydrate();
    function syncCards(event: StorageEvent) {
      if (event.key === TAROT_STORAGE_KEY || event.key === null) hydrate();
    }
    window.addEventListener("storage", syncCards);
    return () => window.removeEventListener("storage", syncCards);
  }, [hydrate]);

  return (
    <Card
      role="region"
      aria-labelledby={titleId}
      className="min-w-0 gap-4 py-4 shadow-none"
    >
      <CardHeader className="flex flex-wrap items-center justify-between gap-2 px-4">
        <Title as="h3" id={titleId}>
          Карта Таро
        </Title>
        <Badge variant="secondary">Для развлечения</Badge>
      </CardHeader>
      <CardContent className="flex min-w-0 flex-col gap-4 px-4">
        {dateLabel ? (
          <>
            <time dateTime={selectedDate} className="text-sm font-medium">
              {dateLabel}
            </time>
            {!isHydrated ? (
              <p className="text-sm text-muted-foreground">
                Загружаем сохранённую карту…
              </p>
            ) : card ? (
              <div className="flex flex-col gap-2 rounded-lg bg-secondary p-4">
                <p className="font-semibold wrap-break-word">{card.name}</p>
                <p className="text-sm leading-relaxed wrap-break-word">
                  {card.meaning}
                </p>
              </div>
            ) : isCardDamaged ? (
              <p
                role="alert"
                className="text-sm leading-relaxed text-destructive"
              >
                Сохранённая карта на эту дату повреждена. Повторное вытягивание
                недоступно. Выберите другую дату в календаре.
              </p>
            ) : !error ? (
              <p className="text-sm leading-relaxed text-muted-foreground">
                Карта ещё не вытянута. Откройте её, когда будете готовы.
              </p>
            ) : null}
            <Button
              type="button"
              disabled={
                !isHydrated ||
                isDrawing ||
                card !== null ||
                isCardDamaged ||
                error !== null
              }
              aria-describedby={ruleId}
              onClick={() => {
                void drawCard(selectedDate);
              }}
              className="self-start"
            >
              {card
                ? "Карта уже вытянута"
                : isCardDamaged
                  ? "Карта недоступна"
                  : drawingDate === selectedDate
                    ? "Вытягиваем карту…"
                    : isDrawing
                      ? "Дождитесь сохранения"
                      : "Вытянуть карту"}
            </Button>
            {pendingMessage && (
              <p className="text-sm leading-relaxed text-muted-foreground">
                {pendingMessage}
              </p>
            )}
            <p
              id={ruleId}
              className="text-xs leading-relaxed text-muted-foreground"
            >
              Одна карта на дату: после первого вытягивания результат
              фиксируется, повторно вытянуть нельзя. Чтобы вытянуть новую,
              выберите в календаре дату, для которой ещё нет карты.
            </p>
          </>
        ) : (
          <p role="alert" className="text-sm text-destructive">
            Выберите существующую дату в календаре.
          </p>
        )}
        {error && (
          <div className="flex flex-col gap-2">
            <p
              role="alert"
              className="text-sm leading-relaxed text-destructive"
            >
              {error}
            </p>
            <Button
              type="button"
              variant="outline"
              disabled={isDrawing}
              onClick={hydrate}
              className="self-start"
            >
              Повторить загрузку
            </Button>
          </div>
        )}
        <p className="text-xs leading-relaxed text-muted-foreground">
          Развлекательная трактовка для саморефлексии.
        </p>
        <p role="status" aria-atomic="true" className="sr-only">
          {!error &&
            (pendingMessage ??
              (isHydrated && dateLabel && !isCardDamaged
                ? card
                  ? `Карта на ${dateLabel}: ${card.name}. ${card.meaning}`
                  : `На ${dateLabel} карта ещё не вытянута.`
                : ""))}
        </p>
      </CardContent>
    </Card>
  );
}
