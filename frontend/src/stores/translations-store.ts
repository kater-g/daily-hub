import { create } from "zustand";
import {
  MAX_TRANSLATION_INPUT_BYTES,
  TranslationError,
  cachedTranslation,
  mergeTranslations,
  readTranslationCache,
  requestTranslation,
  translationKey,
  trimTranslations,
  writeTranslationCache,
} from "@/lib/translations";
import type {
  TranslationEntries,
  TranslationFailure,
} from "@/lib/translations";

type TranslationRequest =
  | { status: "loading" }
  | { status: "error"; failure: TranslationFailure };
type TranslationsStore = {
  entries: TranslationEntries;
  requests: Partial<Record<string, TranslationRequest>>;
  isHydrated: boolean;
  storageReadError: string | null;
  storageWriteError: string | null;
  quotaPause: TranslationFailure | null;
  hydrate: () => void;
  translate: (text: string, options?: { retry?: boolean }) => Promise<void>;
};

export const useTranslationsStore = create<TranslationsStore>()((set, get) => {
  const inFlight = new Map<string, Promise<void>>();
  const queue: Array<() => void> = [];
  let running = 0;
  function drain() {
    while (running < 2 && queue.length) {
      const start = queue.shift();
      if (!start) break;
      running++;
      start();
    }
  }
  function reportFailure(key: string, failure: TranslationFailure) {
    const requests: TranslationsStore["requests"] = {
      ...get().requests,
      [key]: { status: "error", failure },
    };
    // Ошибки не сохраняются на диск и не растут бесконечно между подборками.
    const errors = Object.keys(requests).filter(
      (id) => requests[id]?.status === "error",
    );
    for (const id of errors.slice(0, Math.max(0, errors.length - 300)))
      delete requests[id];
    set({ requests });
  }
  async function persistEntries(entries: TranslationEntries) {
    const written = await writeTranslationCache(entries);
    set({
      entries: trimTranslations(
        mergeTranslations(get().entries, written.entries),
      ),
      storageReadError:
        written.readError === undefined
          ? get().storageReadError
          : written.readError,
      storageWriteError: written.writeError,
    });
  }
  function rememberPause(failure: TranslationFailure): TranslationFailure {
    const current = get().quotaPause;
    if (
      !current ||
      (current.retryAt !== null && current.retryAt <= Date.now())
    ) {
      set({ quotaPause: failure });
      return failure;
    }
    const retryAt =
      Math.max(current.retryAt ?? 0, failure.retryAt ?? 0) || null;
    const reason =
      current.code === "TRANSLATION_QUOTA_EXCEEDED" ? current : failure;
    const pause = { ...reason, retryAt };
    set({ quotaPause: pause });
    return pause;
  }
  function pauseFailure(): TranslationFailure | null {
    const failure = get().quotaPause;
    if (!failure || (failure.retryAt !== null && failure.retryAt <= Date.now()))
      return null;
    return failure;
  }
  return {
    entries: {},
    requests: {},
    isHydrated: false,
    storageReadError: null,
    storageWriteError: null,
    quotaPause: null,
    hydrate: () => {
      const saved = readTranslationCache();
      set({
        entries: trimTranslations(
          mergeTranslations(get().entries, saved.entries),
        ),
        storageReadError: saved.error,
        isHydrated: true,
      });
    },
    translate: (text, options = {}) => {
      if (!get().isHydrated) get().hydrate();
      const key = translationKey(text);
      const cached = cachedTranslation(get().entries, text);
      if (cached) {
        const requests: TranslationsStore["requests"] = { ...get().requests };
        delete requests[key];
        set({
          entries: {
            ...get().entries,
            [key]: { ...cached, lastUsedAt: Date.now() },
          },
          requests,
        });
        return get().storageWriteError
          ? persistEntries(get().entries)
          : Promise.resolve();
      }
      const pending = inFlight.get(key);
      if (pending) return pending;
      if (
        !text.trim() ||
        new TextEncoder().encode(text).length > MAX_TRANSLATION_INPUT_BYTES
      ) {
        reportFailure(key, {
          code: "INVALID_TEXT",
          message: "Для перевода нужен непустой текст размером до 5000 байт.",
          retryable: false,
          retryAt: null,
        });
        return Promise.resolve();
      }
      const previous = get().requests[key];
      const paused = pauseFailure();
      if (
        paused &&
        (!options.retry ||
          (paused.retryAt !== null && paused.retryAt > Date.now()))
      ) {
        reportFailure(key, paused);
        return Promise.resolve();
      }
      if (
        previous?.status === "error" &&
        (!options.retry ||
          (previous.failure.retryAt !== null &&
            previous.failure.retryAt > Date.now()))
      )
        return Promise.resolve();
      if (options.retry) set({ quotaPause: null });
      let start = () => {};
      const ready = new Promise<void>((resolve) => {
        start = () => resolve();
      });
      const promise = ready
        .then(async () => {
          try {
            const paused = pauseFailure();
            if (paused) {
              reportFailure(key, paused);
              return;
            }
            // Другая вкладка могла получить перевод, пока запрос ожидал в очереди.
            const saved = readTranslationCache();
            const entries = trimTranslations(
              mergeTranslations(get().entries, saved.entries),
            );
            set({ entries, storageReadError: saved.error });
            let entry = cachedTranslation(entries, text);
            if (!entry) entry = await requestTranslation(text);
            const requests: TranslationsStore["requests"] = {
              ...get().requests,
            };
            delete requests[key];
            const updated = trimTranslations({
              ...get().entries,
              [key]: entry,
            });
            set({ entries: updated, requests });
            await persistEntries(updated);
          } catch (error) {
            let failure: TranslationFailure =
              error instanceof TranslationError
                ? error.failure
                : {
                    code: "TRANSLATION_UNAVAILABLE",
                    message: "Перевод временно недоступен. Доступен оригинал.",
                    retryable: true,
                    retryAt: null,
                  };
            if (
              failure.code === "TRANSLATION_QUOTA_EXCEEDED" ||
              failure.code === "RATE_LIMITED" ||
              (failure.retryable &&
                failure.retryAt !== null &&
                failure.retryAt > Date.now())
            )
              failure = rememberPause(failure);
            reportFailure(key, failure);
          }
        })
        .finally(() => {
          inFlight.delete(key);
          running--;
          drain();
        });
      inFlight.set(key, promise);
      queue.push(start);
      set({ requests: { ...get().requests, [key]: { status: "loading" } } });
      drain();
      return promise;
    },
  };
});
