import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark" | "auto";
export type FontSize = "small" | "medium" | "large";

const THEME_KEY = "perfect_engine_theme";
const FONT_SIZE_KEY = "perfect_engine_font_size";
const FONT_SIZES: Record<FontSize, string> = { small: "14px", medium: "16px", large: "18px" };

const listeners = new Set<() => void>();
const systemDark = () => window.matchMedia("(prefers-color-scheme: dark)");

/** Some browsers block storage, and the page must still open then. */
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function getTheme(): Theme {
  const saved = read(THEME_KEY);
  return saved === "light" || saved === "dark" ? saved : "auto";
}

export function getFontSize(): FontSize {
  const saved = read(FONT_SIZE_KEY);
  return saved === "small" || saved === "large" ? saved : "medium";
}

function resolved(): "light" | "dark" {
  const theme = getTheme();
  return theme === "auto" ? (systemDark().matches ? "dark" : "light") : theme;
}

function apply() {
  document.documentElement.classList.toggle("dark", resolved() === "dark");
  document.documentElement.style.fontSize = FONT_SIZES[getFontSize()];
  listeners.forEach((listener) => listener());
}

export function setTheme(theme: Theme) {
  localStorage.setItem(THEME_KEY, theme);
  apply();
}

export function setFontSize(size: FontSize) {
  localStorage.setItem(FONT_SIZE_KEY, size);
  apply();
}

/** Apply saved appearance before first paint, and follow the system when set to auto. */
export function initAppearance() {
  apply();
  systemDark().addEventListener("change", apply);
}

export function useResolvedTheme(): "light" | "dark" {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, resolved);
}
