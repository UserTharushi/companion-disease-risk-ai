import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

/**
 * A piece of page state (a sub-tab, an open conversation…) mirrored into the address bar as `?<param>=`, so a
 * refresh — a phone's drag-down included — reopens the same view instead of the page's default (owner, Dec 3).
 * The default value is left out of the URL. Written with `history.replaceState`, so it adds no history entries
 * and doesn't disturb the router (which only owns `?tab=`).
 */
export function useUrlState<T extends string | null>(param: string, initial: T, allowed?: readonly NonNullable<T>[]): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    if (typeof window === "undefined") return initial;
    const v = new URLSearchParams(window.location.search).get(param);
    if (v === null || v === "") return initial;
    return !allowed || (allowed as readonly string[]).includes(v) ? (v as T) : initial;
  });
  useEffect(() => {
    const url = new URL(window.location.href);
    if (value === initial || value === null) url.searchParams.delete(param);
    else url.searchParams.set(param, value);
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url.href);
  }, [param, value, initial]);
  return [value, setValue];
}
