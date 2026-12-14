import { useId, useState } from "react";
import { Dice1, Dice2, Dice3, Dice4, Dice5, Dice6 } from "lucide-react";
import { Title } from "@/components/shared/title";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { rollDice } from "@/lib/dice";
import type { DiceRoll } from "@/lib/dice";

const DICE_ICONS = {
  1: Dice1,
  2: Dice2,
  3: Dice3,
  4: Dice4,
  5: Dice5,
  6: Dice6,
};

type DiceResult = { roll: DiceRoll; attempt: number };

export function DiceCard() {
  const titleId = useId();
  const rulesId = useId();
  const [result, setResult] = useState<DiceResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const FaceIcon = result ? DICE_ICONS[result.roll.value] : null;

  function handleRoll() {
    try {
      const roll = rollDice();
      setResult((previous) => ({
        roll,
        attempt: (previous?.attempt ?? 0) + 1,
      }));
      setError(null);
    } catch {
      setError("Не удалось бросить кубик. Попробуйте ещё раз.");
    }
  }

  return (
    <Card
      role="region"
      aria-labelledby={titleId}
      className="min-w-0 gap-4 py-4 shadow-none"
    >
      <CardHeader className="flex flex-wrap items-center justify-between gap-2 px-4">
        <Title as="h3" id={titleId}>
          Кубик
        </Title>
        <Badge variant="secondary">Для развлечения</Badge>
      </CardHeader>
      <CardContent className="flex min-w-0 flex-col gap-4 px-4">
        <p className="text-sm leading-relaxed text-muted-foreground">
          Выпавшее число выбирает вопрос для размышления. Его можно связать с
          трактовкой карты Таро.
        </p>
        {result && FaceIcon ? (
          <div className="flex min-w-0 flex-col gap-3 rounded-lg bg-secondary p-4">
            <div className="flex items-center gap-3">
              <FaceIcon
                className="size-12 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div className="flex flex-col gap-1">
                <p className="font-semibold">Выпало {result.roll.value}</p>
                <p className="text-xs text-muted-foreground">
                  Бросок №{result.attempt}
                </p>
              </div>
            </div>
            <p className="text-sm leading-relaxed wrap-break-word">
              {result.roll.question}
            </p>
          </div>
        ) : (
          <p className="text-sm leading-relaxed text-muted-foreground">
            Кубик ещё не брошен. Нажмите кнопку, чтобы получить число от 1 до 6.
          </p>
        )}
        <Button
          type="button"
          onClick={handleRoll}
          aria-describedby={rulesId}
          className="self-start"
        >
          {result ? "Бросить ещё раз" : "Бросить кубик"}
        </Button>
        {error && (
          <p role="alert" className="text-sm leading-relaxed text-destructive">
            {error}
          </p>
        )}
        <p
          id={rulesId}
          className="text-xs leading-relaxed text-muted-foreground"
        >
          Повторные броски не ограничены, числа могут повторяться. Последний
          результат остаётся при переключении вкладок и сбрасывается после
          перезагрузки страницы.
        </p>
        <p role="status" aria-atomic="true" className="sr-only">
          {!error &&
            result &&
            `Бросок ${result.attempt}. Выпало ${result.roll.value}. ${result.roll.question}`}
        </p>
      </CardContent>
    </Card>
  );
}
