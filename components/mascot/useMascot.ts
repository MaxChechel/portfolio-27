import { useSyncExternalStore } from "react";
import type { MascotEngine } from "./engine";

let current: MascotEngine | null = null;
const listeners = new Set<() => void>();

export function registerMascot(engine: MascotEngine | null) {
  current = engine;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The mounted mascot, or null before it loads. */
export function useMascot() {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}
