// Локальный каталог соответствует контракту GET /api/v1/news/categories.
export const INTERESTS = [
  { id: "technology", label: "Технологии" },
  { id: "science", label: "Наука" },
  { id: "startup", label: "Стартапы" },
  { id: "business", label: "Бизнес" },
  { id: "sports", label: "Спорт" },
  { id: "entertainment", label: "Развлечения" },
  { id: "automobile", label: "Автомобили" },
  { id: "politics", label: "Политика" },
  { id: "world", label: "Мировые новости" },
] as const;

export type InterestId = (typeof INTERESTS)[number]["id"];

export function isInterestId(value: unknown): value is InterestId {
  return INTERESTS.some((interest) => interest.id === value);
}
