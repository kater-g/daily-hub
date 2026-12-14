import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { env } from "../config/env.js";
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
@Injectable()
export class TranslationsService {
  private readonly cache = new Map<
    string,
    { result: TranslationResult; expiresAt: number }
  >();
  private readonly inFlight = new Map<string, Promise<TranslationResult>>();
  async translate(input: unknown): Promise<TranslationResult> {
    const body = fields(input);
    only(body, ["text", "sourceLanguage", "targetLanguage"]);
    if (typeof body.text !== "string") invalid("text", "Ожидается текст.");
    if (Buffer.byteLength(body.text, "utf8") > 5000)
      throw new ApiError(
        413,
        "PAYLOAD_TOO_LARGE",
        "Текст должен занимать не более 5000 байт UTF-8.",
      );
    const originalText = body.text.trim();
    if (!originalText) invalid("text", "Введите непустой текст.", "EMPTY_TEXT");
    if (body.sourceLanguage !== "en")
      invalid("sourceLanguage", "Поддерживается только en.");
    if (body.targetLanguage !== "ru")
      invalid("targetLanguage", "Поддерживается только ru.");
    const key = createHash("sha256")
      .update(
        JSON.stringify([
          body.sourceLanguage,
          body.targetLanguage,
          originalText,
        ]),
      )
      .digest("hex");
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      this.cache.delete(key);
      this.cache.set(key, cached);
      return {
        data: cached.result.data,
        meta: { ...cached.result.meta, cache: "hit" },
      };
    }
    this.cache.delete(key);
    const pending = this.inFlight.get(key);
    if (pending) return pending;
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
      .finally(() => this.inFlight.delete(key));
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
        const url = new URL(env.mymemoryApiUrl);
        url.searchParams.set("q", chunk.trim());
        url.searchParams.set("langpair", "en|ru");
        if (env.mymemoryEmail) url.searchParams.set("de", env.mymemoryEmail);
        const response = object(await fetchJson(url, 20_000, signal));
        if (!response) throw new SourceError("UPSTREAM_INVALID_RESPONSE");
        if (
          response.quotaFinished === true ||
          Number(response.responseStatus) === 429
        ) {
          throw new ApiError(
            503,
            "TRANSLATION_QUOTA_EXCEEDED",
            "Квота сервиса перевода исчерпана.",
          );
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
      }
    } catch (error) {
      if (!(error instanceof SourceError)) throw error;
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
