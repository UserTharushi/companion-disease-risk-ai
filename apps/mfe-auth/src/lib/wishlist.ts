import { create } from "zustand";
import { uid } from "./cart";

/**
 * The owner's saved products (the heart on shop cards and the product page).
 * Kept on this device per signed-in account, like the cart.
 */
const key = () => `companion_ai_wishlist_${uid()}`;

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

type WishlistState = {
  ids: string[];
  reload: () => void;
  toggle: (productId: string) => boolean;
  has: (productId: string) => boolean;
};

export const useWishlist = create<WishlistState>((set, get) => ({
  ids: load(),
  reload: () => set({ ids: load() }),
  /** Returns true when the product is now saved. */
  toggle: (productId) => {
    const saved = get().ids.includes(productId);
    const ids = saved ? get().ids.filter((x) => x !== productId) : [productId, ...get().ids];
    save(ids);
    set({ ids });
    return !saved;
  },
  has: (productId) => get().ids.includes(productId),
}));
