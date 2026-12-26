import type { ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";

import { AsyncState } from "@/components/state/AsyncState";
import { Button } from "@/components/ui/button";

import { errorText } from "./format";

interface QueryRegionProps<T> {
  query: UseQueryResult<T>;
  /** What is loading, in plain words, e.g. "Loading runs". */
  loading: string;
  errorTitle: string;
  errorHint?: string;
  isEmpty?: (data: T) => boolean;
  empty?: ReactNode;
  children: (data: T) => ReactNode;
}

/** Loading, error, empty and loaded states for one query. A failed refresh keeps the last loaded data on screen. */
export function QueryRegion<T>({ query, loading, errorTitle, errorHint, isEmpty, empty, children }: QueryRegionProps<T>) {
  const { data, error, isFetching, refetch } = query;

  if (data === undefined) {
    if (error && !isFetching) {
      return (
        <AsyncState
          title={errorTitle}
          description={
            <>
              {errorHint ? `${errorHint} ` : null}
              <span className="break-words">Reason: {errorText(error)}</span>
            </>
          }
          actionLabel="Retry"
          onAction={() => refetch()}
        />
      );
    }
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {loading}...
      </p>
    );
  }

  return (
    <>
      {error ? (
        <div role="alert" className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="text-destructive">Could not refresh. Showing what loaded last.</span>
          <Button size="sm" variant="outline" disabled={isFetching} onClick={() => refetch()}>
            {isFetching ? "Retrying..." : "Retry"}
          </Button>
        </div>
      ) : null}
      {isEmpty?.(data) ? empty : children(data)}
    </>
  );
}
