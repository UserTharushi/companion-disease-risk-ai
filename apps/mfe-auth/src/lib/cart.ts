import { create } from "zustand";
import { getAccessToken } from "./session";

/**
 * The owner's shop cart. Kept on this device per signed-in account (the uid
 * from the token), so a second person signing in on the same phone doesn't
 * see someone else's cart. Prices are not stored here — the server works out
 * the total from current prices when the order is placed.
 */
export type CartLine = { productId: string; qty: number };

export function uid(): string {
  try {
    const token = getAccessToken();
    if (!token) return "guest";
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return String(payload.uid || "guest");
  } catch {
    return "guest";
  }
}

const key = () => `companion_ai_cart_${uid()}`;

function load(): CartLine[] {
  try {
    const raw = localStorage.getItem(key());
    const lines = raw ? (JSON.parse(raw) as CartLine[]) : [];
    return Array.isArray(lines) ? lines.filter((l) => typeof l.productId === "string" && l.qty > 0) : [];
  } catch {
    return [];
  }
}

function save(lines: CartLine[]) {
  try { localStorage.setItem(key(), JSON.stringify(lines)); } catch { /* storage full or blocked */ }
}

type CartState = {
  lines: CartLine[];
  reload: () => void;
  add: (productId: string, qty?: number, max?: number) => void;
  setQty: (productId: string, qty: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
};

export const MAX_PER_ITEM = 20;

export const useCart = create<CartState>((set, get) => {
  const commit = (lines: CartLine[]) => { save(lines); set({ lines }); };
  return {
    lines: load(),
    reload: () => set({ lines: load() }),
    add: (productId, qty = 1, max = MAX_PER_ITEM) => {
      const lines = [...get().lines];
      const line = lines.find((l) => l.productId === productId);
      const cap = Math.min(MAX_PER_ITEM, max);
      if (line) line.qty = Math.min(cap, line.qty + qty);
      else lines.push({ productId, qty: Math.min(cap, qty) });
      commit(lines.map((l) => ({ ...l })));
    },
    setQty: (productId, qty) => commit(get().lines.map((l) => (l.productId === productId ? { ...l, qty: Math.max(1, Math.min(MAX_PER_ITEM, qty)) } : l))),
    remove: (productId) => commit(get().lines.filter((l) => l.productId !== productId)),
    clear: () => commit([]),
  };
});
