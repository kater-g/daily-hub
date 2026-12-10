import { useLayoutEffect, useRef } from "react";
import type { KeyboardEvent } from "react";
import {
  getDaysInMonth,
  getFirstWeekdayOfMonth,
  parseCalendarDate,
  shiftCalendarDay,
} from "@/lib/date";
import { CalendarDay } from "./calendar-day";

const WEEKDAYS = [
  { short: "Пн", full: "Понедельник" },
  { short: "Вт", full: "Вторник" },
  { short: "Ср", full: "Среда" },
  { short: "Чт", full: "Четверг" },
  { short: "Пт", full: "Пятница" },
  { short: "Сб", full: "Суббота" },
  { short: "Вс", full: "Воскресенье" },
];

type CalendarGridProps = {
  month: string;
  monthLabel: string;
  today: string;
  selectedDate: string;
  focusedDate: string;
  onFocusDate: (date: string) => void;
  onNavigate: (date: string) => void;
  onSelect: (date: string) => void;
};

export function CalendarGrid({
  month,
  monthLabel,
  today,
  selectedDate,
  focusedDate,
  onFocusDate,
  onNavigate,
  onSelect,
}: CalendarGridProps) {
  const focusedButton = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef(false);

  useLayoutEffect(() => {
    if (!pendingFocus.current) return;
    pendingFocus.current = false;
    focusedButton.current?.focus();
  }, [focusedDate, month]);

  function handleKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    currentDate: string,
  ) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return;
    let offset: number;
    switch (event.key) {
      case "ArrowLeft":
        offset = -1;
        break;
      case "ArrowRight":
        offset = 1;
        break;
      case "ArrowUp":
        offset = -7;
        break;
      case "ArrowDown":
        offset = 7;
        break;
      default:
        return;
    }
    event.preventDefault();
    const target = shiftCalendarDay(currentDate, offset);
    if (!target) return;
    // Фокус переносим после рендера: целевая кнопка может быть в другом месяце.
    pendingFocus.current = true;
    onNavigate(target);
  }

  const date = parseCalendarDate(month);
  const firstWeekday = getFirstWeekdayOfMonth(month);
  if (!date || firstWeekday === null) return null;
  const daysInMonth = getDaysInMonth(date.year, date.month);
  if (daysInMonth === null) return null;

  // Шесть недель сохраняют высоту плитки при переключении месяцев.
  const weeks = Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      const day = week * 7 + weekday - firstWeekday + 1;
      return day >= 1 && day <= daysInMonth
        ? `${month.slice(0, 7)}-${String(day).padStart(2, "0")}`
        : null;
    }),
  );

  return (
    <table className="w-full table-fixed border-separate border-spacing-0">
      <caption className="sr-only">{monthLabel}</caption>
      <thead>
        <tr>
          {WEEKDAYS.map(({ short, full }) => (
            <th
              key={short}
              scope="col"
              className="py-2 text-xs font-medium text-muted-foreground"
            >
              <abbr title={full} className="no-underline">
                {short}
              </abbr>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((days, week) => (
          <tr key={week}>
            {days.map((day, weekday) => (
              <td key={weekday} className="h-11 p-0.5">
                {day && (
                  <CalendarDay
                    date={day}
                    isToday={day === today}
                    isSelected={day === selectedDate}
                    tabIndex={day === focusedDate ? 0 : -1}
                    buttonRef={day === focusedDate ? focusedButton : undefined}
                    onFocus={() => onFocusDate(day)}
                    onKeyDown={(event) => handleKeyDown(event, day)}
                    onSelect={onSelect}
                  />
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
