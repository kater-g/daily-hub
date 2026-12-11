import { useId, useRef, useState } from "react";
import type { SubmitEvent } from "react";
import { Title } from "@/components/shared/title";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  HABIT_NAME_MAX_LENGTH,
  HABIT_NAME_MIN_LENGTH,
  validateHabitName,
} from "@/lib/habit-validation";
import { useHabitsStore } from "@/stores/habits-store";

type HabitFormProps = { onClose: () => void };

export function HabitForm({ onClose }: HabitFormProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const addHabit = useHabitsStore((state) => state.addHabit);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = addHabit(name);
    if (result.status === "error") {
      setError(result.message);
      inputRef.current?.focus();
      return;
    }
    // В memory-only привычка уже добавлена; предупреждение показывается в плитке.
    onClose();
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      aria-labelledby={`${id}-title`}
      className="flex min-w-0 flex-col gap-3"
    >
      <Title as="h3" id={`${id}-title`}>
        Новая привычка
      </Title>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-name`}>Название привычки</Label>
        <Input
          ref={inputRef}
          id={`${id}-name`}
          name="habitName"
          required
          autoFocus
          autoComplete="off"
          placeholder="Например, читать 15 минут"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            const result = validateHabitName(event.target.value);
            setError(result.success === false ? result.message : null);
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-hint ${id}-error`}
          className="min-h-11"
        />
        <p
          id={`${id}-hint`}
          className="text-xs leading-relaxed text-muted-foreground"
        >
          От {HABIT_NAME_MIN_LENGTH} до {HABIT_NAME_MAX_LENGTH} символов, без
          крайних пробелов.
        </p>
        <p
          id={`${id}-error`}
          role="alert"
          className="min-h-10 text-sm leading-5 text-destructive"
        >
          {error}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Добавить</Button>
        <Button type="button" variant="outline" onClick={onClose}>
          Отмена
        </Button>
      </div>
    </form>
  );
}
