import { useEffect, useState } from "react";
import { getTodayDate } from "@/lib/date";

/** Локальное «сегодня» в YYYY-MM-DD; не изменяет выбранный день календаря. */
export function useTodayDate(): string {
  const [today, setToday] = useState(() => getTodayDate());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;

    function clearTimer() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    }

    function refreshToday() {
      clearTimer();
      if (document.visibilityState === "hidden") return;

      const now = new Date();
      setToday(getTodayDate(now));
      // Следующая локальная полночь, а не +24 часа: учитываем переходы часового пояса.
      const midnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
      );
      // Проверка раз в минуту также замечает смену системного времени/часового пояса.
      const delay = Math.min(midnight.getTime() - now.getTime(), 60_000);
      timer = setTimeout(refreshToday, Math.max(1, delay));
    }

    document.addEventListener("visibilitychange", refreshToday);
    window.addEventListener("focus", refreshToday);
    window.addEventListener("pageshow", refreshToday);
    refreshToday();

    return () => {
      clearTimer();
      document.removeEventListener("visibilitychange", refreshToday);
      window.removeEventListener("focus", refreshToday);
      window.removeEventListener("pageshow", refreshToday);
    };
  }, []);

  return today;
}
