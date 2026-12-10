import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { PersistStorage } from "zustand/middleware";
import { validateBirthDate } from "@/lib/date";
import { isInterestId } from "@/lib/interests";
import type { InterestId } from "@/lib/interests";
import { useStorageStatusStore } from "./storage-status-store";

export type Profile = {
  name: string;
  birthDate: string;
  interests: InterestId[];
};

export type ProfileErrors = Partial<
  Record<"name" | "birthDate" | "interests" | "profile" | "storage", string>
>;
export type ProfileSaveResult =
  | { success: true }
  | { success: false; errors: ProfileErrors };

type ProfileValidation =
  | { success: true; profile: Profile }
  | { success: false; errors: ProfileErrors };

type ProfileStore = {
  profile: Profile | null;
  saveProfile: (input: unknown) => ProfileSaveResult;
  setInterests: (interests: InterestId[]) => ProfileSaveResult;
  clearInterests: () => void;
};

type PersistedProfile = { profile: Profile | null };
const STORAGE_KEY = "daily-hub:profile";
const STORAGE_VERSION = 1;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function normalizeInterests(value: unknown): InterestId[] | null {
  if (!Array.isArray(value)) return null;
  const interests: unknown[] = [...value];
  if (!interests.every(isInterestId)) return null;
  return [...new Set(interests)];
}

function validateProfile(input: unknown): ProfileValidation {
  if (!isRecord(input)) {
    return { success: false, errors: { profile: "Проверьте данные профиля." } };
  }
  const errors: ProfileErrors = {};
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name) errors.name = "Укажите имя.";
  const birthDate = input.birthDate;
  const birthDateValidation = validateBirthDate(birthDate);
  if (birthDateValidation.valid === false)
    errors.birthDate = birthDateValidation.message;
  const interests = normalizeInterests(input.interests);
  if (interests === null)
    errors.interests = "Выберите интересы из доступного списка.";
  if (
    !name ||
    typeof birthDate !== "string" ||
    birthDateValidation.valid === false ||
    interests === null
  ) {
    return { success: false, errors };
  }
  return {
    success: true,
    profile: {
      name,
      birthDate,
      interests,
    },
  };
}

function reportStorageError(message: string | null): void {
  useStorageStatusStore.getState().setError(message);
}

// localStorage работает синхронно: persist завершает попытку записи внутри set.
function getSaveResult(): ProfileSaveResult {
  const error = useStorageStatusStore.getState().error;
  return error
    ? { success: false, errors: { storage: error } }
    : { success: true };
}

const profileStorage: PersistStorage<PersistedProfile> = {
  getItem(name) {
    let raw: string | null;
    try {
      raw = localStorage.getItem(name);
    } catch {
      reportStorageError(
        "Не удалось прочитать профиль. Изменения могут не сохраниться после перезагрузки.",
      );
      return null;
    }
    if (raw === null) {
      reportStorageError(null);
      return null;
    }
    try {
      const saved: unknown = JSON.parse(raw);
      if (!isRecord(saved) || !isRecord(saved.state))
        throw new Error("Invalid profile storage");
      if (saved.version !== STORAGE_VERSION) {
        reportStorageError(
          "Версия сохранённого профиля не поддерживается. Заполните профиль заново.",
        );
        return null;
      }
      if (saved.state.profile === null) {
        reportStorageError(null);
        return { state: { profile: null }, version: STORAGE_VERSION };
      }
      const storedProfile = saved.state.profile;
      if (!isRecord(storedProfile)) throw new Error("Invalid saved profile");
      const storedInterests = storedProfile.interests;
      // При восстановлении сохраняем известные интересы. Ввод формы по-прежнему
      // проверяется строго через validateProfile / normalizeInterests.
      const interests = Array.isArray(storedInterests)
        ? storedInterests.filter(isInterestId)
        : [];
      const interestsRecovered =
        !Array.isArray(storedInterests) ||
        storedInterests.some((interest) => !isInterestId(interest));
      const result = validateProfile({ ...storedProfile, interests });
      if (result.success === false) throw new Error("Invalid saved profile");
      reportStorageError(
        interestsRecovered
          ? "Профиль восстановлен. Недоступные или повреждённые интересы исключены; проверьте список интересов."
          : null,
      );
      return { state: { profile: result.profile }, version: STORAGE_VERSION };
    } catch {
      reportStorageError(
        "Сохранённый профиль повреждён или содержит недопустимые данные. Заполните его заново.",
      );
      return null;
    }
  },
  setItem(name, value) {
    try {
      localStorage.setItem(name, JSON.stringify(value));
      reportStorageError(null);
    } catch {
      reportStorageError(
        "Не удалось сохранить профиль. Изменения доступны только до перезагрузки страницы.",
      );
    }
  },
  removeItem(name) {
    try {
      localStorage.removeItem(name);
      reportStorageError(null);
    } catch {
      reportStorageError("Не удалось удалить сохранённый профиль из браузера.");
    }
  },
};

export const useProfileStore = create<ProfileStore>()(
  persist<ProfileStore, [], [], PersistedProfile>(
    (set, get) => ({
      profile: null,
      saveProfile: (input) => {
        const result = validateProfile(input);
        if (result.success === false) return result;
        set({ profile: result.profile });
        return getSaveResult();
      },
      setInterests: (input) => {
        const profile = get().profile;
        if (!profile)
          return {
            success: false,
            errors: { profile: "Сначала заполните профиль." },
          };
        const interests = normalizeInterests(input);
        if (!interests)
          return {
            success: false,
            errors: { interests: "Выберите интересы из доступного списка." },
          };
        set({ profile: { ...profile, interests } });
        return getSaveResult();
      },
      clearInterests: () => {
        const profile = get().profile;
        if (profile) set({ profile: { ...profile, interests: [] } });
      },
    }),
    {
      name: STORAGE_KEY,
      version: STORAGE_VERSION,
      storage: profileStorage,
      partialize: ({ profile }) => ({ profile }),
      // Восстанавливаем только проверенные данные, а не функции и статусы из JSON.
      merge: (saved, current) => {
        // Нет восстановленных данных — сохраняем текущий профиль в памяти.
        if (saved == null) return current;
        return {
          ...current,
          profile: (saved as PersistedProfile).profile,
        };
      },
    },
  ),
);

export const selectHasProfile = (state: ProfileStore): boolean =>
  state.profile !== null;
