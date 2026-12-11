import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { PersistStorage } from "zustand/middleware";
import { parseCalendarDate } from "@/lib/date";
import { validateHabitName } from "@/lib/habit-validation";
import { useStorageStatusStore } from "./storage-status-store";

export type Habit = {
  id: string;
  name: string;
  archived: boolean;
};

type HabitsData = {
  habits: Habit[];
  completions: Record<string, string[]>;
};
export type HabitMutationResult =
  | { status: "saved" | "memory-only" }
  | { status: "error"; message: string };

type HabitsStore = HabitsData & {
  addHabit: (name: unknown) => HabitMutationResult;
  setCompleted: (
    date: string,
    id: string,
    completed: boolean,
  ) => HabitMutationResult;
  setArchived: (id: string, archived: boolean) => HabitMutationResult;
};

const STORAGE_KEY = "daily-hub:habits";
const STORAGE_VERSION = 3;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function restoreHabits(
  value: unknown,
): { data: HabitsData; recovered: boolean } | null {
  if (
    !isRecord(value) ||
    !Array.isArray(value.habits) ||
    !isRecord(value.completions)
  )
    return null;

  const habits: Habit[] = [];
  const ids = new Set<string>();
  let recovered = false;
  for (const item of value.habits) {
    if (
      !isRecord(item) ||
      typeof item.id !== "string" ||
      !/^[a-zA-Z0-9_-]+$/.test(item.id) ||
      ids.has(item.id)
    ) {
      recovered = true;
      continue;
    }
    const result = validateHabitName(item.name);
    if (result.success === false) {
      recovered = true;
      continue;
    }
    if (item.archived !== undefined && typeof item.archived !== "boolean")
      return null;
    if (item.name !== result.name) recovered = true;
    ids.add(item.id);
    habits.push({
      id: item.id,
      name: result.name,
      archived: item.archived ?? false,
    });
  }

  const completions: Record<string, string[]> = {};
  for (const [date, items] of Object.entries(value.completions)) {
    if (!parseCalendarDate(date) || !Array.isArray(items)) {
      recovered = true;
      continue;
    }
    const completedIds = new Set<string>();
    for (const id of items) {
      if (typeof id !== "string" || !ids.has(id) || completedIds.has(id)) {
        recovered = true;
        continue;
      }
      completedIds.add(id);
    }
    if (completedIds.size > 0) completions[date] = [...completedIds];
  }
  return { data: { habits, completions }, recovered };
}

function reportStorageError(message: string | null): void {
  useStorageStatusStore.getState().setHabitsError(message);
}

function blockStorage(message: string): null {
  useStorageStatusStore.getState().setHabitsWriteBlocked(true);
  reportStorageError(message);
  return null;
}

function getMutationResult(): HabitMutationResult {
  return {
    status: useStorageStatusStore.getState().habitsError
      ? "memory-only"
      : "saved",
  };
}

const habitsStorage: PersistStorage<HabitsData> = {
  getItem(name) {
    let raw: string | null;
    try {
      raw = localStorage.getItem(name);
    } catch {
      return blockStorage(
        "Не удалось прочитать привычки. Запись отключена, чтобы защитить историю. Новые изменения доступны только в памяти; повторите загрузку после восстановления доступа.",
      );
    }
    if (raw === null) {
      useStorageStatusStore.getState().setHabitsWriteBlocked(false);
      reportStorageError(null);
      return null;
    }
    try {
      const saved: unknown = JSON.parse(raw);
      if (!isRecord(saved)) throw new Error("Invalid habits storage");
      if (saved.version !== STORAGE_VERSION) {
        return blockStorage(
          "Версия сохранённых привычек не поддерживается. Запись отключена, прежние данные сохранены. Новые изменения доступны только в памяти.",
        );
      }
      const restored = restoreHabits(saved.state);
      if (!restored) throw new Error("Invalid habits data");
      useStorageStatusStore.getState().setHabitsWriteBlocked(false);
      reportStorageError(
        restored.recovered
          ? "Привычки восстановлены частично: повреждённые записи исключены, неопределённые отметки сброшены. Проверьте историю."
          : null,
      );
      return { state: restored.data, version: STORAGE_VERSION };
    } catch {
      return blockStorage(
        "Сохранённые привычки повреждены. Запись отключена, исходные данные сохранены. Новые изменения доступны только в памяти.",
      );
    }
  },
  setItem(name, value) {
    if (useStorageStatusStore.getState().habitsWriteBlocked) return;
    try {
      localStorage.setItem(name, JSON.stringify(value));
      reportStorageError(null);
    } catch {
      reportStorageError(
        "Не удалось сохранить привычки и отметки. Изменения доступны только до перезагрузки страницы.",
      );
    }
  },
  removeItem(name) {
    if (useStorageStatusStore.getState().habitsWriteBlocked) return;
    try {
      localStorage.removeItem(name);
      reportStorageError(null);
    } catch {
      reportStorageError(
        "Не удалось удалить сохранённые привычки из браузера.",
      );
    }
  },
};

function validDate(date: string): boolean {
  return typeof date === "string" && parseCalendarDate(date) !== null;
}

export const useHabitsStore = create<HabitsStore>()(
  persist<HabitsStore, [], [], HabitsData>(
    (set, get) => ({
      habits: [],
      completions: {},
      addHabit: (input) => {
        const result = validateHabitName(input);
        if (result.success === false)
          return { status: "error", message: result.message };
        let id: string;
        try {
          id = crypto.randomUUID();
        } catch {
          return {
            status: "error",
            message: "Не удалось создать привычку. Попробуйте ещё раз.",
          };
        }
        set({
          habits: [...get().habits, { id, name: result.name, archived: false }],
        });
        return getMutationResult();
      },
      setCompleted: (date, id, completed) => {
        if (!validDate(date) || typeof completed !== "boolean") {
          return {
            status: "error",
            message: "Не удалось изменить отметку: проверьте дату и значение.",
          };
        }
        const habit = get().habits.find((item) => item.id === id);
        if (!habit) {
          return { status: "error", message: "Привычка не найдена." };
        }
        if (habit.archived) {
          return {
            status: "error",
            message: "Чтобы изменить отметку, восстановите привычку из архива.",
          };
        }
        const completedIds = get().completions[date] ?? [];
        if (completedIds.includes(id) === completed) return getMutationResult();
        const completions = { ...get().completions };
        const updated = completed
          ? [...completedIds, id]
          : completedIds.filter((completedId) => completedId !== id);
        if (updated.length > 0) completions[date] = updated;
        else delete completions[date];
        set({ completions });
        return getMutationResult();
      },
      setArchived: (id, archived) => {
        if (typeof archived !== "boolean") {
          return { status: "error", message: "Некорректное состояние архива." };
        }
        const habit = get().habits.find((item) => item.id === id);
        if (!habit) {
          return { status: "error", message: "Привычка не найдена." };
        }
        if (habit.archived === archived) return getMutationResult();
        set({
          habits: get().habits.map((item) =>
            item.id === id ? { ...item, archived } : item,
          ),
        });
        return getMutationResult();
      },
    }),
    {
      name: STORAGE_KEY,
      version: STORAGE_VERSION,
      storage: habitsStorage,
      partialize: ({ habits, completions }) => ({ habits, completions }),
      merge: (saved, current) => (saved ? { ...current, ...saved } : current),
    },
  ),
);
