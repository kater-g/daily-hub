import { cn } from "@/lib/utils";
import type { ComponentPropsWithoutRef } from "react";

type TitleProps = ComponentPropsWithoutRef<"h2"> & {
  as?: "h1" | "h2" | "h3";
};

export function Title({ as: Heading = "h2", className, ...props }: TitleProps) {
  return (
    <Heading
      className={cn(
        "font-semibold text-foreground tracking-tight wrap-break-word",
        Heading === "h1"
          ? "text-3xl leading-tight sm:text-4xl"
          : "text-base leading-snug",
        className,
      )}
      {...props}
    />
  );
}
