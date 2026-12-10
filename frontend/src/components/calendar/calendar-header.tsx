import { ChevronLeft, ChevronRight } from "lucide-react";
import { Title } from "@/components/shared/title";
import { Button } from "@/components/ui/button";

type CalendarHeaderProps = {
  monthLabel: string;
  canGoPrevious: boolean;
  canGoNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
};

export function CalendarHeader({
  monthLabel,
  canGoPrevious,
  canGoNext,
  onPrevious,
  onNext,
  onToday,
}: CalendarHeaderProps) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Предыдущий месяц"
          disabled={!canGoPrevious}
          onClick={onPrevious}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <Title
          as="h3"
          aria-live="polite"
          className="min-w-0 flex-1 text-center text-sm capitalize"
        >
          {monthLabel}
        </Title>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Следующий месяц"
          disabled={!canGoNext}
          onClick={onNext}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
      <Button
        type="button"
        variant="secondary"
        onClick={onToday}
        className="px-3"
      >
        Сегодня
      </Button>
    </div>
  );
}
