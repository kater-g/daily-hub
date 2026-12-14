import { EntertainmentTile } from "@/components/entertainment/entertainment-tile";
import { HabitsTile } from "@/components/habits/habits-tile";
import { HoroscopeTile } from "@/components/horoscope/horoscope-tile";
import { CalendarTile } from "@/components/calendar/calendar-tile";
import { ProfileTile } from "@/components/profile/profile-tile";
import { NewsTile } from "@/components/news/news-tile";
import { DashBoardGrid } from "@/components/layout/dashboard-grid";
import { Title } from "@/components/shared/title";

export function DashBoardPage() {
  return (
    <main className="app-container flex flex-col gap-8 py-8 sm:py-10">
      <div className="flex flex-col gap-2">
        <Title as="h1">Мой день</Title>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
          Всё важное — в одном месте.
        </p>
      </div>
      <DashBoardGrid>
        <ProfileTile />
        <HabitsTile />
        <CalendarTile />
        <HoroscopeTile />
        <NewsTile />
        <EntertainmentTile />
      </DashBoardGrid>
    </main>
  );
}
