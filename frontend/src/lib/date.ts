export type CalendarDate = { year: number; month: number; day: number };

export const MIN_CALENDAR_YEAR = 1900;
export const MAX_CALENDAR_YEAR = 2100;

/** Строгий разбор календарной даты без преобразования в UTC. */
export function parseCalendarDate(value: string): CalendarDate | null {
  if (value.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (
    year < MIN_CALENDAR_YEAR ||
    year > MAX_CALENDAR_YEAR ||
    month < 1 ||
    month > 12 ||
    day < 1
  )
    return null;
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [
    31,
    leapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  if (day > daysInMonth[month - 1]) return null;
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
