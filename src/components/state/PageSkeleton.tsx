import { PageContainer } from "@/components/layout/PageContainer";

interface PageSkeletonProps {
  title: string;
  /** What is loading, in plain words, e.g. "Loading projects". */
  description?: string;
  rows?: number;
}

export function PageSkeleton({ title, description = "Loading", rows = 4 }: PageSkeletonProps) {
  return (
    <PageContainer title={title}>
      <p role="status" className="mb-3 text-sm text-muted-foreground">
        {description}...
      </p>
      <div aria-hidden="true" className="divide-y rounded-lg border bg-card">
        {Array.from({ length: rows }).map((_, index) => (
          <div key={index} className="space-y-2 p-4">
            <div className="h-4 w-1/3 rounded-sm bg-muted" />
            <div className="h-3 w-2/3 rounded-sm bg-muted" />
          </div>
        ))}
      </div>
    </PageContainer>
  );
}
