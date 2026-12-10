import { isInterestId } from "./interests";
import type { Profile } from "./profile-validation";

export const PROFILE_DRAFT_KEY = "daily-hub:profile-draft";
export type ProfileDraft = { mode: "create" | "edit"; values: Profile };

type DraftReadResult = { draft: ProfileDraft | null; error: string | null };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// Черновик может быть незавершённым: проверяет структуру, а не правила формы.
export function readProfileDraft(): DraftReadResult {
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(PROFILE_DRAFT_KEY);
  } catch {
    return { draft: null, error: "Не удалось прочитать черновик формы." };
  }
  if (raw === null) return { draft: null, error: null };
  try {
    const saved: unknown = JSON.parse(raw);
    if (
      !isRecord(saved) ||
      saved.version !== 1 ||
      (saved.mode !== "create" && saved.mode !== "edit") ||
      !isRecord(saved.values)
    ) {
      throw new Error("Invalid draft");
    }
    const values = saved.values;
    if (
      typeof values.name !== "string" ||
      typeof values.birthDate !== "string" ||
      !Array.isArray(values.interests)
    ) {
      throw new Error("Invalid draft values");
    }
    const interests = [...new Set(values.interests.filter(isInterestId))];
    return {
      draft: {
        mode: saved.mode,
        values: { name: values.name, birthDate: values.birthDate, interests },
      },
      error: values.interests.some((value) => !isInterestId(value))
        ? "Из черновика исключены недоступные интересы. Проверьте свой выбор."
        : null,
    };
  } catch {
    return {
      draft: null,
      error:
        "Черновик повреждён или имеет неподдерживаемый формат. Заполните форму заново.",
    };
  }
}

export function saveProfileDraft(draft: ProfileDraft): string | null {
  try {
    sessionStorage.setItem(
      PROFILE_DRAFT_KEY,
      JSON.stringify({ version: 1, mode: draft.mode, values: draft.values }),
    );
    return null;
  } catch {
    return "Не удалось сохранить черновик. Несохранённые изменения могут потеряться после перезагрузки.";
  }
}

export function clearProfileDraft(): string | null {
  try {
    sessionStorage.removeItem(PROFILE_DRAFT_KEY);
    return null;
  } catch {
    return "Не удалось удалить черновик. Повторите действие, когда хранилище станет доступно.";
  }
}
