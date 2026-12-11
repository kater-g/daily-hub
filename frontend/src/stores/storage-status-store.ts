import { create } from "zustand";

type StorageStatusStore = {
  error: string | null;
  setError: (message: string | null) => void;
  habitsError: string | null;
  habitsWriteBlocked: boolean;
  setHabitsWriteBlocked: (blocked: boolean) => void;
  setHabitsError: (message: string | null) => void;
};

// Служебные статусы живут только в памяти и не запускают persist модулей.
export const useStorageStatusStore = create<StorageStatusStore>()(
  (set, get) => ({
    error: null,
    habitsError: null,
    habitsWriteBlocked: false,
    setHabitsWriteBlocked: (blocked) => {
      if (get().habitsWriteBlocked !== blocked)
        set({ habitsWriteBlocked: blocked });
    },
    setHabitsError: (message) => {
      if (get().habitsError !== message) set({ habitsError: message });
    },
    setError: (message) => {
      if (get().error !== message) set({ error: message });
    },
  }),
);
