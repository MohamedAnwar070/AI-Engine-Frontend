import { type CSSProperties, useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";

/** Follows the visitor's system setting, whatever this browser has saved for the admin app. */
export function useSystemAppearance() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const dark = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => root.classList.toggle("dark", dark.matches);
    root.style.fontSize = "";
    apply();
    dark.addEventListener("change", apply);
    return () => dark.removeEventListener("change", apply);
  }, []);
}

export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title;
  }, [title]);
}

function subscribeToConnection(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

export function useOnline() {
  return useSyncExternalStore(subscribeToConnection, () => navigator.onLine);
}

/**
 * dvh does not shrink for the on-screen keyboard. While the keyboard is open,
 * this returns the part of the page that is really visible.
 */
export function useVisibleArea(): CSSProperties | undefined {
  const [area, setArea] = useState<CSSProperties>();
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      const isZoomed = viewport.scale > 1.01;
      const isKeyboardOpen = !isZoomed && window.innerHeight - viewport.height > 100;
      setArea(isKeyboardOpen ? { height: viewport.height, top: viewport.offsetTop } : undefined);
    };
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);
  return area;
}
