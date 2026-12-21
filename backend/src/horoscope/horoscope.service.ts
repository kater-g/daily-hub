import { Injectable } from "@nestjs/common";
import { env } from "../config/env.js";
import { RequestBudget } from "../common/request-budget.js";
import {
  ApiError,
  fetchJson,
  invalid,
  object,
  SourceError,
  text,
} from "../common/api.js";

const signs = [
  "aries",
  "taurus",
  "gemini",
  "cancer",
  "leo",
  "virgo",
  "libra",
  "scorpio",
  "sagittarius",
  "capricorn",
  "aquarius",
  "pisces",
];

@Injectable()
export class HoroscopeService {
  private readonly budget = new RequestBudget(30);
  private readonly cache = new Map<string, {
    result: Awaited<ReturnType<HoroscopeService["requestReading"]>>;
    expiresAt: number;
  }>();
  private readonly inFlight = new Map<string, Promise<Awaited<ReturnType<HoroscopeService["requestReading"]>>>>();

  async get(sign: unknown, date: unknown) {
    if (typeof sign !== "string" || !signs.includes(sign))
      invalid("sign", "Укажите знак зодиака из каталога.");
    if (
      typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      date < "1900-01-01" ||
      date > "2100-12-31"
    ) {
      invalid(
        "date",
        "Укажите дату от 1900-01-01 до 2100-12-31.",
        "INVALID_DATE",
      );
    }
    const timestamp = Date.parse(`${date}T00:00:00Z`);
    if (
      !Number.isFinite(timestamp) ||
      new Date(timestamp).toISOString().slice(0, 10) !== date
    )
      invalid("date", "Такой даты не существует.", "INVALID_DATE");
    const key = `${sign}:${date}`;
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now())
      return { data: cached.result.data, meta: { ...cached.result.meta, cache: "hit" } };
    this.cache.delete(key);
    const pending = this.inFlight.get(key);
    if (pending) return pending;
    const request = this.requestReading(sign, date).then((result) => {
      for (const [id, entry] of this.cache) {
        if (entry.expiresAt <= Date.now()) this.cache.delete(id);
      }
      this.cache.set(key, { result, expiresAt: Date.now() + 60_000 });
      if (this.cache.size > 100) this.cache.delete(this.cache.keys().next().value!);
      return result;
    }).finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, request);
    return request;
  }

  private async requestReading(sign: string, date: string) {
    try {
      this.budget.take();
      const url = new URL(env.astrowayApiUrl);
      url.searchParams.set("sign", sign);
      url.searchParams.set("date", date);
      url.searchParams.set("lang", "ru");
      // Один текст и метаданные: 64 КиБ достаточно с запасом.
      const body = object(await fetchJson(url, 20_000, undefined, 64 * 1024));
      const reading = object(body?.data);
      const content = text(reading?.horoscope);
      if (
        body?.ok !== true ||
        !reading ||
        reading.sign !== sign ||
        reading.date !== date ||
        reading.language !== "ru" ||
        !content
      ) {
        throw new SourceError("UPSTREAM_INVALID_RESPONSE");
      }
      const fallback = object(reading.fallback);
      if (
        reading.fallback != null &&
        (!fallback || !text(fallback.textDate) || !text(fallback.textLanguage))
      ) {
        throw new SourceError("UPSTREAM_INVALID_RESPONSE");
      }
      if (fallback && fallback.textDate !== date)
        throw new SourceError("DATE_UNAVAILABLE");
      if (fallback && fallback.textLanguage !== "ru")
        throw new SourceError("UPSTREAM_INVALID_RESPONSE");
      const reason = fallback
        ? ({
            ai_slow: "UPSTREAM_TIMEOUT",
            ai_unavailable: "UPSTREAM_UNAVAILABLE",
            out_of_window: "DATE_UNAVAILABLE",
          }[String(fallback.reason)] ?? "UPSTREAM_UNAVAILABLE")
        : null;
      return {
        data: {
          sign,
          date,
          language: "ru",
          text: content,
          entertainmentOnly: true,
          disclaimer:
            "Для развлечения и саморефлексии. Не является достоверным предсказанием.",
          origin: "external",
          source: {
            name: "AstroWay",
            url: env.astrowaySourceUrl,
            attribution: text(body._footer),
          },
        },
        meta: {
          status: fallback ? "stale" : "fresh",
          cache: "miss",
          fetchedAt: new Date().toISOString(),
          reason,
        },
      };
    } catch (error) {
      if (!(error instanceof SourceError)) throw error;
      throw new ApiError(
        503,
        "HOROSCOPE_UNAVAILABLE",
        "Внешний гороскоп на выбранный день недоступен.",
        {
          details: [
            {
              field: "date",
              code: error.code,
              message:
                error.code === "DATE_UNAVAILABLE"
                  ? "Источник вернул текст другого дня."
                  : "Не удалось получить корректный ответ источника.",
            },
          ],
          retryAfterSeconds: error.retryAfterSeconds,
        },
      );
    }
  }
}
