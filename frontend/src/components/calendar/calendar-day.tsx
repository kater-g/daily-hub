import type { KeyboardEventHandler, Ref } from "react";
import { Button } from "@/components/ui/button";
import { formatCalendarDate } from "@/lib/date";
import { cn } from "@/lib/utils";

type CalendarDayProps = {
  date: string;
  isToday: boolean;
  isSelected: boolean;
  tabIndex: 0 | -1;
  buttonRef?: Ref<HTMLButtonElement>;
  onFocus: () => void;
  onKeyDown: KeyboardEventHandler<HTMLButtonElement>;
  onSelect: (date: string) => void;
};

export function CalendarDay({
  date,
  isToday,
  isSelected,
  tabIndex,
  buttonRef,
  onFocus,
  onKeyDown,
  onSelect,
}: CalendarDayProps) {
  return (
    <Button
      type="button"
      ref={buttonRef}
      tabIndex={tabIndex}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      variant={isSelected ? "default" : "ghost"}
      aria-label={formatCalendarDate(date) ?? date}
      aria-current={isToday ? "date" : undefined}
      aria-pressed={isSelected}
      onClick={() => onSelect(date)}
      className={cn(
        "relative h-10 w-full min-w-0 rounded-md border border-transparent p-0 text-sm tabular-nums",
        isToday &&
          !isSelected &&
          "border-primary bg-accent font-semibold text-accent-foreground",
        isSelected && "border-primary font-semibold",
      )}
    >
      <time dateTime={date}>{Number(date.slice(8))}</time>
      {isToday && (
        <span
          aria-hidden="true"
          className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-current"
        />
      )}
    </Button>
  );
}
