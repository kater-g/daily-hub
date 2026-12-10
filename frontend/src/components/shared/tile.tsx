import { useId } from "react";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Title } from "./title";

type TileProps = {
  area:
    | "profile"
    | "habits"
    | "calendar"
    | "horoscope"
    | "news"
    | "entertainment";
  title: string;
  icon: LucideIcon;
  children: ReactNode;
  contentClassName?: string;
  id?: string;
  tabIndex?: number;
};

export function Tile({
  area,
  title,
  icon: Icon,
  children,
  contentClassName,
  id,
  tabIndex,
}: TileProps) {
  const titleId = useId();
  return (
    <Card
      id={id}
      tabIndex={tabIndex}
      role="region"
      aria-labelledby={titleId}
      className={`dashboard-tile dashboard-tile--${area}`}
    >
      <CardHeader className="flex flex-row items-center gap-3">
        <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
        <Title id={titleId}>{title}</Title>
      </CardHeader>
      <CardContent className={cn("min-w-0 flex-1", contentClassName)}>
        {children}
      </CardContent>
    </Card>
  );
}
