import { MIN_CALENDAR_YEAR, parseCalendarDate } from "./date";
import { AFFIRMATION_PARTS, HOROSCOPE_PARTS } from "./horoscope-fallback-data";
import { ZODIAC_SIGNS } from "./zodiac";
import type { ZodiacSignId } from "./zodiac";

export type LocalDailyText = {
  date: string;
  text: string;
  origin: "local";
  entertainmentOnly: true;
  disclaimer: string;
};

export type LocalHoroscope = LocalDailyText & { sign: ZodiacSignId };

const DAY_MS = 86_400_000;
const COMBINATION_MULTIPLIER = 7919;
const COMBINATION_OFFSET = 104729;
const FIRST_DAY = Date.UTC(MIN_CALENDAR_YEAR, 0, 1);
const DISCLAIMER =
  "Локальный развлекательный текст для саморефлексии. Не является достоверным предсказанием.";

function getDayIndex(value: string): number | null {
  const date = parseCalendarDate(value);
  if (!date) return null;
  // UTC нужен для номера календарного дня: часовой пояс и переходы времени не влияют.
  return (Date.UTC(date.year, date.month - 1, date.day) - FIRST_DAY) / DAY_MS;
}

function composeText(
  seed: number,
  banks: readonly (readonly [string, ...string[]])[],
): string | null {
  const capacity = banks.reduce((total, bank) => total * bank.length, 1);
  // Проверяем до %, чтобы нехватка комбинаций не превращалась в повторы.
  if (seed >= capacity) return null;

  // В текущих каталогах capacity — степень двойки, а множитель нечётный.
  // Это перестановка без коллизий; старшие части текста меняются чаще.
  let remaining =
    (seed * COMBINATION_MULTIPLIER + COMBINATION_OFFSET) % capacity;
  const parts = banks.map((bank) => {
    const index = remaining % bank.length;
    remaining = Math.floor(remaining / bank.length);
    return bank[index];
  });
  return parts.join(" ");
}

/** Стабильный локальный гороскоп по YYYY-MM-DD и id знака; неверный ввод даёт null. */
export function getHoroscopeFallback(
  date: string,
  sign: ZodiacSignId,
): LocalHoroscope | null {
  const dayIndex = getDayIndex(date);
  const signIndex = ZODIAC_SIGNS.findIndex((item) => item.id === sign);
  if (dayIndex === null || signIndex === -1) return null;

  // Разные пары «дата + знак» получают разные номера, без хеш-коллизий.
  const seed = dayIndex * ZODIAC_SIGNS.length + signIndex;
  const text = composeText(seed, HOROSCOPE_PARTS);
  if (text === null) return null;
  return {
    date,
    sign,
    text,
    origin: "local",
    entertainmentOnly: true,
    disclaimer: DISCLAIMER,
  };
}

/** Установка зависит только от YYYY-MM-DD и не требует профиля пользователя. */
export function getDailyAffirmation(date: string): LocalDailyText | null {
  const dayIndex = getDayIndex(date);
  if (dayIndex === null) return null;
  const text = composeText(dayIndex, AFFIRMATION_PARTS);
  if (text === null) return null;
  return {
    date,
    text,
    origin: "local",
    entertainmentOnly: true,
    disclaimer: DISCLAIMER,
  };
}
