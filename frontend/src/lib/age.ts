import {
  differenceInFullYears,
  getTodayDate,
  parseCalendarDate,
  validateBirthDate,
} from "./date";

export { MAX_AGE } from "./date";

/** Полные годы. Для 29 февраля в невисокосный год возраст меняется 1 марта. */
export function calculateAge(
  birthDate: string,
  today: string = getTodayDate(),
): number | null {
  if (!validateBirthDate(birthDate, today).valid) return null;
  return differenceInFullYears(
    parseCalendarDate(birthDate)!,
    parseCalendarDate(today)!,
  );
}
