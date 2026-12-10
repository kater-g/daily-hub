import { validateBirthDate } from "./date";
import { isInterestId } from "./interests";
import type { InterestId } from "./interests";

export const PROFILE_NAME_MIN_LENGTH = 2;
export const PROFILE_NAME_MAX_LENGTH = 50;

export type Profile = {
  name: string;
  birthDate: string;
  interests: InterestId[];
};

export type ProfileErrors = Partial<
  Record<"name" | "birthDate" | "interests" | "profile" | "storage", string>
>;
export type ProfileValidation =
  | { success: true; profile: Profile }
  | { success: false; errors: ProfileErrors };

export function normalizeInterests(value: unknown): InterestId[] | null {
  if (!Array.isArray(value)) return null;
  const interests: unknown[] = [...value];
  if (!interests.every(isInterestId)) return null;
  return [...new Set(interests)];
}

export function validateProfile(
  input: unknown,
  { allowEmptyInterests = false }: { allowEmptyInterests?: boolean } = {},
): ProfileValidation {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { success: false, errors: { profile: "Проверьте данные профиля." } };
  }
  const errors: ProfileErrors = {};
  const name =
    "name" in input && typeof input.name === "string" ? input.name.trim() : "";
  const nameLength = Array.from(name).length;
  if (!name) errors.name = "Укажите имя.";
  else if (nameLength < PROFILE_NAME_MIN_LENGTH)
    errors.name = `Имя должно содержать минимум ${PROFILE_NAME_MIN_LENGTH} символа.`;
  else if (nameLength > PROFILE_NAME_MAX_LENGTH)
    errors.name = `Имя должно содержать не более ${PROFILE_NAME_MAX_LENGTH} символов.`;
  const birthDate = "birthDate" in input ? input.birthDate : undefined;
  const birthDateValidation = validateBirthDate(birthDate);
  if (birthDateValidation.valid === false)
    errors.birthDate = birthDateValidation.message;
  const interests = normalizeInterests(
    "interests" in input ? input.interests : undefined,
  );
  if (interests === null)
    errors.interests = "Выберите интересы из доступного списка.";
  else if (!allowEmptyInterests && interests.length === 0)
    errors.interests = "Выберите хотя бы один интерес.";
  if (
    nameLength < PROFILE_NAME_MIN_LENGTH ||
    nameLength > PROFILE_NAME_MAX_LENGTH ||
    typeof birthDate !== "string" ||
    birthDateValidation.valid === false ||
    interests === null ||
    (!allowEmptyInterests && interests.length === 0)
  )
    return { success: false, errors };
  return { success: true, profile: { name, birthDate, interests } };
}
