import { useSyncExternalStore } from "react";

interface MediaEntry {
  mql: MediaQueryList;
  listeners: Set<() => void>;
}

const entries = new Map<string, MediaEntry>();

const entryFor = (query: string): MediaEntry | undefined => {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
  let entry = entries.get(query);
  if (!entry) {
    const mql = window.matchMedia(query);
    const listeners = new Set<() => void>();
    mql.addEventListener("change", () => {
      for (const listener of listeners) listener();
    });
    entry = { mql, listeners };
    entries.set(query, entry);
  }
  return entry;
};

/**
 * Subscribes to a CSS media query through one shared `MediaQueryList` per distinct query string,
 * capping the entire app at a handful of native `matchMedia` listeners instead of one per card,
 * bead, or tooltip.
 */
export const useMediaMatch = (query: string): boolean =>
  useSyncExternalStore(
    (onChange) => {
      const entry = entryFor(query);
      if (!entry) return () => {};
      entry.listeners.add(onChange);
      return () => {
        entry.listeners.delete(onChange);
      };
    },
    () => entryFor(query)?.mql.matches ?? false,
    () => false,
  );
