import { useId } from "react";
import { Sun, UserRound } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Tile } from "@/components/shared/tile";
import { Title } from "@/components/shared/title";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCalendarDate } from "@/lib/date";
import {
  getDailyAffirmation,
  getHoroscopeFallback,
} from "@/lib/horoscope-fallback";
import { getZodiacSign } from "@/lib/zodiac";
import { useCalendarStore } from "@/stores/calendar-store";
import { useProfileStore } from "@/stores/profile-store";

export function HoroscopeTile() {
  const selectedDate = useCalendarStore((state) => state.selectedDate);
  const birthDate = useProfileStore(
    (state) => state.profile?.birthDate ?? null,
  );
  const horoscopeTitleId = useId();
  const affirmationTitleId = useId();
  const dateLabel = formatCalendarDate(selectedDate);
  // Знак определяется по профилю, а не по выбранному дню календаря.
  const zodiac = birthDate ? getZodiacSign(birthDate) : null;
  const horoscope = zodiac
    ? getHoroscopeFallback(selectedDate, zodiac.id)
    : null;
  const affirmation = getDailyAffirmation(selectedDate);
  const disclaimer = affirmation?.disclaimer ?? horoscope?.disclaimer;
  const statusMessage =
    horoscope && affirmation && zodiac
      ? `Гороскоп для знака ${zodiac.label} и установка на ${dateLabel} обновлены.`
      : horoscope && zodiac
        ? `Гороскоп для знака ${zodiac.label} на ${dateLabel} обновлён.`
        : affirmation
          ? `Установка на ${dateLabel} обновлена.`
          : "";

  return (
    <Tile
      area="horoscope"
      title="Гороскоп"
      icon={Sun}
      contentClassName="flex flex-col gap-5"
    >
      {dateLabel ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <time dateTime={selectedDate} className="text-sm font-medium">
              {dateLabel}
            </time>
            <Badge variant="secondary">Для развлечения</Badge>
          </div>
          <section
            aria-labelledby={birthDate === null ? undefined : horoscopeTitleId}
            className="flex flex-col gap-2"
          >
            {birthDate !== null && (
              <Title as="h3" id={horoscopeTitleId}>
                {zodiac ? `Гороскоп · ${zodiac.label}` : "Ваш гороскоп"}
              </Title>
            )}
            {birthDate === null ? (
              <EmptyState
                icon={UserRound}
                title="Нужна дата рождения"
                description="Заполните профиль, чтобы увидеть гороскоп для своего знака зодиака."
                action={
                  <Button asChild variant="secondary">
                    <a href="#profile">Перейти к профилю</a>
                  </Button>
                }
                className="py-2"
              />
            ) : !zodiac ? (
              <p
                role="alert"
                className="text-sm leading-relaxed text-destructive"
              >
                Не удалось определить знак зодиака. Проверьте дату рождения в
                профиле.
              </p>
            ) : horoscope ? (
              <p className="text-sm leading-relaxed wrap-break-word">
                {horoscope.text}
              </p>
            ) : (
              <p
                role="alert"
                className="text-sm leading-relaxed text-destructive"
              >
                Локальный гороскоп для этой даты недоступен. Выберите другой
                день в календаре.
              </p>
            )}
          </section>
          <section
            aria-labelledby={affirmationTitleId}
            className="flex flex-col gap-2 rounded-lg bg-secondary p-4"
          >
            <Title as="h3" id={affirmationTitleId}>
              Установка дня
            </Title>
            {affirmation ? (
              <p className="text-sm leading-relaxed wrap-break-word">
                {affirmation.text}
              </p>
            ) : (
              <p
                role="alert"
                className="text-sm leading-relaxed text-destructive"
              >
                Установка для этой даты недоступна. Выберите другой день в
                календаре.
              </p>
            )}
          </section>
          {disclaimer && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {disclaimer}
            </p>
          )}
        </>
      ) : (
        <p role="alert" className="text-sm leading-relaxed text-destructive">
          Выберите существующую дату в календаре.
        </p>
      )}
      <p role="status" aria-atomic="true" className="sr-only">
        {statusMessage}
      </p>
    </Tile>
  );
}
