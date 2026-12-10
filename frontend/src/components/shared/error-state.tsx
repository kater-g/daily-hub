import { CircleAlert, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ErrorStateProps = {
  message: string;
  onRetry: () => void;
  isRetrying?: boolean;
  className?: string;
};

export function ErrorState({
  message,
  onRetry,
  isRetrying = false,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      aria-busy={isRetrying}
      className={cn(
        "flex w-full flex-col items-center gap-4 py-4 text-center",
        className,
      )}
    >
      <CircleAlert className="size-6 text-destructive" aria-hidden="true" />
      <p className="max-w-72 text-sm leading-relaxed text-foreground wrap-break-word">
        {message}
      </p>
      <Button
        type="button"
        variant="outline"
        disabled={isRetrying}
        onClick={onRetry}
      >
        <RotateCcw aria-hidden="true" />
        {isRetrying ? "Повторяем…" : "Повторить"}
      </Button>
    </div>
  );
}
