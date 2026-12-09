import { randomUUID } from "node:crypto";
import { Catch, HttpException } from "@nestjs/common";
import type { ArgumentsHost, ExceptionFilter } from "@nestjs/common";

export type Fields = Record<string, unknown>;
export type ApiRequest = { requestId: string };
type ErrorDetail = { field: string; code: string; message: string };

export class ApiError extends HttpException {
  constructor(
    status: number,
    code: string,
    message: string,
    extra: Fields = {},
  ) {
    super(
      {
        code,
        message,
        details: [],
        retryable: status >= 500,
        retryAfterSeconds: null,
        ...extra,
      },
      status,
    );
  }
}

export function invalid(
  field: string,
  message: string,
  code = "INVALID_VALUE",
): never {
  const details: ErrorDetail[] = [{ field, code, message }];
  throw new ApiError(400, "VALIDATION_ERROR", "Проверьте параметры запроса.", {
    details,
  });
}

export function fields(value: unknown): Fields {
  if (!value || typeof value !== "object" || Array.isArray(value))
    invalid("body", "Ожидается JSON-объект.");
  return value as Fields;
}

export function only(value: Fields, allowed: string[]): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) invalid(key, "Неизвестный параметр.");
  }
}

export function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function object(value: unknown): Fields | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Fields)
    : null;
}

export function success(request: ApiRequest, data: unknown, meta: Fields = {}) {
  return {
    data,
    meta: {
      requestId: request.requestId,
      respondedAt: new Date().toISOString(),
      ...meta,
    },
  };
}

export function requestHeaders(
  request: ApiRequest,
  response: { setHeader(name: string, value: string): void },
  next: () => void,
): void {
  request.requestId = randomUUID();
  response.setHeader("X-Request-Id", request.requestId);
  response.setHeader("Cache-Control", "no-store");
  next();
}

@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<ApiRequest>();
    const response = http.getResponse<{
      status(code: number): { json(body: unknown): void };
      setHeader(name: string, value: string): void;
    }>();
    let status =
      exception instanceof HttpException ? exception.getStatus() : 500;
    const parserError = object(exception);
    if (parserError?.type === "entity.too.large") status = 413;
    if (parserError?.type === "entity.parse.failed") status = 400;
    const defaults: Record<number, [string, string]> = {
      400: ["VALIDATION_ERROR", "Некорректный запрос."],
      404: ["NOT_FOUND", "Маршрут не найден."],
      413: ["PAYLOAD_TOO_LARGE", "Превышен допустимый размер запроса."],
      415: [
        "UNSUPPORTED_MEDIA_TYPE",
        "Ожидается Content-Type: application/json.",
      ],
    };
    const [code, message] = defaults[status] ?? [
      "INTERNAL_ERROR",
      "Внутренняя ошибка сервера.",
    ];
    const payload =
      exception instanceof ApiError ? fields(exception.getResponse()) : {};
    const { data, meta, ...error } = payload;
    const retry = error.retryAfterSeconds;
    if (typeof retry === "number" && retry > 0)
      response.setHeader("Retry-After", String(retry));
    response.status(status).json({
      error: {
        code,
        message,
        details: [],
        retryable: status >= 500,
        retryAfterSeconds: null,
        ...error,
      },
      ...(data === undefined ? {} : { data }),
      meta: {
        requestId: request.requestId,
        respondedAt: new Date().toISOString(),
        ...object(meta),
      },
    });
  }
}

export class SourceError extends Error {
  constructor(
    readonly code: string,
    readonly retryAfterSeconds: number | null = null,
  ) {
    super(code);
  }
}

export async function fetchJson(
  url: URL,
  timeout: number,
  signal = AbortSignal.timeout(timeout),
): Promise<unknown> {
  try {
    const response = await fetch(url, {
      signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      const retryHeader = response.headers.get("retry-after");
      const retryValue = Number(retryHeader);
      const retryDate = retryHeader ? Date.parse(retryHeader) : NaN;
      const retry =
        retryHeader && Number.isFinite(retryValue) && retryValue > 0
          ? Math.ceil(retryValue)
          : Number.isFinite(retryDate) && retryDate > Date.now()
            ? Math.ceil((retryDate - Date.now()) / 1000)
            : null;
      throw new SourceError(
        response.status === 429
          ? "UPSTREAM_RATE_LIMITED"
          : "UPSTREAM_UNAVAILABLE",
        retry,
      );
    }
    try {
      return await response.json();
    } catch (error) {
      if (signal.aborted) throw error;
      throw new SourceError("UPSTREAM_INVALID_RESPONSE");
    }
  } catch (error) {
    if (error instanceof SourceError) throw error;
    throw new SourceError(
      signal.aborted ? "UPSTREAM_TIMEOUT" : "UPSTREAM_UNAVAILABLE",
    );
  }
}
