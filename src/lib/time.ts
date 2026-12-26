import { formatDistanceToNow } from "date-fns";

/**
 * The API sends UTC timestamps, sometimes without a zone suffix. JavaScript
 * reads a zoneless timestamp as local time, which is off by the user's UTC
 * offset, so a missing zone is treated as UTC here.
 */
export function parseServerTime(value: string): Date {
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);
  return new Date(hasZone ? value : `${value}Z`);
}

/** "5 minutes ago", or "Not available" for a missing or unreadable time. */
export function timeAgo(value?: string | null): string {
  if (!value) return "Not available";
  const date = parseServerTime(value);
  return Number.isNaN(date.getTime()) ? "Not available" : formatDistanceToNow(date, { addSuffix: true });
}

/** Full local date and time, for title attributes and detail views. */
export function fullTime(value?: string | null): string {
  if (!value) return "Not available";
  const date = parseServerTime(value);
  return Number.isNaN(date.getTime()) ? "Not available" : date.toLocaleString();
}
