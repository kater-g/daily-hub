import { create } from "zustand";
import { isNewsId, isRecord } from "@/lib/news";

export const NEWS_REACTIONS_STORAGE_KEY = "daily-hub:news-reactions";
const LOCK_WAIT_TIMEOUT_MS = 5_000;
const INITIAL_GENERATION = "initial";
export type NewsReaction = "like" | "dislike";
type Reactions = Partial<Record<string, NewsReaction>>;
type PendingReactions = Partial<Record<string, NewsReaction | null>>;
type ReadResult = {
  generation: string;
  reactions: Reactions;
  warning: string | null;
};

type NewsReactionsStore = {
  reactions: Reactions;
  isHydrated: boolean;
  isSaving: boolean;
  hasUnsavedChanges: boolean;
  storageError: string | null;
  storageWarning: string | null;
  announcement: string;
  hydrate: () => void;
  refreshStorage: () => void;
  setReaction: (
    newsId: string,
    reaction: NewsReaction | null,
    newsTitle: string,
  ) => Promise<void>;
  clearReactions: () => Promise<void>;
  retrySave: () => Promise<void>;
};

function readReactions(): ReadResult {
  const raw = localStorage.getItem(NEWS_REACTIONS_STORAGE_KEY);
  if (raw === null) {
    return { generation: INITIAL_GENERATION, reactions: {}, warning: null };
  }
  const saved: unknown = JSON.parse(raw);
  if (
    !isRecord(saved) ||
    (saved.version !== 1 && saved.version !== 2) ||
    !isRecord(saved.state) ||
    !isRecord(saved.state.reactions)
  )
    throw new Error("Invalid reactions storage");

  const generation =
    saved.version === 1 ? INITIAL_GENERATION : saved.state.generation;
  if (
    typeof generation !== "string" ||
    !generation.trim() ||
    generation !== generation.trim() ||
    generation.length > 100
  )
    throw new Error("Invalid reactions generation");

  const reactions: Reactions = {};
  let damaged = false;
  for (const [id, reaction] of Object.entries(saved.state.reactions)) {
    if (isNewsId(id) && (reaction === "like" || reaction === "dislike")) {
      reactions[id] = reaction;
    } else damaged = true;
  }
  return {
    generation,
    reactions,
    warning: damaged ? "Некоторые повреждённые реакции пропущены." : null,
  };
}

export const useNewsReactionsStore = create<NewsReactionsStore>((set, get) => {
  let pending: PendingReactions = {};
  let clearPending = false;
  let generation: string | null = null;
  let pendingGeneration: string | null = null;
  let revision = 0;
  let pendingMessage = "Реакции обновлены.";

  function applyPending(stored: Reactions): Reactions {
    const result: Reactions = clearPending ? {} : { ...stored };
    for (const [id, reaction] of Object.entries(pending)) {
      if (reaction === null) delete result[id];
      else if (reaction !== undefined) result[id] = reaction;
    }
    return result;
  }

  function discardPending() {
    pending = {};
    clearPending = false;
    pendingGeneration = null;
    revision++;
  }

  // Возвращает true, если старые локальные намерения отменены сбросом.
  function acceptSnapshot(saved: ReadResult): boolean {
    const changedGeneration =
      generation !== null && generation !== saved.generation;
    const conflict =
      get().hasUnsavedChanges &&
      pendingGeneration !== saved.generation &&
      // Явный сброс разрешает восстановить даже нечитаемый формат без исходного поколения.
      !(clearPending && pendingGeneration === null);
    generation = saved.generation;
    if (conflict) discardPending();
    const dirty = !conflict && get().hasUnsavedChanges;
    set({
      reactions: applyPending(saved.reactions),
      isHydrated: true,
      hasUnsavedChanges: dirty,
      storageWarning: saved.warning,
      storageError: dirty
        ? (get().storageError ??
          (get().isSaving
            ? null
            : "Изменения реакций ещё не сохранены. Повторите сохранение."))
        : null,
      ...(conflict || changedGeneration
        ? {
            announcement: conflict
              ? "Сохранённые реакции изменились после сброса или были недоступны при выборе. Старые несохранённые изменения отменены; при необходимости поставьте реакции заново."
              : "Реакции сброшены в другой вкладке. Список обновлён.",
          }
        : {}),
    });
    return conflict;
  }

  function refreshStorage() {
    try {
      acceptSnapshot(readReactions());
    } catch {
      set({
        isHydrated: true,
        storageError:
          "Не удалось прочитать сохранённые реакции. Данные в хранилище не перезаписываются; новые изменения доступны только в этой вкладке.",
        storageWarning: null,
      });
    }
  }

  function reportFailure(message: string) {
    set({
      storageError: message,
      announcement: clearPending
        ? `${Object.keys(pending).length ? pendingMessage + " " : ""}Сброс не сохранён. После перезагрузки старые реакции могут вернуться.`
        : `${pendingMessage} Сохранить не удалось; изменения могут потеряться после перезагрузки.`,
    });
  }

  async function save() {
    if (get().isSaving || !get().hasUnsavedChanges) return;
    const operationRevision = revision;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LOCK_WAIT_TIMEOUT_MS);
    set({ isSaving: true, announcement: "" });
    try {
      if (typeof navigator === "undefined" || !navigator.locks) {
        reportFailure(
          "Браузер не поддерживает безопасное сохранение между вкладками. Реакции доступны только в памяти; откройте приложение в современном браузере.",
        );
        return;
      }
      await navigator.locks.request(
        NEWS_REACTIONS_STORAGE_KEY,
        { signal: controller.signal },
        () => {
          clearTimeout(timer);
          // Пока ожидали блокировку, событие storage могло отменить изменения.
          if (revision !== operationRevision || !get().hasUnsavedChanges)
            return;
          let saved: ReadResult | null = null;
          try {
            saved = readReactions();
          } catch {
            if (!clearPending) {
              reportFailure(
                "Не удалось прочитать реакции. Изменения остались только в этой вкладке; сохранённые данные не перезаписаны.",
              );
              return;
            }
          }
          if (saved && acceptSnapshot(saved)) return;
          const next = applyPending(saved?.reactions ?? {});
          try {
            const nextGeneration = clearPending
              ? crypto.randomUUID()
              : saved?.generation;
            if (!nextGeneration)
              throw new Error("Missing reactions generation");
            // Пустой список тоже сохраняется: поколение не позволяет старой
            // вкладке вернуть реакции после сброса. Другие ключи не затрагиваются.
            localStorage.setItem(
              NEWS_REACTIONS_STORAGE_KEY,
              JSON.stringify({
                version: 2,
                state: { generation: nextGeneration, reactions: next },
              }),
            );
            const message =
              clearPending && Object.keys(pending).length === 0
                ? "Все реакции сброшены. Исходный порядок подборки восстановлен. Интересы и другие данные сохранены."
                : `${clearPending ? "Предыдущие реакции сброшены. " : ""}${pendingMessage} Сохранено.`;
            generation = nextGeneration;
            discardPending();
            set({
              reactions: next,
              hasUnsavedChanges: false,
              storageError: null,
              storageWarning: null,
              announcement: message,
            });
          } catch {
            reportFailure(
              "Не удалось сохранить реакции. Изменения доступны только в этой вкладке и могут потеряться после перезагрузки. Повторите сохранение.",
            );
          }
        },
      );
    } catch {
      // Не заменяем сообщение о сбросе, если ожидавшая операция уже отменена.
      if (revision === operationRevision && get().hasUnsavedChanges) {
        reportFailure(
          controller.signal.aborted
            ? "Не удалось дождаться сохранения в другой вкладке. Повторите сохранение реакций."
            : "Не удалось получить блокировку хранилища. Повторите сохранение реакций.",
        );
      }
    } finally {
      clearTimeout(timer);
      set({ isSaving: false });
    }
  }

  return {
    reactions: {},
    isHydrated: false,
    isSaving: false,
    hasUnsavedChanges: false,
    storageError: null,
    storageWarning: null,
    announcement: "",
    hydrate: () => {
      if (!get().isHydrated) refreshStorage();
    },
    refreshStorage,
    setReaction: async (newsId, reaction, newsTitle) => {
      if (
        get().isSaving ||
        !isNewsId(newsId) ||
        !["like", "dislike", null].includes(reaction)
      )
        return;
      refreshStorage();
      if (!get().hasUnsavedChanges) pendingGeneration = generation;
      pending[newsId] = reaction;
      revision++;
      const label =
        reaction === "like"
          ? "интересно"
          : reaction === "dislike"
            ? "не интересно"
            : "реакция снята";
      pendingMessage = `Новость «${newsTitle.trim() || "без заголовка"}»: ${label}.`;
      set({
        reactions: applyPending(get().reactions),
        hasUnsavedChanges: true,
      });
      await save();
    },
    clearReactions: async () => {
      if (get().isSaving) return;
      refreshStorage();
      discardPending();
      clearPending = true;
      pendingGeneration = generation;
      set({ reactions: {}, isHydrated: true, hasUnsavedChanges: true });
      await save();
    },
    retrySave: async () => {
      if (get().isSaving) return;
      if (get().hasUnsavedChanges) await save();
      else refreshStorage();
    },
  };
});
