import { EntertainmentTile } from "@/components/entertainment/entertainment-tile";
import { HabitsTile } from "@/components/habits/habits-tile";
import { HoroscopeTile } from "@/components/horoscope/horoscope-tile";
import { CalendarTile } from "@/components/calendar/calendar-tile";
import { ProfileTile } from "@/components/profile/profile-tile";
import {
  CalendarDays,
  CheckCheck,
  Newspaper,
  Sparkles,
  Sun,
  UserRound,
} from "lucide-react";
import { DashBoardGrid } from "@/components/layout/dashboard-grid";
import { EmptyState } from "@/components/shared/empty-state";
import { Title } from "@/components/shared/title";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

const tiles = [
  {
    area: "profile",
    title: "Профиль",
    icon: UserRound,
    description: "Ваши данные и интересы.",
    emptyTitle: "Давайте познакомимся",
    actionLabel: "Заполнить профиль",
  },
  {
    area: "habits",
    title: "Привычки",
    icon: CheckCheck,
    description: "Небольшие шаги к тому, что важно.",
    emptyTitle: "Пока нет привычек",
    actionLabel: "Добавить привычку",
  },
  {
    area: "calendar",
    title: "Календарь",
    icon: CalendarDays,
    description: "Здесь будет календарь и выбор дня.",
  },
  {
    area: "horoscope",
    title: "Гороскоп",
    icon: Sun,
    description: "Здесь будет развлекательный гороскоп на выбранный день.",
  },
  {
    area: "news",
    title: "Новости",
    icon: Newspaper,
    description: "Здесь появятся новости по вашим интересам.",
  },
  {
    area: "entertainment",
    title: "Развлечения",
    icon: Sparkles,
    description: "Здесь будут карта дня, кубик и установка.",
  },
];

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
        {tiles.map(
          ({
            area,
            title,
            icon: Icon,
            description,
            emptyTitle,
            actionLabel,
          }) =>
            area === "profile" ? (
              <ProfileTile key={area} />
            ) : area === "habits" ? (
              <HabitsTile key={area} />
            ) : area === "calendar" ? (
              <CalendarTile key={area} />
            ) : area === "horoscope" ? (
              <HoroscopeTile key={area} />
            ) : area === "entertainment" ? (
              <EntertainmentTile key={area} />
            ) : (
              <Card
                key={area}
                role="region"
                aria-labelledby={`${area}-title`}
                className={`dashboard-tile dashboard-tile--${area}`}
              >
                <CardHeader className="flex flex-row items-center gap-3">
                  <Icon
                    className="size-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <Title id={`${area}-title`}>{title}</Title>
                </CardHeader>
                <CardContent className="flex flex-1 items-center">
                  {emptyTitle && actionLabel ? (
                    <EmptyState
                      icon={Icon}
                      title={emptyTitle}
                      description={description}
                      action={
                        <Button type="button" variant="secondary" disabled>
                          {actionLabel}
                        </Button>
                      }
                    />
                  ) : (
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {description}
                    </p>
                  )}
                </CardContent>
              </Card>
            ),
        )}
      </DashBoardGrid>
    </main>
  );
}
