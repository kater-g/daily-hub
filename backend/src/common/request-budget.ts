import { SourceError } from "./api.js";

// Общий бюджет исходящих запросов одного процесса, а не квота поставщика.
// Состояние ограничено maximum записями; при нескольких инстансах лимиты независимы.
export class RequestBudget {
  private startedAt: number[] = [];

  constructor(private readonly maximum: number) {}

  take(): void {
    const now = Date.now();
    this.startedAt = this.startedAt.filter((time) => time > now - 60_000);
    if (this.startedAt.length >= this.maximum) {
      throw new SourceError(
        "UPSTREAM_RATE_LIMITED",
        Math.max(1, Math.ceil((this.startedAt[0] + 60_000 - now) / 1000)),
      );
    }
    this.startedAt.push(now);
  }
}
