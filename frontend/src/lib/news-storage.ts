import { INTERESTS, isInterestId } from "@/lib/interests";
import { isRecord, parseNewsSnapshot } from "@/lib/news";
import type { NewsSnapshots } from "@/lib/news";

export const NEWS_STORAGE_KEY = "daily-hub:news";
const STORAGE_VERSION = 1;
const LOCK_WAIT_TIMEOUT_MS = 5_000;

type NewsCacheReadResult = {
  snapshots: NewsSnapshots;
  error: string | null;
  accessible: boolean;
};
type NewsCacheWriteResult = {
  snapshots: NewsSnapshots;
  readError?: string | null;
  writeError: string | null;
};

export function readNewsCache(): NewsCacheReadResult {
  let raw: string | null;
  try {
    raw = localStorage.getItem(NEWS_STORAGE_KEY);
  } catch {
    return {
      snapshots: {},
      error: "Не удалось прочитать кэш новостей: хранилище недоступно.",
      accessible: false,
    };
  }
  if (raw === null) return { snapshots: {}, error: null, accessible: true };
  try {
    const saved: unknown = JSON.parse(raw);
    if (
      !isRecord(saved) ||
      saved.version !== STORAGE_VERSION ||
      !isRecord(saved.state) ||
      !isRecord(saved.state.snapshots)
    )
      throw new Error("Invalid news cache");
    const snapshots: NewsSnapshots = {};
    const stored = saved.state.snapshots;
    let recovered = Object.keys(stored).some((key) => !isInterestId(key));
    for (const { id } of INTERESTS) {
      if (!Object.hasOwn(stored, id)) continue;
      const parsed = parseNewsSnapshot(stored[id], id);
      if (parsed) {
        snapshots[id] = parsed.snapshot;
        recovered ||= parsed.recovered;
      } else recovered = true;
    }
    return {
      snapshots,
      error: recovered
        ? "Кэш новостей восстановлен частично: повреждённые новости или категории пропущены."
        : null,
      accessible: true,
    };
  } catch {
    return {
      snapshots: {},
      error: "Кэш новостей повреждён или его формат не поддерживается.",
      accessible: true,
    };
  }
}

// Вызывается только внутри блокировки; чтение, слияние и запись синхронны.
function commitNewsUpdates(updates: NewsSnapshots): NewsCacheWriteResult {
  const saved = readNewsCache();
  if (!saved.accessible) {
    return {
      snapshots: updates,
      readError: saved.error,
      writeError: "Кэш не сохранён: не удалось прочитать существующие данные.",
    };
  }
  const snapshots = { ...saved.snapshots };
  for (const { id } of INTERESTS) {
    const incoming = updates[id];
    const previous = snapshots[id];
    if (incoming && (!previous || incoming.fetchedAt >= previous.fetchedAt))
      snapshots[id] = incoming;
  }
  try {
    localStorage.setItem(
      NEWS_STORAGE_KEY,
      JSON.stringify({ version: STORAGE_VERSION, state: { snapshots } }),
    );
    return { snapshots, readError: saved.error, writeError: null };
  } catch {
    return {
      snapshots,
      readError: saved.error,
      writeError:
        "Не удалось сохранить новости. Новая подборка доступна только до перезагрузки страницы.",
    };
  }
}

export async function writeNewsCache(
  updates: NewsSnapshots,
  signal: AbortSignal,
): Promise<NewsCacheWriteResult> {
  const failure = (writeError: string): NewsCacheWriteResult => ({
    snapshots: updates,
    writeError,
  });
  if (signal.aborted) return failure("Сохранение новостей отменено.");

  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(() => controller.abort(), LOCK_WAIT_TIMEOUT_MS);
  try {
    if (typeof navigator === "undefined" || !navigator.locks) {
      return failure(
        "Браузер не поддерживает Web Locks. Новости доступны в памяти, но новый кэш не сохранён.",
      );
    }
    return await navigator.locks.request(
      NEWS_STORAGE_KEY,
      { signal: controller.signal },
      () => {
        clearTimeout(timer);
        if (signal.aborted) return failure("Сохранение новостей отменено.");
        return commitNewsUpdates(updates);
      },
    );
  } catch {
    return failure(
      signal.aborted
        ? "Сохранение новостей отменено."
        : controller.signal.aborted
          ? "Сохранение новостей занято другой вкладкой. Повторите обновление."
          : "Не удалось получить доступ к сохранению кэша новостей.",
    );
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}
