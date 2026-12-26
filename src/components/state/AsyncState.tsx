import type { ReactNode } from "react";
import { AlertCircle } from "lucide-react";

import { Button } from "@/components/ui/button";

interface AsyncStateProps {
  /** "error" when something failed; "empty" when there is simply nothing here yet. */
  tone?: "error" | "empty";
  title: string;
  description: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  /** Custom action, for example a link styled as a button. */
  action?: ReactNode;
}

export function AsyncState({ tone = "error", title, description, actionLabel, onAction, action }: AsyncStateProps) {
  const isError = tone === "error";
  return (
    <div
      role={isError ? "alert" : undefined}
      className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-input p-5 sm:p-6"
    >
      <div>
        <p className="flex items-center gap-2 font-medium">
          {isError ? <AlertCircle className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" /> : null}
          {title}
        </p>
        <p className="mt-1 max-w-prose text-sm text-muted-foreground">{description}</p>
      </div>
      {action}
      {actionLabel && onAction ? (
        <Button onClick={onAction} variant="outline">
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}
