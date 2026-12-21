import { useId, useLayoutEffect, useRef, useState } from "react";
import { Archive, ArchiveRestore, CheckCheck, Plus } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Tile } from "@/components/shared/tile";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCalendarDate } from "@/lib/date";
import { cn } from "@/lib/utils";
import { useCalendarStore } from "@/stores/calendar-store";
import { useHabitsStore } from "@/stores/habits-store";
import type { Habit } from "@/stores/habits-store";
import { useStorageStatusStore } from "@/stores/storage-status-store";
import { HabitForm } from "./habit-form";

const EMPTY_COMPLETIONS: readonly string[] = [];

type PendingFocus = { kind: "add" } | { kind: "habit"; id: string };

function HabitsList({
  date,
  habits,
  completedIds,
}: {
  date: string;
  habits: readonly Habit[];
  completedIds: readonly string[];
}) {
  const id = useId();
  const setCompleted = useHabitsStore((state) => state.setCompleted);
  const setArchived = useHabitsStore((state) => state.setArchived);
  const activeHabits = habits.filter((habit) => !habit.archived);
  const archivedHabits = habits.filter((habit) => habit.archived);
  const [activeTab, setActiveTab] = useState<"habits" | "archive">("habits");
  const [isAdding, setIsAdding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const archiveButtons = useRef(new Map<string, HTMLButtonElement>());
  const pendingFocus = useRef<PendingFocus | null>(null);

  useLayoutEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    const button =
      target.kind === "habit" ? archiveButtons.current.get(target.id) : null;
    (button ?? addButtonRef.current ?? contentRef.current)?.focus();
  }, [habits, isAdding, activeTab]);

  function closeForm() {
    pendingFocus.current = { kind: "add" };
    setIsAdding(false);
  }

  function handleArchive(index: number) {
    const habit = activeHabits[index];
    if (!habit) return;
    const neighbour = activeHabits[index + 1] ?? activeHabits[index - 1];
    pendingFocus.current = neighbour
      ? { kind: "habit", id: neighbour.id }
      : { kind: "add" };
    const result = setArchived(habit.id, true);
    if (result.status === "error") {
      pendingFocus.current = null;
      setActionError(result.message);
    } else {
      setActionError(null);
    }
  }

  function handleRestore(id: string) {
    pendingFocus.current = { kind: "habit", id };
    const result = setArchived(id, false);
    if (result.status === "error") {
      pendingFocus.current = null;
      setActionError(result.message);
    } else {
      setActionError(null);
      setActiveTab("habits");
    }
  }

  const addButton = (
    <Button
      ref={addButtonRef}
      type="button"
      variant="secondary"
      onClick={() => setIsAdding(true)}
      className={activeHabits.length === 0 ? "self-center" : "self-start"}
    >
      <Plus aria-hidden="true" />
      Добавить привычку
    </Button>
  );

  return (
    <Tabs
      ref={contentRef}
      tabIndex={-1}
      value={activeTab}
      onValueChange={(value) => {
        if (value === "habits" || value === "archive") {
          setActiveTab(value);
          setActionError(null);
        }
      }}
      className="min-w-0 gap-4"
    >
      <TabsList aria-label="Списки привычек" className="min-h-11 w-full">
        <TabsTrigger value="habits">
          Привычки ({activeHabits.length})
        </TabsTrigger>
        <TabsTrigger value="archive">
          Архив ({archivedHabits.length})
        </TabsTrigger>
      </TabsList>
      <TabsContent
        value="habits"
        forceMount
        className="flex min-w-0 flex-col gap-4 data-[state=inactive]:hidden"
      >
        {activeHabits.length === 0 && !isAdding && (
          <EmptyState
            icon={CheckCheck}
            title="Нет активных привычек"
            description="Добавьте привычку, которую хотите выполнять регулярно."
            action={addButton}
          />
        )}
        {activeHabits.length > 0 && (
          <ul
            tabIndex={0}
            aria-label="Список привычек"
            className={cn(
              "flex min-w-0 flex-col gap-2 rounded-md p-1 scrollbar-gutter-stable focus-visible:outline-2 focus-visible:outline-ring",
              activeHabits.length > 3 &&
                "sm:max-h-80 sm:overflow-y-auto sm:overscroll-contain",
            )}
          >
            {activeHabits.map((habit, index) => (
              <li
                key={habit.id}
                className="flex min-w-0 shrink-0 items-center gap-1 rounded-lg border p-2 sm:gap-2 sm:p-3 has-data-[state=checked]:border-primary/40 has-data-[state=checked]:bg-accent"
              >
                <Label
                  htmlFor={`${id}-${habit.id}`}
                  className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-1 sm:gap-3"
                >
                  <Checkbox
                    id={`${id}-${habit.id}`}
                    checked={completedIds.includes(habit.id)}
                    className="size-5"
                    onCheckedChange={(checked) => {
                      const result = setCompleted(
                        date,
                        habit.id,
                        checked === true,
                      );
                      setActionError(
                        result.status === "error" ? result.message : null,
                      );
                    }}
                  />
                  <span
                    className={cn(
                      "min-w-0 flex-1 text-sm leading-relaxed wrap-anywhere",
                      completedIds.includes(habit.id) &&
                        "text-muted-foreground line-through",
                    )}
                  >
                    {habit.name}
                  </span>
                </Label>
                <Button
                  ref={(element) => {
                    if (element) archiveButtons.current.set(habit.id, element);
                    else archiveButtons.current.delete(habit.id);
                  }}
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Архивировать привычку «${habit.name}»`}
                  onClick={() => handleArchive(index)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <Archive aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {isAdding ? (
          <HabitForm onClose={closeForm} />
        ) : (
          activeHabits.length > 0 && addButton
        )}
      </TabsContent>
      <TabsContent
        value="archive"
        className="flex min-w-0 flex-col gap-4"
      >
        {archivedHabits.length === 0 ? (
          <EmptyState
            icon={Archive}
            title="Архив пуст"
            description="Здесь появятся архивированные привычки с сохранённой историей."
            action={
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  pendingFocus.current = { kind: "add" };
                  setActiveTab("habits");
                }}
              >
                К привычкам
              </Button>
            }
          />
        ) : (
          <>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Отметки за выбранный день сохранены. Восстановите привычку, чтобы
              продолжить её отмечать.
            </p>
            <ul
              tabIndex={0}
              aria-label="Список архивных привычек"
              className={cn(
                "flex min-w-0 flex-col gap-3 rounded-md p-1 scrollbar-gutter-stable focus-visible:outline-2 focus-visible:outline-ring",
                archivedHabits.length > 3 &&
                  "sm:max-h-80 sm:overflow-y-auto sm:overscroll-contain",
              )}
            >
              {archivedHabits.map((habit) => (
                <li key={habit.id} className="flex min-w-0 shrink-0 flex-col gap-2">
                  <span className="text-sm wrap-anywhere">{habit.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {completedIds.includes(habit.id)
                      ? "Выполнено в выбранный день"
                      : "Нет отметки за выбранный день"}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    className="self-start"
                    aria-label={`Восстановить привычку «${habit.name}»`}
                    onClick={() => handleRestore(habit.id)}
                  >
                    <ArchiveRestore aria-hidden="true" />
                    Восстановить
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}
      </TabsContent>
      {actionError && (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      )}
    </Tabs>
  );
}

export function HabitsTile() {
  const selectedDate = useCalendarStore((state) => state.selectedDate);
  const habits = useHabitsStore((state) => state.habits);
  const completedIds = useHabitsStore(
    (state) => state.completions[selectedDate] ?? EMPTY_COMPLETIONS,
  );
  const storageError = useStorageStatusStore((state) => state.habitsError);
  const dateLabel = formatCalendarDate(selectedDate);
  const activeHabits = habits.filter((habit) => !habit.archived);
  const completedCount = activeHabits.filter((habit) =>
    completedIds.includes(habit.id),
  ).length;

  return (
    <Tile
      area="habits"
      title="Привычки"
      icon={CheckCheck}
      contentClassName="flex flex-col gap-4 px-4 sm:px-6"
    >
      {dateLabel ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <time dateTime={selectedDate} className="text-sm font-medium">
              {dateLabel}
            </time>
            <span className="text-xs text-muted-foreground">
              {completedCount} из {activeHabits.length} выполнено
            </span>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Привычки общие, отметки — за выбранный день. Архив сохраняет историю;
            счётчик учитывает активные привычки.
          </p>
          <HabitsList
            date={selectedDate}
            habits={habits}
            completedIds={completedIds}
          />
        </>
      ) : (
        <p role="alert" className="text-sm text-destructive">
          Выберите существующую дату в календаре.
        </p>
      )}
      {storageError && (
        <p role="alert" className="text-sm leading-relaxed text-destructive">
          {storageError}
        </p>
      )}
      <p role="status" aria-atomic="true" className="sr-only">
        {dateLabel &&
          `На ${dateLabel} выполнено ${completedCount} из ${activeHabits.length} привычек.`}
      </p>
    </Tile>
  );
}
