import { getTodayDate, parseCalendarDate, validateBirthDate } from "./date";

// Границы общепринятого тропического зодиака: включительно до указанного дня.
const zodiacSigns = [
  { through: 119, id: "capricorn", label: "Козерог" },
  { through: 218, id: "aquarius", label: "Водолей" },
  { through: 320, id: "pisces", label: "Рыбы" },
  { through: 419, id: "aries", label: "Овен" },
  { through: 520, id: "taurus", label: "Телец" },
  { through: 620, id: "gemini", label: "Близнецы" },
  { through: 722, id: "cancer", label: "Рак" },
  { through: 822, id: "leo", label: "Лев" },
  { through: 922, id: "virgo", label: "Дева" },
  { through: 1022, id: "libra", label: "Весы" },
  { through: 1121, id: "scorpio", label: "Скорпион" },
  { through: 1221, id: "sagittarius", label: "Стрелец" },
] as const;

/** Возвращает id для API гороскопа и русскую подпись для профиля. */
export function getZodiacSign(
  birthDate: string,
  today: string = getTodayDate(),
) {
  if (!validateBirthDate(birthDate, today).valid) return null;
  const birth = parseCalendarDate(birthDate)!;
  const monthDay = birth.month * 100 + birth.day;
  const sign =
    zodiacSigns.find(({ through }) => monthDay <= through) ?? zodiacSigns[0];
  return { id: sign.id, label: sign.label };
}
