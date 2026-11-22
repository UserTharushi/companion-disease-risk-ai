import { create } from "zustand";
import { uid } from "./cart";

/**
 * Boarding places the owner has saved (the heart on Pet Boarding cards).
 * Kept on this device per signed-in account, like the shop wishlist; saved
 * places come first under "Recommended".
 */
const key = () => `companion_ai_saved_places_${uid()}`;

function load(): string[] {
  try {
    const raw = localStorage.getItem(key());
    const ids = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function save(ids: string[]) {
  try { localStorage.setItem(key(), JSON.stringify(ids)); } catch { /* storage full or blocked */ }
}

export const useSavedPlaces = create<{ ids: string[]; reload: () => void; toggle: (placeId: string) => boolean }>((set, get) => ({
  ids: load(),
  /** Re-read for the account now signed in (the store outlives a sign-out / sign-in). */
  reload: () => set({ ids: load() }),
  /** Returns true when the place is now saved. */
  toggle: (placeId) => {
    const saved = get().ids.includes(placeId);
    const ids = saved ? get().ids.filter((x) => x !== placeId) : [placeId, ...get().ids];
    save(ids);
    set({ ids });
    return !saved;
  },
}));
