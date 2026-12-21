import { hasControlCharacters, hasVisibleText } from "./text-validation";

export const HABIT_NAME_MIN_LENGTH = 2;
export const HABIT_NAME_MAX_LENGTH = 80;

type HabitNameValidation =
  | { success: true; name: string }
  | { success: false; message: string };

export function validateHabitName(value: unknown): HabitNameValidation {
  if (typeof value !== "string" || !value.trim()) {
    return { success: false, message: "Введите название привычки." };
  }
  const name = value.trim();
  if (!hasVisibleText(name))
    return { success: false, message: "Введите видимое название привычки." };
  if (hasControlCharacters(value))
    return { success: false, message: "Название не должно содержать управляющие символы." };
  const length = Array.from(name).length;
  if (length < HABIT_NAME_MIN_LENGTH) {
    return {
      success: false,
      message: `Минимум ${HABIT_NAME_MIN_LENGTH} символа в названии.`,
    };
  }
  if (length > HABIT_NAME_MAX_LENGTH) {
    return {
      success: false,
      message: `Не более ${HABIT_NAME_MAX_LENGTH} символов в названии.`,
    };
  }
  return { success: true, name };
}
