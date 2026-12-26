import { AlertTriangle, Check, CircleDashed, X } from "lucide-react";

import { cn } from "@/lib/utils";

export type StatusTone = "success" | "warning" | "error" | "neutral";

const TONES = {
  success: { icon: Check, className: "text-success" },
  warning: { icon: AlertTriangle, className: "text-warning" },
  error: { icon: X, className: "text-destructive" },
  neutral: { icon: CircleDashed, className: "text-muted-foreground" },
} as const;

/** State shown as icon plus words, never colour alone. The only place state colours are used for text. */
export function RunStatus({ tone, children, className }: { tone: StatusTone; children: React.ReactNode; className?: string }) {
  const { icon: Icon, className: toneClass } = TONES[tone];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm font-medium", toneClass, className)}>
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      {children}
    </span>
  );
}
