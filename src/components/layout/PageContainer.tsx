import { type ReactNode, useEffect } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft } from "lucide-react";

import { cn } from "@/lib/utils";

interface PageContainerProps {
  children: ReactNode;
  className?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  /** Link to the parent page, shown above the title. */
  back?: { to: string; label: string };
}

export function PageContainer({ children, className, title, description, actions, back }: PageContainerProps) {
  useEffect(() => {
    document.title = `${title} | Perfect Engine`;
  }, [title]);

  return (
    <div className={cn("mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8", className)}>
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          {back ? (
            <Link
              to={back.to}
              className="-ml-1 mb-1 inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground lg:min-h-6"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              {back.label}
            </Link>
          ) : null}
          <h1 className="break-words text-2xl leading-tight">{title}</h1>
          {description ? <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
      </header>
      {children}
    </div>
  );
}
