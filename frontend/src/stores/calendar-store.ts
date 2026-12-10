import { create } from "zustand";
import { getTodayDate, parseCalendarDate } from "@/lib/date";

type CalendarStore = {
  selectedDate: string;
  /** Возвращает false для недопустимой даты, сохраняя текущий выбор. */
  setSelectedDate: (date: string) => boolean;
  selectToday: () => void;
};

// Общий выбор дня без persist: после F5 календарь начинается с сегодняшнего дня.
export const useCalendarStore = create<CalendarStore>()((set, get) => ({
  selectedDate: getTodayDate(),
  setSelectedDate: (date) => {
    if (!parseCalendarDate(date)) return false;
    if (get().selectedDate !== date) set({ selectedDate: date });
    return true;
  },
  selectToday: () => {
    const today = getTodayDate();
    if (get().selectedDate !== today) set({ selectedDate: today });
  },
}));
