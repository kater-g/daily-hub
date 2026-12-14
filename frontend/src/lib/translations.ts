import { isRecord } from "@/lib/news";

export const TRANSLATION_STORAGE_KEY = "daily-hub:translations";
const STORAGE_VERSION = 2;
export const TRANSLATION_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 300;
const MAX_CACHE_BYTES = 512 * 1024;
export const MAX_TRANSLATION_INPUT_BYTES = 5000;
const encoder = new TextEncoder();

export type TranslationEntry = {
  originalText: string;
  translatedText: string;
  sourceLanguage: "en";
  targetLanguage: "ru";
  translatedAt: string;
  receivedAt: number;
  lastUsedAt: number;
};
export type TranslationEntries = Partial<Record<string, TranslationEntry>>;
export type TranslationFailure = {
  code: string;
  message: string;
  retryable: boolean;
  retryAt: number | null;
};

export class TranslationError extends Error {
  readonly failure: TranslationFailure;
  constructor(failure: TranslationFailure) {
    super(failure.message);
    this.failure = failure;
  }
}

export function translationKey(text: string): string {
  return JSON.stringify(["en", "ru", text.trim()]);
}

export function cachedTranslation(
  entries: TranslationEntries,
  text: string,
): TranslationEntry | undefined {
  const entry = entries[translationKey(text)];
  return entry && entry.receivedAt + TRANSLATION_CACHE_TTL_MS > Date.now()
    ? entry
    : undefined;
}

function parseEntry(value: unknown): TranslationEntry | null {
  if (
    !isRecord(value) ||
    typeof value.originalText !== "string" ||
    !value.originalText.trim() ||
    encoder.encode(value.originalText).length > MAX_TRANSLATION_INPUT_BYTES ||
    typeof value.translatedText !== "string" ||
    !value.translatedText.trim() ||
    // Ограничивает непригодный ответ поставщика; обычный перевод превью гораздо короче.
    encoder.encode(value.translatedText).length > 50_000 ||
    value.sourceLanguage !== "en" ||
    value.targetLanguage !== "ru" ||
    typeof value.translatedAt !== "string" ||
    !Number.isFinite(Date.parse(value.translatedAt)) ||
    typeof value.receivedAt !== "number" ||
    !Number.isSafeInteger(value.receivedAt) ||
    value.receivedAt < 0 ||
    value.receivedAt > Date.now() ||
    typeof value.lastUsedAt !== "number" ||
    !Number.isSafeInteger(value.lastUsedAt) ||
    value.lastUsedAt < 0
  )
    return null;
  return {
    originalText: value.originalText.trim(),
    translatedText: value.translatedText,
    sourceLanguage: "en",
    targetLanguage: "ru",
    translatedAt: new Date(value.translatedAt).toISOString(),
    receivedAt: value.receivedAt,
    lastUsedAt: Math.min(value.lastUsedAt, Date.now()),
  };
}

export function mergeTranslations(
  current: TranslationEntries,
  incoming: TranslationEntries,
): TranslationEntries {
  const merged = { ...current };
  for (const [key, entry] of Object.entries(incoming)) {
    if (!entry) continue;
    const previous = merged[key];
    const selected =
      !previous || entry.receivedAt >= previous.receivedAt ? entry : previous;
    merged[key] = {
      ...selected,
      lastUsedAt: Math.max(entry.lastUsedAt, previous?.lastUsedAt ?? 0),
    };
  }
  return merged;
}

export function trimTranslations(
  entries: TranslationEntries,
): TranslationEntries {
  const result: TranslationEntries = {};
  let bytes = encoder.encode(
    JSON.stringify({ version: STORAGE_VERSION, state: { entries: {} } }),
  ).length;
  let count = 0;
  for (const [key, entry] of Object.entries(entries)
    .filter((pair): pair is [string, TranslationEntry] => pair[1] !== undefined)
    .reverse()
    .sort((a, b) => b[1].lastUsedAt - a[1].lastUsedAt)) {
    if (entry.receivedAt + TRANSLATION_CACHE_TTL_MS <= Date.now()) continue;
    const size =
      encoder.encode(JSON.stringify(key)).length +
      1 +
      encoder.encode(JSON.stringify(entry)).length +
      (count ? 1 : 0);
    if (bytes + size > MAX_CACHE_BYTES) continue;
    result[key] = entry;
    bytes += size;
    if (++count >= MAX_ENTRIES) break;
  }
  return result;
}

export function readTranslationCache() {
  let raw: string | null;
  try {
    raw = localStorage.getItem(TRANSLATION_STORAGE_KEY);
  } catch {
    return {
      entries: {},
      accessible: false,
      error: "Не удалось прочитать кэш переводов.",
    };
  }
  if (raw === null) return { entries: {}, accessible: true, error: null };
  try {
    const saved: unknown = JSON.parse(raw);
    if (
      !isRecord(saved) ||
      (saved.version !== STORAGE_VERSION && saved.version !== 1) ||
      !isRecord(saved.state) ||
      !isRecord(saved.state.entries)
    )
      throw new Error("Invalid translation cache");
    const entries: TranslationEntries = {};
    let recovered = false;
    for (const [key, value] of Object.entries(saved.state.entries)) {
      // Версия 1 отсчитывала TTL от translatedAt: сохраняем её исходный остаток.
      const restored =
        saved.version === 1 && isRecord(value)
          ? {
              ...value,
              receivedAt:
                typeof value.translatedAt === "string"
                  ? Date.parse(value.translatedAt)
                  : NaN,
            }
          : value;
      const entry = parseEntry(restored);
      if (!entry || translationKey(entry.originalText) !== key) {
        recovered = true;
        continue;
      }
      entries[key] = entry;
    }
    return {
      entries: trimTranslations(entries),
      accessible: true,
      error: recovered
        ? "Кэш переводов восстановлен частично: повреждённые записи пропущены."
        : null,
    };
  } catch {
    return {
      entries: {},
      accessible: true,
      error: "Кэш переводов повреждён или имеет неизвестный формат.",
    };
  }
}

type CacheWriteResult = {
  entries: TranslationEntries;
  readError?: string | null;
  writeError: string | null;
};
export async function writeTranslationCache(
  incoming: TranslationEntries,
): Promise<CacheWriteResult> {
  function commit(): CacheWriteResult {
    const saved = readTranslationCache();
    if (!saved.accessible)
      return {
        entries: incoming,
        readError: saved.error,
        writeError:
          "Кэш переводов не сохранён: не удалось прочитать существующие данные.",
      };
    const entries = trimTranslations(
      mergeTranslations(saved.entries, incoming),
    );
    try {
      localStorage.setItem(
        TRANSLATION_STORAGE_KEY,
        JSON.stringify({ version: STORAGE_VERSION, state: { entries } }),
      );
      return { entries, readError: saved.error, writeError: null };
    } catch {
      return {
        entries,
        readError: saved.error,
        writeError:
          "Не удалось сохранить переводы. После перезагрузки может потребоваться повторный перевод.",
      };
    }
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    // Без Web Locks остаётся best effort: кэш работает, но запись вкладок не атомарна.
    if (typeof navigator === "undefined" || !navigator.locks) return commit();
    return await navigator.locks.request(
      TRANSLATION_STORAGE_KEY,
      { signal: controller.signal },
      () => {
        clearTimeout(timer);
        return commit();
      },
    );
  } catch {
    return {
      entries: incoming,
      writeError:
        "Не удалось получить доступ к сохранению переводов. Они доступны в памяти.",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function requestTranslation(
  text: string,
): Promise<TranslationEntry> {
  const base = import.meta.env.VITE_API_BASE_URL?.trim();
  if (!base) throw new Error("Missing API URL");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    const response = await fetch(
      new URL(
        `${base.replace(/\/$/, "")}/translations`,
        window.location.origin,
      ),
      {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          text,
          sourceLanguage: "en",
          targetLanguage: "ru",
        }),
      },
    );
    let body: unknown;
    try {
      body = await response.json();
    } catch (error) {
      if (response.ok || controller.signal.aborted) throw error;
    }
    if (!response.ok) {
      const error = isRecord(body) && isRecord(body.error) ? body.error : null;
      const header = response.headers.get("Retry-After")?.trim();
      const seconds =
        typeof error?.retryAfterSeconds === "number" &&
        Number.isSafeInteger(error.retryAfterSeconds) &&
        error.retryAfterSeconds > 0
          ? error.retryAfterSeconds
          : header && /^\d+$/.test(header)
            ? Number(header)
            : NaN;
      const date = header ? Date.parse(header) : NaN;
      const retryFromSeconds =
        Number.isSafeInteger(seconds) && seconds > 0
          ? Date.now() + seconds * 1000
          : NaN;
      const retryAt =
        Number.isSafeInteger(retryFromSeconds) &&
        Number.isFinite(new Date(retryFromSeconds).getTime())
          ? retryFromSeconds
          : Number.isFinite(date) && date > Date.now()
            ? date
            : null;
      const code =
        typeof error?.code === "string"
          ? error.code
          : response.status === 429
            ? "RATE_LIMITED"
            : "TRANSLATION_HTTP_ERROR";
      throw new TranslationError({
        code,
        message:
          code === "TRANSLATION_QUOTA_EXCEEDED"
            ? "Квота сервиса перевода исчерпана. Доступен оригинал."
            : typeof error?.message === "string"
              ? error.message
              : `Сервис перевода вернул HTTP ${response.status}.`,
        retryable:
          typeof error?.retryable === "boolean"
            ? error.retryable
            : response.status >= 500 || response.status === 429,
        retryAt,
      });
    }
    const data = isRecord(body) && isRecord(body.data) ? body.data : null;
    const meta = isRecord(body) && isRecord(body.meta) ? body.meta : null;
    const entry =
      data &&
      parseEntry({
        ...data,
        translatedAt: meta?.translatedAt,
        receivedAt: Date.now(),
        lastUsedAt: Date.now(),
      });
    if (
      !entry ||
      entry.originalText !== text.trim() ||
      data?.machineTranslated !== true
    )
      throw new TranslationError({
        code: "TRANSLATION_INVALID_RESPONSE",
        message: "Не удалось получить корректный перевод.",
        retryable: true,
        retryAt: null,
      });
    return entry;
  } catch (error) {
    if (error instanceof TranslationError) throw error;
    throw new TranslationError({
      code: controller.signal.aborted
        ? "TRANSLATION_TIMEOUT"
        : "TRANSLATION_UNAVAILABLE",
      message: controller.signal.aborted
        ? "Перевод не завершён вовремя. Доступен оригинал."
        : "Перевод временно недоступен. Доступен оригинал.",
      retryable: true,
      retryAt: null,
    });
  } finally {
    clearTimeout(timer);
  }
}
