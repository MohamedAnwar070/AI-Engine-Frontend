export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString()} ${count === 1 ? one : many}`;
}

export function formatMs(value?: number | null): string {
  return typeof value === "number" ? `${Math.round(value).toLocaleString()} ms` : "Not available";
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown error";
}
