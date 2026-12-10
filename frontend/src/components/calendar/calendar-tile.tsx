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
  const { today, refreshToday } = useTodayDate();
  // Просмотр месяца независим от общего выбранного дня.
  const [visibleMonth, setVisibleMonth] = useState(
    () => getFirstDayOfMonth(selectedDate) ?? `${today.slice(0, 7)}-01`,
  );
  const [focusedDate, setFocusedDate] = useState(selectedDate);
  const date = parseCalendarDate(visibleMonth);
  if (!date) return null;
  const monthStart = new Date(Date.UTC(date.year, date.month - 1, 1));
  const monthLabel = `${monthFormatter.format(monthStart)} ${date.year}`;
  const previousMonth = shiftCalendarMonth(visibleMonth, -1);
  const nextMonth = shiftCalendarMonth(visibleMonth, 1);

  function handleToday() {
    const currentDate = refreshToday();
    setSelectedDate(currentDate);
    setFocusedDate(currentDate);
    const currentMonth = getFirstDayOfMonth(currentDate);
    if (currentMonth) setVisibleMonth(currentMonth);
  }

  function changeMonth(month: string) {
    setVisibleMonth(month);
    const prefix = month.slice(0, 7);
    setFocusedDate(
      selectedDate.slice(0, 7) === prefix
        ? selectedDate
        : today.slice(0, 7) === prefix
          ? today
          : month,
    );
  }

  function navigateToDate(target: string) {
    const month = getFirstDayOfMonth(target);
    if (!month) return;
    setVisibleMonth(month);
    setFocusedDate(target);
  }

  function selectDate(target: string) {
    if (setSelectedDate(target)) setFocusedDate(target);
  }

  return (
    <Tile area="calendar" title="Календарь" icon={CalendarDays}>
      <div className="flex flex-col gap-3">
        <CalendarHeader
          monthLabel={monthLabel}
          canGoPrevious={previousMonth !== null}
          canGoNext={nextMonth !== null}
          onPrevious={() => {
            if (previousMonth) changeMonth(previousMonth);
          }}
          onNext={() => {
            if (nextMonth) changeMonth(nextMonth);
          }}
          onToday={handleToday}
        />
        <CalendarGrid
          month={visibleMonth}
          monthLabel={monthLabel}
          today={today}
          selectedDate={selectedDate}
          focusedDate={focusedDate}
          onFocusDate={setFocusedDate}
          onNavigate={navigateToDate}
          onSelect={selectDate}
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
