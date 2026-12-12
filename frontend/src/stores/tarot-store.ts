import { create } from "zustand";
import { parseCalendarDate } from "@/lib/date";
import { getTarotCard, TAROT_CARDS } from "@/lib/tarot-data";
import type { TarotCardId } from "@/lib/tarot-data";

export const TAROT_STORAGE_KEY = "daily-hub:tarot";
const STORAGE_VERSION = 1;
const LOCK_WAIT_TIMEOUT_MS = 5_000;
// null сохраняет занятую дату, если идентификатор карты повреждён.
type CardsByDate = Partial<Record<string, TarotCardId | null>>;

type TarotStore = {
  cardsByDate: CardsByDate;
  isHydrated: boolean;
  drawingDate: string | null;
  error: string | null;
  hydrate: () => void;
  drawCard: (date: string) => Promise<void>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readCards(): CardsByDate {
  const raw = localStorage.getItem(TAROT_STORAGE_KEY);
  if (raw === null) return {};
  const saved: unknown = JSON.parse(raw);
  if (
    !isRecord(saved) ||
    saved.version !== STORAGE_VERSION ||
    !isRecord(saved.state) ||
    !isRecord(saved.state.cardsByDate)
  )
    throw new Error("Invalid tarot storage");

  const cardsByDate: CardsByDate = {};
  for (const [date, id] of Object.entries(saved.state.cardsByDate)) {
    if (parseCalendarDate(date) === null) continue;
    // Битая карта блокирует только свою дату; остальные записи восстанавливаются.
    cardsByDate[date] = getTarotCard(id)?.id ?? null;
  }
  return cardsByDate;
}

/**
 * Случайный выбор карты, а не детерминированный по дате.
 * Осознанное отличие от гороскопа (там hash(date) - один и тот же текст на дату).
 * Таро - ритуал вытягивания: пользователь нажимает «Вытянуть» и получает карту.
 * Результат фиксируется в localStorage при первом вытягивании.
 * Очистка хранилища → новая карта для той же даты.
 */
function pickCard(): TarotCardId {
  const random = new Uint32Array(1);
  const limit = Math.floor(2 ** 32 / TAROT_CARDS.length) * TAROT_CARDS.length;
  do {
    crypto.getRandomValues(random);
  } while (random[0] >= limit);
  return TAROT_CARDS[random[0] % TAROT_CARDS.length].id;
}

export const useTarotStore = create<TarotStore>()((set, get) => ({
  cardsByDate: {},
  isHydrated: false,
  drawingDate: null,
  error: null,
  hydrate: () => {
    try {
      set({ cardsByDate: readCards(), isHydrated: true, error: null });
    } catch {
      set({
        cardsByDate: {},
        isHydrated: true,
        error:
          "Не удалось прочитать сохранённые карты: хранилище недоступно или данные повреждены. Вытягивание заблокировано, чтобы сохранить правило одной карты на дату.",
      });
    }
  },
  drawCard: async (date) => {
    if (get().drawingDate !== null || !get().isHydrated) return;
    if (typeof date !== "string" || !parseCalendarDate(date)) {
      set({ error: "Выберите существующую дату в календаре." });
      return;
    }
    set({ drawingDate: date, error: null });
    const draw = () => {
      let cardsByDate: CardsByDate;
      try {
        cardsByDate = readCards();
      } catch {
        set({
          cardsByDate: {},
          error:
            "Не удалось прочитать сохранённые карты. Вытягивание заблокировано; проверьте доступ к хранилищу и повторите загрузку.",
        });
        return;
      }
      if (cardsByDate[date] !== undefined) {
        set({ cardsByDate, error: null });
        return;
      }
      let cardId: TarotCardId;
      try {
        cardId = pickCard();
      } catch {
        set({
          cardsByDate,
          error:
            "Не удалось вытянуть карту. Повторите загрузку и попробуйте ещё раз.",
        });
        return;
      }
      const updated = { ...cardsByDate, [date]: cardId };
      try {
        // Сначала фиксирует результат. При ошибке записи новая карта не показывается.
        localStorage.setItem(
          TAROT_STORAGE_KEY,
          JSON.stringify({
            state: { cardsByDate: updated },
            version: STORAGE_VERSION,
          }),
        );
      } catch {
        set({
          cardsByDate,
          error:
            "Не удалось сохранить карту. Результат не открыт. Освободите место или восстановите доступ к localStorage и повторите загрузку.",
        });
        return;
      }
      set({ cardsByDate: updated, error: null });
    };
    const controller = new AbortController();
    const timeoutId = setTimeout(
      () => controller.abort(),
      LOCK_WAIT_TIMEOUT_MS,
    );
    try {
      if (!navigator.locks) {
        set({
          error:
            "Вытягивание карты временно недоступно в этом браузере. Откройте приложение в современном браузере.",
        });
        return;
      }
      await navigator.locks.request(
        TAROT_STORAGE_KEY,
        { signal: controller.signal },
        () => {
          // Ограничивает только ожидание: после получения блокировки запись синхронна.
          clearTimeout(timeoutId);
          draw();
        },
      );
    } catch {
      set({
        error: controller.signal.aborted
          ? "Сохранение карты занято другой вкладкой. Время ожидания истекло. Повторите загрузку и попробуйте ещё раз."
          : "Не удалось получить доступ к сохранению карты. Повторите загрузку.",
      });
    } finally {
      clearTimeout(timeoutId);
      set({ drawingDate: null });
    }
  },
}));
