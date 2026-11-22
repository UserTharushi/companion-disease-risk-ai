import { useSyncExternalStore } from "react";

/**
 * True below the `lg` breakpoint (phones and small tablets), where pages use
 * their phone designs. Rendering one layout instead of hiding the other with
 * CSS keeps dialogs, inputs and booking state from being mounted twice.
 */
const QUERY = "(max-width: 1023.98px)";

function subscribe(onChange: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => undefined;
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

const snapshot = () => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia(QUERY).matches : false);

export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => false);
}
