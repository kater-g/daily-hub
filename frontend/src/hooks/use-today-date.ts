import { useCallback, useEffect, useState } from "react";
import { getTodayDate } from "@/lib/date";

type TodayDateState = {
  today: string;
  refreshToday: () => string;
};

/** Локальное «сегодня» в YYYY-MM-DD; не изменяет выбранный день календаря. */
export function useTodayDate(): TodayDateState {
  const [today, setToday] = useState(() => getTodayDate());
  const refreshToday = useCallback((now: Date = new Date()): string => {
    const date = getTodayDate(now);
    setToday(date);
    return date;
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;

    function clearTimer() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    }

    function scheduleRefresh() {
      clearTimer();
      if (document.visibilityState === "hidden") return;

      const now = new Date();
      refreshToday(now);
      // Следующая локальная полночь, а не +24 часа: учитываем переходы часового пояса.
      const midnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
      );
      // Проверка раз в минуту также замечает смену системного времени/часового пояса.
      const delay = Math.min(midnight.getTime() - now.getTime(), 60_000);
      timer = setTimeout(scheduleRefresh, Math.max(1, delay));
    }

    document.addEventListener("visibilitychange", scheduleRefresh);
    window.addEventListener("focus", scheduleRefresh);
    window.addEventListener("pageshow", scheduleRefresh);
    scheduleRefresh();

    return () => {
      clearTimer();
      document.removeEventListener("visibilitychange", scheduleRefresh);
      window.removeEventListener("focus", scheduleRefresh);
      window.removeEventListener("pageshow", scheduleRefresh);
    };
  }, [refreshToday]);

  return { today, refreshToday };
}
