export const DICE_QUESTIONS = [
  { value: 1, question: "Что сейчас для меня важнее всего?" },
  { value: 2, question: "Какой небольшой шаг я могу сделать сегодня?" },
  { value: 3, question: "На какую свою сильную сторону я могу опереться?" },
  { value: 4, question: "На что можно взглянуть с другой стороны?" },
  { value: 5, question: "Какое лишнее ожидание можно отпустить?" },
  { value: 6, question: "За что я могу поблагодарить себя сегодня?" },
] as const;

export type DiceRoll = (typeof DICE_QUESTIONS)[number];

export function rollDice(): DiceRoll {
  const random = new Uint32Array(1);
  const limit =
    Math.floor(2 ** 32 / DICE_QUESTIONS.length) * DICE_QUESTIONS.length;
  do {
    crypto.getRandomValues(random);
  } while (random[0] >= limit);
  return DICE_QUESTIONS[random[0] % DICE_QUESTIONS.length];
}
