import { useEffect, useState } from "react";
import { create } from "zustand";
import { useNavigate } from "react-router-dom";
import { productName, formatLKR, type ShopProduct } from "../../lib/shop-api";
import {
  Bone, Cat, Check, Clock, Dog, FileImage, Heart, LayoutGrid, Loader2, Luggage, Minus, Package, Plus, Ribbon, ShoppingBag, ShoppingCart, Sofa, SprayCan, Star, Truck, Utensils, Volleyball, Wallet, X, type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { MAX_PER_ITEM, useCart } from "../../lib/cart";
import { useWishlist } from "../../lib/wishlist";
import { t, useLanguageStore } from "../../lib/language";
import { resizeImageFile } from "../../lib/image";
import type { OrderStatus, ShopCategory, ShopOrder } from "../../lib/shop-api";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";

export function useShopTr() {
  const language = useLanguageStore((s) => s.language);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  return { language, locale, tr: (key: string) => t(language, key) };
}

export const CATEGORY_ICONS: Record<ShopCategory, LucideIcon> = {
  food: Utensils,
  treats: Bone,
  accessories: Ribbon,
  grooming: SprayCan,
  toys: Volleyball,
  beds: Sofa,
  travel: Luggage,
};

export const STATUS_TONE: Record<OrderStatus, string> = {
  awaiting_payment: "bg-[#fde9c8] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg",
  payment_submitted: "bg-[#dcebfa] text-[#1d6fb0] dark:bg-info/15 dark:text-info-fg",
  paid: "bg-[#dff4ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg",
  packed: "bg-[#ece8fe] text-[#6c4fd6] dark:bg-primary/15 dark:text-primary",
  shipped: "bg-[#ece8fe] text-[#6c4fd6] dark:bg-primary/15 dark:text-primary",
  delivered: "bg-[#dff4ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg",
  cancelled: "bg-danger-light text-danger-fg",
};

export const STATUS_ICON: Record<OrderStatus, LucideIcon> = {
  awaiting_payment: Clock,
  payment_submitted: FileImage,
  paid: Check,
  packed: Package,
  shipped: Truck,
  delivered: Truck,
  cancelled: X,
};

/** Order status pill: a dot by default, or the status icon (admin orders table). */
export function StatusPill({ status, className, withIcon }: { status: OrderStatus; className?: string; withIcon?: boolean }) {
  const { tr } = useShopTr();
  const Icon = STATUS_ICON[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", STATUS_TONE[status], className)}>
      {withIcon
        ? <Icon aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.25} />
        : <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />}
      {tr(`shSt_${status}`)}
    </span>
  );
}

/** Product photo, or the category's icon on a tint when there is none. */
export function ProductImage({ src, category, alt, className }: { src?: string; category: ShopCategory; alt: string; className?: string }) {
  const Icon = CATEGORY_ICONS[category] ?? ShoppingBag;
  return src
    ? <img src={src} alt={alt} className={cn("object-cover", className)} />
    : <span className={cn("flex items-center justify-center bg-primary/[0.07] text-primary/60", className)}><Icon className="h-1/3 w-1/3" strokeWidth={1.6} /></span>;
}

export function QtyStepper({ value, onChange, max, size = "md" }: { value: number; onChange: (n: number) => void; max: number; size?: "sm" | "md" | "lg" }) {
  const { tr } = useShopTr();
  const btn = cn("flex items-center justify-center rounded-full text-primary transition-colors hover:bg-primary/10 disabled:opacity-40", size === "sm" ? "h-8 w-8" : size === "lg" ? "h-10 w-10" : "h-9 w-9");
  return (
    <span className={cn("inline-flex items-center border border-border bg-surface", size === "lg" ? "h-12 justify-between gap-3 rounded-xl px-1 sm:w-[136px]" : "rounded-full")}>
      <button type="button" className={btn} aria-label={tr("shLess")} disabled={value <= 1} onClick={() => onChange(value - 1)}><Minus className="h-4 w-4" /></button>
      <span className="min-w-[2ch] text-center text-sm font-semibold tabular-nums text-accent" aria-live="polite">{value}</span>
      <button type="button" className={btn} aria-label={tr("shMore")} disabled={value >= max} onClick={() => onChange(value + 1)}><Plus className="h-4 w-4" /></button>
    </span>
  );
}

const STEPS: Array<{ key: string; icon: LucideIcon; reached: OrderStatus[] }> = [
  { key: "shStepOrdered", icon: ShoppingBag, reached: ["awaiting_payment", "payment_submitted", "paid", "packed", "shipped", "delivered"] },
  { key: "shStepPaid", icon: Wallet, reached: ["paid", "packed", "shipped", "delivered"] },
  { key: "shStepPacked", icon: Package, reached: ["packed", "shipped", "delivered"] },
  { key: "shStepShipped", icon: Truck, reached: ["shipped", "delivered"] },
  { key: "shStepDelivered", icon: Check, reached: ["delivered"] },
];

/** Ordered → Paid → Packed → On the way → Delivered. */
export function OrderProgress({ status }: { status: OrderStatus }) {
  const { tr } = useShopTr();
  if (status === "cancelled") return null;
  return (
    <ol className="flex items-start">
      {STEPS.map((step, i) => {
        const done = step.reached.includes(status);
        const current = done && !STEPS[i + 1]?.reached.includes(status);
        return (
          <li key={step.key} className="flex min-w-0 flex-1 flex-col items-center text-center">
            <span className="flex w-full items-center">
              <span className={cn("h-0.5 flex-1", i === 0 ? "invisible" : done ? "bg-primary" : "bg-border")} />
              <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", done ? "bg-primary text-primary-fg" : "bg-surface-secondary text-accent-faint", current && "ring-4 ring-primary/20")}>
                <step.icon className="h-4 w-4" />
              </span>
              <span className={cn("h-0.5 flex-1", i === STEPS.length - 1 ? "invisible" : STEPS[i + 1].reached.includes(status) ? "bg-primary" : "bg-border")} />
            </span>
            <span className={cn("mt-1.5 px-0.5 text-xs leading-tight", done ? "font-semibold text-accent" : "text-accent-faint")}>{tr(step.key)}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Where to send the money — shown after ordering and again from an order. */
export function BankDetails({ settings, order }: {
  settings: { bankName: string; accountName: string; accountNumber: string; branch: string; paymentDays: number };
  order: Pick<ShopOrder, "orderNumber" | "total">;
}) {
  const { tr, language } = useShopTr();
  const rows: Array<[string, string]> = [
    [tr("shBank"), settings.bankName],
    [tr("shAccountName"), settings.accountName],
    [tr("shAccountNumber"), settings.accountNumber],
    ...(settings.branch ? [[tr("shBranch"), settings.branch] as [string, string]] : []),
  ];
  const amount = `LKR ${Math.round(order.total).toLocaleString(language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-LK")}`;
  return (
    <div className="space-y-3 text-sm">
      <p className="text-accent">{tr("shPayInto").replace("{amount}", amount)}</p>
      <dl className="divide-y divide-border rounded-xl border border-border bg-surface-secondary/50">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <dt className="text-accent-subtle">{label}</dt>
            <dd className="text-right font-semibold tabular-nums text-accent">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="rounded-xl bg-primary/[0.07] px-4 py-2.5 text-[13px] text-[#0e4c5f] dark:text-accent">{tr("shUseRef").replace("{order}", order.orderNumber)}</p>
      <p className="flex items-start gap-2 text-xs text-accent-subtle"><Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />{tr("shPayWithin").replace("{days}", String(settings.paymentDays))}</p>
    </div>
  );
}

/** Pick (or take) a photo of the deposit slip and send it. */
export function SlipDialog({ open, order, onClose, onSend }: {
  open: boolean;
  order: ShopOrder | null;
  onClose: () => void;
  onSend: (slip: string, reference: string) => Promise<void>;
}) {
  const { tr } = useShopTr();
  const [slip, setSlip] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => { if (busy) return; setSlip(null); setReference(""); setError(null); onClose(); };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{tr("shUploadSlip")}</DialogTitle>
          <DialogDescription>{order ? tr("shOrderNo").replace("{order}", order.orderNumber) : null}</DialogDescription>
        </DialogHeader>
        <div className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="shop-slip">{tr("shSlipPhoto")}</Label>
            {slip ? (
              <div className="relative overflow-hidden rounded-xl border border-border">
                <img src={slip} alt={tr("shSlipPhoto")} className="max-h-64 w-full object-contain bg-surface-secondary" />
                <button type="button" aria-label={tr("removeImage")} onClick={() => setSlip(null)} className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-surface/90 text-danger-fg shadow"><X className="h-4 w-4" /></button>
              </div>
            ) : (
              <label htmlFor="shop-slip" className="flex h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border-strong bg-surface-secondary/50 text-sm text-accent-subtle hover:border-primary hover:text-primary">
                <FileImage className="h-6 w-6" />{tr("vcslCertAttach")}
              </label>
            )}
            <input
              id="shop-slip"
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                try { setSlip(await resizeImageFile(file, 1600, 0.82)); setError(null); } catch { setError(tr("vcslCertUnreadable")); }
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="shop-ref">{tr("shReference")}</Label>
            <Input id="shop-ref" value={reference} maxLength={80} onChange={(e) => setReference(e.target.value)} placeholder={order?.orderNumber} />
          </div>
          {error ? <p className="text-sm text-danger-fg">{error}</p> : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="secondary" className="h-11 flex-1 rounded-full" onClick={close} disabled={busy}>{tr("cancel")}</Button>
            <Button
              className="h-11 flex-1 rounded-full"
              disabled={!slip || busy}
              onClick={async () => {
                if (!slip) return;
                setBusy(true);
                try { await onSend(slip, reference.trim()); setSlip(null); setReference(""); onClose(); } catch (err) { setError(err instanceof Error ? err.message : tr("actionFailed")); } finally { setBusy(false); }
              }}
            >
              {busy && <Loader2 className="animate-spin" />}{tr("shSend")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** The cart, always in reach — above the phone's tab bar. */
export function FloatingCartButton({ count, onClick }: { count: number; onClick: () => void }) {
  const { tr } = useShopTr();
  if (count < 1) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] right-4 z-30 inline-flex lg:hidden h-12 items-center gap-2 rounded-full bg-primary pl-4 pr-5 text-sm font-semibold text-primary-fg shadow-lg shadow-primary/30 transition-transform hover:scale-[1.03] lg:bottom-8 lg:right-8"
    >
      <ShoppingCart className="h-5 w-5" />{tr("shCart")}
      <span key={count} className="flex h-6 min-w-[1.5rem] animate-bump items-center justify-center rounded-full bg-white/25 px-1.5 text-xs tabular-nums">{count}</span>
    </button>
  );
}

/**
 * The shop's category tiles. Food is split into dog food and cat food (the
 * design's first two tiles); every other tile is one product category.
 * Medicines and supplements are deliberately not here (see shop.models.ts).
 */
export type ShopTile = "all" | "dogFood" | "catFood" | Exclude<ShopCategory, "food">;
/** `circle`: the tile's soft disc; `ink`: the icon colour (both from the design PNG). */
export const SHOP_TILES: Array<{ key: ShopTile; icon: LucideIcon; circle: string; ink: string }> = [
  { key: "all", icon: LayoutGrid, circle: "", ink: "" },
  { key: "dogFood", icon: Dog, circle: "bg-[#fdebd8]", ink: "text-[#d9822b]" },
  { key: "catFood", icon: Cat, circle: "bg-[#d8f0e7]", ink: "text-[#1f8a70]" },
  { key: "treats", icon: Bone, circle: "bg-[#fde3e7]", ink: "text-[#d9485f]" },
  { key: "accessories", icon: Ribbon, circle: "bg-[#dcebfb]", ink: "text-[#2f73c9]" },
  { key: "grooming", icon: SprayCan, circle: "bg-[#e1ecfb]", ink: "text-[#3b6fd6]" },
  { key: "toys", icon: Volleyball, circle: "bg-[#fde0e3]", ink: "text-[#d93f55]" },
  { key: "beds", icon: Sofa, circle: "bg-[#fde9d6]", ink: "text-[#e07b24]" },
  { key: "travel", icon: Luggage, circle: "bg-[#e9e5fd]", ink: "text-[#6c55d6]" },
];
export const tileLabelKey = (tile: ShopTile) => (tile === "all" ? "shCatAll" : `shCat_${tile}`);
export function tileMatches(tile: ShopTile, p: ShopProduct) {
  if (tile === "all") return true;
  if (tile === "dogFood") return p.category === "food" && p.species !== "cat";
  if (tile === "catFood") return p.category === "food" && p.species !== "dog";
  return p.category === tile;
}
/** The tile a product sits under, for its card badge. */
export function tileOf(p: ShopProduct): ShopTile {
  if (p.category !== "food") return p.category;
  return p.species === "cat" ? "catFood" : "dogFood";
}

/** "Dog food" / "Treats" chip: the tile's icon on its tint, then the name. */
export function CategoryBadge({ product, className }: { product: ShopProduct; className?: string }) {
  const { tr } = useShopTr();
  const tile = SHOP_TILES.find((t) => t.key === tileOf(product))!;
  // Food for every pet is just "Food".
  const label = product.category === "food" && product.species === "all" ? tr("shCat_food") : tr(tileLabelKey(tile.key));
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-lg py-0.5 pl-0.5 pr-2 text-[13px] font-medium text-[#0e3b43] dark:text-accent-muted", className)}>
      <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-md dark:bg-primary/15 dark:text-primary", tile.circle, tile.ink)}><tile.icon className="h-3.5 w-3.5" strokeWidth={2.2} /></span>
      <span className="truncate">{label}</span>
    </span>
  );
}

/** Five stars filled to the rating. */
export function Stars({ value, size = "sm" }: { value: number; size?: "sm" | "md" }) {
  const box = size === "md" ? "h-5 w-5" : "h-4 w-4";
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, value - i + 1));
        return (
          <span key={i} className={cn("relative inline-block", box)}>
            <Star className={cn("absolute inset-0 text-[#d9dee3] dark:text-border-strong", box)} fill="currentColor" strokeWidth={0} />
            <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <Star className={cn("text-[#f5a524]", box)} fill="currentColor" strokeWidth={0} />
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** "★ 4.8 (120)" under a product. Nothing until the product has a review. */
export function RatingLine({ product, className }: { product: Pick<ShopProduct, "ratingAvg" | "ratingCount">; className?: string }) {
  const { tr } = useShopTr();
  if (!product.ratingCount || product.ratingAvg === undefined) return null;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[13px] text-accent-subtle", className)} aria-label={tr("shRatingAria").replace("{rating}", product.ratingAvg.toFixed(1)).replace("{n}", String(product.ratingCount))}>
      <Star className="h-4 w-4 text-[#f5a524]" fill="currentColor" strokeWidth={0} />
      {product.ratingAvg.toFixed(1)} <span>({product.ratingCount})</span>
    </span>
  );
}

/** Heart that saves a product to the owner's wishlist. */
export function WishlistButton({ productId, className }: { productId: string; className?: string }) {
  const { tr } = useShopTr();
  const saved = useWishlist((s) => s.ids.includes(productId));
  const toggle = useWishlist((s) => s.toggle);
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={tr(saved ? "shUnsave" : "shSave")}
      onClick={(e) => { e.stopPropagation(); toggle(productId); }}
      className={cn("flex h-9 w-9 items-center justify-center rounded-full text-[#156b55] transition-colors hover:bg-primary/10 dark:text-primary", className)}
    >
      <Heart className={cn("h-5 w-5", saved && "fill-current")} strokeWidth={1.9} />
    </button>
  );
}

/**
 * Add one to the cart straight from a product card, with a toast that leads
 * to the cart. Returns null when nothing more can be added.
 */
/**
 * "Added to cart" is shown in a panel next to the cart (top right on a
 * computer, above the tab bar on a phone) with the product, quantity and
 * View cart / Keep shopping — a small toast in the corner was easy to miss.
 */
type CartFlash = { product: ShopProduct; qty: number; at: number } | null;
export const useCartFlash = create<{ flash: CartFlash; show: (product: ShopProduct, qty: number) => void; hide: () => void }>((set) => ({
  flash: null,
  show: (product, qty) => set({ flash: { product, qty, at: Date.now() } }),
  hide: () => set({ flash: null }),
}));

export function useQuickAdd() {
  const { lines, add } = useCart();
  const show = useCartFlash((st) => st.show);
  return (p: ShopProduct) => {
    const inCart = lines.find((l) => l.productId === p.id)?.qty ?? 0;
    const room = Math.min(MAX_PER_ITEM, p.stock) - inCart;
    if (room < 1) return null;
    return () => {
      add(p.id, 1, p.stock);
      show(p, inCart + 1);
    };
  };
}

/** The "Added to cart" panel. Mounted once per shop page. */
export function CartAddedPanel({ cartCount }: { cartCount: number }) {
  const { tr, language } = useShopTr();
  const navigate = useNavigate();
  const { flash, hide } = useCartFlash();
  const [hovered, setHovered] = useState(false);
  useEffect(() => {
    if (!flash || hovered) return;
    const id = window.setTimeout(hide, 6000);
    return () => window.clearTimeout(id);
  }, [flash, hovered, hide]);
  useEffect(() => () => hide(), [hide]);
  if (!flash) return null;
  const p = flash.product;
  return (
    <div
      key={flash.at}
      role="status"
      aria-live="polite"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        "fixed z-50 animate-slide-up rounded-3xl border border-[#d9eee6] bg-surface p-4 shadow-[0_12px_40px_rgba(14,59,67,0.22)] dark:border-border",
        "inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] lg:inset-x-auto lg:bottom-auto lg:right-6 lg:top-20 lg:w-[380px]",
      )}
    >
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-success text-white"><Check className="h-[18px] w-[18px]" strokeWidth={3} /></span>
        <p className="min-w-0 flex-1 text-[15px] font-bold text-[#0e3b43] dark:text-accent">{tr("shAddedToast")}</p>
        <button type="button" onClick={hide} aria-label={tr("supClose")} className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-accent-subtle hover:bg-surface-secondary"><X className="h-5 w-5" /></button>
      </div>
      <div className="mt-3 flex items-center gap-3 rounded-2xl bg-[#f4faf8] p-2.5 dark:bg-surface-secondary">
        <span className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-white">
          <ProductImage src={p.thumbnail} category={p.category} alt="" className="h-full w-full object-contain" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[14px] font-semibold leading-snug text-accent">{productName(p, language)}</p>
          <p className="mt-0.5 text-[13px] text-accent-subtle">{tr("shQtyInCart").replace("{n}", String(flash.qty))} · <span className="font-semibold text-[#156b55] dark:text-primary">{formatLKR(p.price * flash.qty, language)}</span></p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <Button variant="outline" className="h-auto min-h-12 whitespace-normal rounded-full border-2 border-[#156b55] px-3 py-2 text-center text-[14px] font-semibold leading-tight text-[#156b55] hover:bg-primary/5 dark:border-primary dark:text-primary" onClick={hide}>{tr("shContinueShopping")}</Button>
        <Button className="h-auto min-h-12 whitespace-normal rounded-full bg-[#156b55] px-3 py-2 text-center text-[14px] font-semibold leading-tight hover:bg-[#0f5545] dark:bg-primary" onClick={() => { hide(); navigate("/pets/shop/checkout"); }}>
          <ShoppingCart className="h-[18px] w-[18px] shrink-0" />{tr("shViewCart")}
          <span className="rounded-full bg-white/25 px-1.5 text-xs tabular-nums">{cartCount}</span>
        </Button>
      </div>
    </div>
  );
}


const NEW_DAYS = 14;

/**
 * A product in the two-column phone grid (Pet Shop phone design): a badge
 * (featured / new / only n left — all from the product's own data) and the
 * heart on top, the photo beside the name, size, rating and price, then Add to
 * cart across the card (or − n + once it is in the cart).
 */
export function PhoneProductCard({ product: p, onOpen, onAdd }: { product: ShopProduct; onOpen: () => void; onAdd: (() => void) | null }) {
  const { tr, language } = useShopTr();
  const out = p.stock < 1;
  const name = productName(p, language);
  const { lines, setQty } = useCart();
  const qty = lines.find((l) => l.productId === p.id)?.qty ?? 0;
  const isNew = p.createdAt ? Date.now() - new Date(p.createdAt).getTime() < NEW_DAYS * 86_400_000 : false;
  const badge = out ? null
    : p.featured ? { cls: "bg-[#156b55] text-white dark:bg-primary", icon: true, label: tr("shFeatured") }
    : p.stock <= 5 ? { cls: "bg-warning-light text-warning-fg", icon: false, label: tr("shOnlyLeft").replace("{n}", String(p.stock)) }
    : isNew ? { cls: "bg-[#dff4ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg", icon: false, label: tr("phNew") }
    : null;
  const sub = [p.brand, p.size].filter(Boolean).join(" · ");
  return (
    <li className="flex min-w-0 flex-col rounded-2xl border border-[#e3efea] bg-surface p-2 shadow-[0_2px_10px_rgba(14,59,67,0.05)] dark:border-border">
      <div className="relative">
        <button type="button" onClick={onOpen} className="block h-[96px] w-full overflow-hidden rounded-xl bg-white" aria-label={name}>
          <ProductImage src={p.thumbnail} category={p.category} alt="" className="h-full w-full object-contain" />
          {out && <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/45 px-1 text-center text-xs font-semibold text-white">{tr("shOutOfStock")}</span>}
        </button>
        {badge ? (
          <span className={cn("absolute left-1 top-1 inline-flex max-w-[70%] items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold", badge.cls)}>
            {badge.icon && <Star className="h-3 w-3 shrink-0 fill-current" />}<span className="truncate">{badge.label}</span>
          </span>
        ) : null}
        <WishlistButton productId={p.id} className="absolute right-1 top-1 h-7 w-7 bg-white/85 dark:bg-surface/80 [&>svg]:h-4 [&>svg]:w-4" />
      </div>
      <button type="button" onClick={onOpen} className="mt-1.5 flex min-w-0 flex-1 flex-col text-left">
        <span className="line-clamp-2 text-[13px] font-semibold leading-snug text-[#0e3b43] [overflow-wrap:anywhere] dark:text-accent">{name}</span>
        {sub ? <span className="mt-0.5 truncate text-xs text-accent-subtle">{sub}</span> : null}
        <span className="mt-auto flex flex-wrap items-center justify-between gap-x-1.5 pt-1">
          <span className="text-[14px] font-bold text-[#156b55] dark:text-primary">{formatLKR(p.price, language)}</span>
          {p.ratingCount && p.ratingAvg !== undefined ? (
            <span className="inline-flex items-center gap-0.5 text-xs text-accent-subtle"><Star className="h-3.5 w-3.5 text-[#f5a524]" fill="currentColor" strokeWidth={0} />{p.ratingAvg.toFixed(1)}</span>
          ) : null}
        </span>
      </button>
      {qty > 0 && !out ? (
        <div className="mt-1.5 flex h-8 w-full items-center justify-between rounded-full border border-success/40 bg-success-light">
          <button type="button" aria-label={tr("shLess")} onClick={() => setQty(p.id, qty - 1)} className="flex h-7 w-8 items-center justify-center rounded-full text-success-fg"><Minus className="h-4 w-4" /></button>
          <span className="flex items-center gap-1 text-[13px] font-semibold tabular-nums text-success-fg"><Check className="h-4 w-4" strokeWidth={3} />{qty}</span>
          <button type="button" aria-label={tr("shMore")} disabled={!onAdd} onClick={onAdd ?? undefined} className="flex h-7 w-8 items-center justify-center rounded-full text-success-fg disabled:opacity-40"><Plus className="h-4 w-4" /></button>
        </div>
      ) : (
        <Button variant="secondary" className="mt-1.5 h-auto min-h-8 w-full whitespace-normal rounded-full px-2 py-1 text-[12.5px] font-semibold leading-tight" disabled={!onAdd} onClick={onAdd ?? undefined}>
          <ShoppingCart className="h-3.5 w-3.5" />{out ? tr("shOutOfStock") : onAdd ? tr("shAddToCart") : tr("shMaxInCart")}
        </Button>
      )}
    </li>
  );
}

/** A product in a grid (shop design card): category and heart, photo, name, size, price, rating, Add to cart. */
export function ProductCard({ product: p, onOpen, onAdd, compact, className }: {
  product: ShopProduct;
  className?: string;
  onOpen: () => void;
  /** Adds one to the cart; null when it can't (out of stock or the cart already holds the most allowed). */
  onAdd: (() => void) | null;
  /** Smaller card for the "Similar products" row: no category chip. */
  compact?: boolean;
}) {
  const { tr, language } = useShopTr();
  const out = p.stock < 1;
  const name = productName(p, language);
  // Once it is in the cart the card says so, with − / + to change how many.
  const { lines, setQty } = useCart();
  const qty = lines.find((l) => l.productId === p.id)?.qty ?? 0;
  return (
    <li className={cn("group relative flex h-full flex-col rounded-[18px] border border-[#edf2f0] bg-white shadow-[0_4px_16px_rgba(14,59,67,0.06)] transition-all hover:-translate-y-0.5 hover:shadow-md dark:border-border dark:bg-surface", compact ? "p-3" : "p-3.5", className)}>
      {/* "SathSuwā Pet Shop Dashboard DUI.png": heart over the photo, name, rating, price, round Add to Cart. */}
      <div className="absolute right-2 top-2 z-10">
        <WishlistButton productId={p.id} className="shrink-0" />
      </div>
      {/* The upper part opens the product. */}
      <button type="button" onClick={onOpen} className="flex flex-1 flex-col rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <span className={cn("relative block w-full overflow-hidden rounded-xl bg-surface", compact ? "h-[96px]" : "h-[132px] sm:h-[140px]")}>
          <ProductImage src={p.thumbnail} category={p.category} alt={name} className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105" />
          {out && <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/40 text-sm font-semibold text-white">{tr("shOutOfStock")}</span>}
        </span>
        <span className={cn("line-clamp-2 leading-snug text-[#13304a] group-hover:text-primary dark:text-accent", compact ? "mt-2 text-[12.5px] font-semibold" : "mt-3 text-[14px] font-medium")}>{name}</span>
        {!compact && <RatingLine product={p} className="mt-1.5" />}
        <span className={cn("mt-auto pt-2 font-bold text-[#156b55] dark:text-primary", compact ? "text-[14px]" : "text-[17px]")}>{formatLKR(p.price, language)}</span>
        {/* The stock line keeps its space on every card, so cards in a row stay identical. */}
        <span aria-hidden={out || p.stock > 5} className={cn("mt-1 text-xs font-medium text-[#b45309] dark:text-warning-fg", (out || p.stock > 5) && "invisible")}>{tr("shOnlyLeft").replace("{n}", String(Math.max(p.stock, 0)))}</span>
      </button>
      {qty > 0 && !out ? (
        <div className={cn("flex w-full items-center justify-between gap-1 border-2 border-success/40 bg-success-light", compact ? "mt-2 h-8 rounded-[10px]" : "mt-3 h-10 rounded-full")}>
          <button type="button" aria-label={tr("shLess")} onClick={() => setQty(p.id, qty - 1)} className={cn("flex items-center justify-center rounded-[8px] text-success-fg hover:bg-success/15", compact ? "h-7 w-7" : "h-9 w-9")}><Minus className="h-4 w-4" /></button>
          <span className={cn("flex items-center gap-1 font-semibold text-success-fg", compact ? "text-xs" : "text-[13px]")}>
            <Check className="h-4 w-4" strokeWidth={3} /><span className="tabular-nums sm:hidden">{qty}</span><span className="hidden sm:inline">{tr("shInCartN").replace("{n}", String(qty))}</span>
          </span>
          <button type="button" aria-label={tr("shMore")} disabled={!onAdd} onClick={onAdd ?? undefined} className={cn("flex items-center justify-center rounded-[8px] text-success-fg hover:bg-success/15 disabled:opacity-40", compact ? "h-7 w-7" : "h-9 w-9")}><Plus className="h-4 w-4" /></button>
        </div>
      ) : (
        <Button className={cn("w-full bg-[#156b55] font-semibold hover:bg-[#0f5545] dark:bg-primary", compact ? "mt-2 h-auto min-h-8 whitespace-normal rounded-[10px] py-1 text-center text-xs leading-tight" : "mt-3 h-10 rounded-full text-[14px]")} disabled={!onAdd} onClick={onAdd ?? undefined}>
          <ShoppingCart className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />{out ? tr("shOutOfStock") : onAdd ? tr("shAddToCart") : tr("shMaxInCart")}
        </Button>
      )}
    </li>
  );
}
