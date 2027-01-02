import type { ReactNode } from "react";
import { toast } from "sonner";

import { Button, type ButtonProps } from "@/components/ui/button";

interface CopyButtonProps extends Pick<ButtonProps, "variant" | "className"> {
  text: string;
  /** What is copied, for screen readers: "address of Support". */
  label: string;
  children?: ReactNode;
}

export function CopyButton({ text, label, variant = "outline", className, children = "Copy" }: CopyButtonProps) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Could not copy. Select the text and copy it instead.");
    }
  };

  return (
    <Button type="button" variant={variant} size="sm" className={className} onClick={copy} aria-label={`Copy ${label}`}>
      {children}
    </Button>
  );
}

export function CodeBlock({ label, code }: { label: string; code: string }) {
  return (
    <div className="min-w-0 rounded-lg border bg-card">
      <div className="flex items-center justify-between gap-2 border-b py-1 pl-4 pr-1">
        <p className="text-sm text-muted-foreground">{label}</p>
        <CopyButton variant="ghost" text={code} label={label} />
      </div>
      <pre
        tabIndex={0}
        role="region"
        aria-label={label}
        className="overflow-x-auto p-4 font-mono text-xs leading-relaxed"
      >
        {code}
      </pre>
    </div>
  );
}
