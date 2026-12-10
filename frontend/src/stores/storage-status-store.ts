import { create } from "zustand";

type StorageStatusStore = {
  error: string | null;
  setError: (message: string | null) => void;
};

// Служебный статус живёт только в памяти и не запускает запись профиля.
export const useStorageStatusStore = create<StorageStatusStore>()(
  (set, get) => ({
    error: null,
    setError: (message) => {
      if (get().error !== message) set({ error: message });
    },
  }),
);
