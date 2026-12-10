import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { Tile } from "@/components/shared/tile";
import { useTodayDate } from "@/hooks/use-today-date";
import {
  formatCalendarDate,
  getFirstDayOfMonth,
  parseCalendarDate,
  shiftCalendarMonth,
} from "@/lib/date";
import { useCalendarStore } from "@/stores/calendar-store";
import { CalendarHeader } from "./calendar-header";
import { CalendarGrid } from "./calendar-grid";

const monthFormatter = new Intl.DateTimeFormat("ru-RU", {
  month: "long",
  timeZone: "UTC",
});

export function CalendarTile() {
  const selectedDate = useCalendarStore((state) => state.selectedDate);
  const setSelectedDate = useCalendarStore((state) => state.setSelectedDate);
  const selectToday = useCalendarStore((state) => state.selectToday);
  const today = useTodayDate();
  // Просмотр месяца независим от общего выбранного дня.
  const [visibleMonth, setVisibleMonth] = useState(
    () => getFirstDayOfMonth(selectedDate) ?? `${today.slice(0, 7)}-01`,
  );
  const date = parseCalendarDate(visibleMonth);
  if (!date) return null;
  const monthStart = new Date(Date.UTC(date.year, date.month - 1, 1));
  const monthLabel = `${monthFormatter.format(monthStart)} ${date.year}`;
  const previousMonth = shiftCalendarMonth(visibleMonth, -1);
  const nextMonth = shiftCalendarMonth(visibleMonth, 1);

  function handleToday() {
    selectToday();
    // Берём результат действия стора, чтобы не зависеть от устаревшего рендера в полночь.
    const currentDate = useCalendarStore.getState().selectedDate;
    const currentMonth = getFirstDayOfMonth(currentDate);
    if (currentMonth) setVisibleMonth(currentMonth);
  }

  return (
    <Tile area="calendar" title="Календарь" icon={CalendarDays}>
      <div className="flex flex-col gap-3">
        <CalendarHeader
          monthLabel={monthLabel}
          canGoPrevious={previousMonth !== null}
          canGoNext={nextMonth !== null}
          onPrevious={() => {
            if (previousMonth) setVisibleMonth(previousMonth);
          }}
          onNext={() => {
            if (nextMonth) setVisibleMonth(nextMonth);
          }}
          onToday={handleToday}
        />
        <CalendarGrid
          month={visibleMonth}
          monthLabel={monthLabel}
          today={today}
          selectedDate={selectedDate}
          onSelect={setSelectedDate}
        />
        <p
          aria-live="polite"
          className="text-xs leading-relaxed text-muted-foreground"
        >
          Выбрано:{" "}
          <time dateTime={selectedDate}>
            {formatCalendarDate(selectedDate)}
          </time>
        </p>
      </div>
    </Tile>
  );
}
