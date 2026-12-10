export type CalendarDate = { year: number; month: number; day: number };
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export const MIN_CALENDAR_YEAR = 1900;
export const MAX_CALENDAR_YEAR = 2100;

/** Длина месяца (1–12); недопустимые год или месяц дают null. */
export function getDaysInMonth(year: number, month: number): number | null {
  if (
    !Number.isInteger(year) ||
    year < MIN_CALENDAR_YEAR ||
    year > MAX_CALENDAR_YEAR ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  )
    return null;
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Строгий разбор календарной даты без преобразования в UTC. */
export function parseCalendarDate(value: string): CalendarDate | null {
  if (value.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const daysInMonth = getDaysInMonth(year, month);
  if (daysInMonth === null || day < 1 || day > daysInMonth) return null;
  return { year, month, day };
}

/** Локальный день пользователя в формате YYYY-MM-DD. */
export function getTodayDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  if (
    !Number.isFinite(now.getTime()) ||
    year < MIN_CALENDAR_YEAR ||
    year > MAX_CALENDAR_YEAR
  ) {
    throw new RangeError(
      `Ожидается существующая дата с годом от ${MIN_CALENDAR_YEAR} до ${MAX_CALENDAR_YEAR}.`,
    );
  }
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Сдвиг на целое число календарных дней, без локальных часовых смещений. */
export function shiftCalendarDay(value: string, offset: number): string | null {
  const date = parseCalendarDate(value);
  if (!date || !Number.isSafeInteger(offset)) return null;
  const shifted = new Date(
    Date.UTC(date.year, date.month - 1, date.day + offset),
  );
  const year = shifted.getUTCFullYear();
  if (
    !Number.isFinite(shifted.getTime()) ||
    year < MIN_CALENDAR_YEAR ||
    year > MAX_CALENDAR_YEAR
  )
    return null;
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Сдвиг месяца с сохранением числа или ограничением последним днём месяца.
 * Некорректная дата, нецелый сдвиг или выход за диапазон календаря дают null.
 */
export function shiftCalendarMonth(
  value: string,
  offset: number,
): string | null {
  const date = parseCalendarDate(value);
  if (!date || !Number.isSafeInteger(offset)) return null;

  const monthIndex = date.year * 12 + date.month - 1 + offset;
  if (
    monthIndex < MIN_CALENDAR_YEAR * 12 ||
    monthIndex > MAX_CALENDAR_YEAR * 12 + 11
  )
    return null;

  const year = Math.floor(monthIndex / 12);
  const month = (monthIndex % 12) + 1;
  const lastDay = getDaysInMonth(year, month);
  if (lastDay === null) return null;
  const day = Math.min(date.day, lastDay);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Первое число месяца в формате YYYY-MM-DD; для недопустимой даты — null. */
export function getFirstDayOfMonth(value: string): string | null {
  return parseCalendarDate(value) ? `${value.slice(0, 7)}-01` : null;
}

/** День недели первого числа: 0 — понедельник, 6 — воскресенье. */
export function getFirstWeekdayOfMonth(value: string): Weekday | null {
  const date = parseCalendarDate(value);
  if (!date) return null;
  // UTC используется только для календарной арифметики, без часового пояса пользователя.
  const weekday = new Date(Date.UTC(date.year, date.month - 1, 1)).getUTCDay();
  const mondayFirst = [6, 0, 1, 2, 3, 4, 5] as const;
  return mondayFirst[weekday];
}

const calendarDayFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** YYYY-MM-DD → «11 декабря 2026»; для недопустимой даты — null. */
export function formatCalendarDate(value: string): string | null {
  const date = parseCalendarDate(value);
  if (!date) return null;
  const calendarDay = new Date(Date.UTC(date.year, date.month - 1, date.day));
  return `${calendarDayFormatter.format(calendarDay)} ${date.year}`;
}

export const MAX_AGE = 120;

export type BirthDateValidation =
  | { valid: true }
  | {
      valid: false;
      code:
        | "required"
        | "invalid_format"
        | "invalid_date"
        | "future_date"
        | "age_limit";
      message: string;
    };

export function differenceInFullYears(
  birth: CalendarDate,
  current: CalendarDate,
): number {
  const birthdayAhead =
    current.month < birth.month ||
    (current.month === birth.month && current.day < birth.day);
  return current.year - birth.year - (birthdayAhead ? 1 : 0);
}

/** Проверяет дату рождения из формы или хранилища и возраст от 0 до MAX_AGE включительно. */
export function validateBirthDate(
  value: unknown,
  today: string = getTodayDate(),
): BirthDateValidation {
  const current = parseCalendarDate(today);
  if (!current)
    throw new RangeError(
      "Опорная дата должна быть допустимой датой YYYY-MM-DD.",
    );
  if (value == null || (typeof value === "string" && !value.trim())) {
    return {
      valid: false,
      code: "required",
      message: "Укажите дату рождения.",
    };
  }
  if (
    typeof value !== "string" ||
    value.length !== 10 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return {
      valid: false,
      code: "invalid_format",
      message: "Укажите дату в формате YYYY-MM-DD.",
    };
  }
  const birth = parseCalendarDate(value);
  if (!birth) {
    return {
      valid: false,
      code: "invalid_date",
      message: `Укажите существующую дату с годом от ${MIN_CALENDAR_YEAR} до ${MAX_CALENDAR_YEAR}.`,
    };
  }
  if (value > today) {
    return {
      valid: false,
      code: "future_date",
      message: "Дата рождения не может быть в будущем.",
    };
  }
  if (differenceInFullYears(birth, current) > MAX_AGE) {
    return {
      valid: false,
      code: "age_limit",
      message: `Возраст не должен превышать ${MAX_AGE} лет.`,
    };
  }
  return { valid: true };
}
