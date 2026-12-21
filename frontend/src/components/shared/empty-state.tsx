import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Title } from "./title";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  action: ReactNode;
  className?: string;
};

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex w-full flex-col items-center gap-3 py-2 text-center",
        className,
      )}
    >
      <div className="flex size-11 items-center justify-center rounded-full bg-secondary text-primary">
        <Icon className="size-5" aria-hidden="true" />
      </div>
      <div className="flex max-w-64 flex-col gap-2">
        <Title as="h3">{title}</Title>
        <p className="text-sm leading-relaxed text-muted-foreground wrap-break-word">
          {description}
        </p>
      </div>
      {action}
    </div>
  );
}
