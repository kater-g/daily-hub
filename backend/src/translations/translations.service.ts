import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { env } from "../config/env.js";
import { RequestBudget } from "../common/request-budget.js";
import {
  ApiError,
  fetchJson,
  fields,
  invalid,
  object,
  only,
  SourceError,
  text,
} from "../common/api.js";

// Сохраняем пробелы, делим по словам, а слишком длинное слово — по Unicode-символам.
function splitText(input: string): string[] {
  const chunks: string[] = [];
  let current = "";
  for (const token of input.match(/\S+|\s+/gu) ?? []) {
    if (Buffer.byteLength(current + token, "utf8") <= 500) {
      current += token;
      continue;
    }
    if (current) {
      chunks.push(current);
      current = "";
    }
    for (const character of token) {
      if (Buffer.byteLength(current + character, "utf8") > 500) {
        chunks.push(current);
        current = "";
      }
      current += character;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

type TranslationResult = {
  data: {
    originalText: string;
    translatedText: string;
    sourceLanguage: "en";
    targetLanguage: "ru";
    machineTranslated: true;
  };
  meta: { provider: "mymemory"; cache: "hit" | "miss"; translatedAt: string };
};

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 1000;
const MAX_ACTIVE_TRANSLATIONS = 2;
// MyMemory возвращает также matches; оставляем запас к короткому переводу.
const MAX_TRANSLATION_RESPONSE_BYTES = 256 * 1024;
const MAX_TRANSLATED_TEXT_BYTES = 50_000;
// Интервал повторной проверки приложения, а не срок восстановления квоты поставщика.
const UNKNOWN_LIMIT_RECHECK_MS = 60_000;
type ProviderPause = { until: number; retryAfterKnown: boolean; quotaExceeded: boolean };

@Injectable()
export class TranslationsService {
  private readonly cache = new Map<string, { result: TranslationResult; expiresAt: number }>();
  private readonly inFlight = new Map<string, Promise<TranslationResult>>();
  private activeTranslations = 0;
  private providerPause: ProviderPause | null = null;
  private readonly budget = new RequestBudget(120);

  private pauseError(pause: ProviderPause): ApiError {
    return new ApiError(
      503,
      pause.quotaExceeded ? "TRANSLATION_QUOTA_EXCEEDED" : "TRANSLATION_UNAVAILABLE",
      pause.quotaExceeded ? "Квота сервиса перевода исчерпана." : "Источник переводов временно ограничил запросы.",
      { retryAfterSeconds: pause.retryAfterKnown ? Math.max(1, Math.ceil((pause.until - Date.now()) / 1000)) : null },
    );
  }

  private ensureProviderAvailable(): void {
    if (this.providerPause && this.providerPause.until > Date.now())
      throw this.pauseError(this.providerPause);
    this.providerPause = null;
  }

  private rememberProviderPause(retryAfterSeconds: number | null, quotaExceeded: boolean): ProviderPause {
    const now = Date.now();
    const seconds = retryAfterSeconds !== null && Number.isSafeInteger(retryAfterSeconds) && retryAfterSeconds > 0 && Number.isSafeInteger(now + retryAfterSeconds * 1000)
      ? retryAfterSeconds : null;
    const candidate: ProviderPause = {
      until: now + (seconds === null ? UNKNOWN_LIMIT_RECHECK_MS : seconds * 1000),
      retryAfterKnown: seconds !== null,
      quotaExceeded,
    };
    const current = this.providerPause && this.providerPause.until > now ? this.providerPause : null;
    const longest = current && current.until >= candidate.until ? current : candidate;
    const pause = { ...longest, quotaExceeded: quotaExceeded || (current?.quotaExceeded ?? false) };
    this.providerPause = pause;
    return pause;
  }

  async translate(input: unknown): Promise<TranslationResult> {
    const body = fields(input);
    only(body, ["text", "sourceLanguage", "targetLanguage"]);
    if (typeof body.text !== "string") invalid("text", "Ожидается текст.");
    if (Buffer.byteLength(body.text, "utf8") > 5000)
      throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Текст должен занимать не более 5000 байт UTF-8.");
    const originalText = body.text.trim();
    if (!originalText) invalid("text", "Введите непустой текст.", "EMPTY_TEXT");
    if (body.sourceLanguage !== "en") invalid("sourceLanguage", "Поддерживается только en.");
    if (body.targetLanguage !== "ru") invalid("targetLanguage", "Поддерживается только ru.");
    const key = createHash("sha256")
      .update(JSON.stringify([body.sourceLanguage, body.targetLanguage, originalText]))
      .digest("hex");
    const cached = this.cache.get(key);
    // Готовые переводы доступны и при ограничении квоты или занятости поставщика.
    if (cached && cached.expiresAt > Date.now()) {
      this.cache.delete(key);
      this.cache.set(key, cached);
      return { data: cached.result.data, meta: { ...cached.result.meta, cache: "hit" } };
    }
    this.cache.delete(key);
    const pending = this.inFlight.get(key);
    if (pending) return pending;
    this.ensureProviderAvailable();
    if (this.activeTranslations >= MAX_ACTIVE_TRANSLATIONS)
      throw new ApiError(503, "TRANSLATION_UNAVAILABLE", "Сервис перевода занят. Повторите запрос позже.");
    this.activeTranslations++;
    const request = this.requestTranslation(originalText)
      .then((result) => {
        const now = Date.now();
        for (const [id, entry] of this.cache) {
          if (entry.expiresAt <= now) this.cache.delete(id);
        }
        this.cache.set(key, { result, expiresAt: now + CACHE_TTL_MS });
        while (this.cache.size > MAX_CACHE_ENTRIES) {
          const oldest = this.cache.keys().next().value;
          if (oldest === undefined) break;
          this.cache.delete(oldest);
        }
        return result;
      })
      .finally(() => {
        this.inFlight.delete(key);
        this.activeTranslations--;
      });
    this.inFlight.set(key, request);
    return request;
  }

  private async requestTranslation(
    originalText: string,
  ): Promise<TranslationResult> {
    const signal = AbortSignal.timeout(20_000);
    const translated: string[] = [];
    try {
      for (const chunk of splitText(originalText)) {
        if (!chunk.trim()) {
          translated.push(chunk);
          continue;
        }
        this.ensureProviderAvailable();
        this.budget.take();
        const url = new URL(env.mymemoryApiUrl);
        url.searchParams.set("q", chunk.trim());
        url.searchParams.set("langpair", "en|ru");
        if (env.mymemoryEmail) url.searchParams.set("de", env.mymemoryEmail);
        const response = object(await fetchJson(url, 20_000, signal, MAX_TRANSLATION_RESPONSE_BYTES));
        if (!response) throw new SourceError("UPSTREAM_INVALID_RESPONSE");
        if (
          response.quotaFinished === true ||
          Number(response.responseStatus) === 429
        ) {
          throw this.pauseError(this.rememberProviderPause(null, true));
        }
        const translatedText = text(
          object(response.responseData)?.translatedText,
        );
        if (
          Number(response.responseStatus) !== 200 ||
          !translatedText ||
          response.mtLangSupported === false
        ) {
          throw new SourceError("UPSTREAM_INVALID_RESPONSE");
        }
        translated.push(
          (chunk.match(/^\s*/u)?.[0] ?? "") +
            translatedText +
            (chunk.match(/\s*$/u)?.[0] ?? ""),
        );
        // Совокупный результат тоже ограничен: части могут быть допустимы по отдельности.
        if (Buffer.byteLength(translated.join(""), "utf8") > MAX_TRANSLATED_TEXT_BYTES)
          throw new SourceError("UPSTREAM_INVALID_RESPONSE");
      }
    } catch (error) {
      if (!(error instanceof SourceError)) throw error;
      if (error.code === "UPSTREAM_RATE_LIMITED" || error.retryAfterSeconds !== null)
        throw this.pauseError(this.rememberProviderPause(error.retryAfterSeconds, false));
      const status =
        error.code === "UPSTREAM_TIMEOUT"
          ? 504
          : error.code === "UPSTREAM_INVALID_RESPONSE"
            ? 502
            : 503;
      const code =
        status === 504
          ? "TRANSLATION_TIMEOUT"
          : status === 502
            ? "TRANSLATION_INVALID_RESPONSE"
            : "TRANSLATION_UNAVAILABLE";
      throw new ApiError(status, code, "Не удалось получить перевод.", {
        retryAfterSeconds: error.retryAfterSeconds,
      });
    }
    return {
      data: {
        originalText,
        translatedText: translated.join(""),
        sourceLanguage: "en",
        targetLanguage: "ru",
        machineTranslated: true,
      },
      meta: {
        provider: "mymemory",
        cache: "miss",
        translatedAt: new Date().toISOString(),
      },
    };
  }
}
