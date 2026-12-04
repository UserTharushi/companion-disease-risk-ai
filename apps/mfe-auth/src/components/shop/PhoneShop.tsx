import { ArrowRight, Cat, Check, ChevronRight, Dog, Heart, MessageCircleMore, Package, PawPrint, ShoppingCart, Sparkles, Star } from "lucide-react";
import { cn } from "../../lib/utils";
import { useCart } from "../../lib/cart";
import { formatLKR, productName, type ShopProduct } from "../../lib/shop-api";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { ProductImage, SHOP_TILES, WishlistButton, tileLabelKey, useShopTr, type ShopTile } from "./ShopUI";
import shopHeroArt from "../../assets/images/shop-hero-ff.webp";
import { PhoneArtHero } from "../ui/phone-art-hero";

/**
 * Phone Pet Shop pieces ("SathSuwā Pet Shop App.png"): the hero card cut from
 * the design, category tiles, the large and compact product cards, the filter
 * sheet and the floating Chat with AI / Cart button.
 */

/**
 * Phone shop hero: the same full-width panel as the other owner pages (art under the floating header), drawn from
 * "Modern Green Pet Shop App Interface nn.png" — dog, cat, food jar, ball and green bowl — with "Pet Shop", its line
 * and Shop Happy set live on the left.
 */
export function ShopHero({ onShop }: { onShop: () => void }) {
  // "Pastel Pet Shop App Interface.png": the food, dog, cat, bowl and ball — now a full-width hero like My Pets (the
  // card's rim removed and its sky carried up under the floating header); words and Shop Happy set live on the left.
  const { tr } = useShopTr();
  return (
    <PhoneArtHero
      art={shopHeroArt}
      icon={null}
      height={52.98}
      clear={61}
      clearAlways
      natural
      localTitleClass="text-[13px]/[1.3]"
      stroke={false}
      title={tr("psTitle")}
      subtitle={tr("psSub")}
      titleClass="text-[min(6vw,24px)]/[1.12]"
      footer={
        <button type="button" onClick={onShop} className="mt-2.5 inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full bg-[#156b55] px-3.5 py-1.5 text-left text-[12.5px]/[1.25] font-semibold text-white shadow-[0_6px_14px_rgba(21,107,85,0.28)] active:scale-[0.98] dark:bg-primary dark:text-primary-fg">
          <span className="min-w-0">{tr("psShopHappy")}</span><ArrowRight className="h-3.5 w-3.5 shrink-0" />
        </button>
      }
    />
  );
}

/** Category tiles: five fill the row as drawn (the rest scroll), glyph over label. */
export function ShopTiles({ value, onChange, counts }: { value: ShopTile; onChange: (t: ShopTile) => void; counts?: Partial<Record<ShopTile, number>> }) {
  const { tr, language } = useShopTr();
  const en = language === "en";
  return (
    // As drawn: each category is a rounded box (icon over its name); the chosen one is a solid green box.
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1.5 pt-0.5 [scrollbar-width:none]">
      {SHOP_TILES.map(({ key, icon: Icon, circle, ink }) => {
        const active = value === key;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(key)}
            className={cn("relative flex shrink-0 flex-col items-center justify-center gap-1.5 rounded-[18px] px-1 py-2 text-center transition-colors",
              "w-[calc((100vw-32px-32px)/4.4)]",
              active ? "bg-[#156b55] text-white shadow-[0_6px_14px_rgba(21,107,85,0.30)] dark:bg-primary dark:text-primary-fg" : "bg-surface shadow-[0_3px_12px_rgba(14,59,67,0.07)] dark:border dark:border-border")}
          >
            <span className={cn("flex h-[min(10.4vw,42px)] w-[min(10.4vw,42px)] items-center justify-center rounded-full", active ? "bg-white/15 text-white" : cn(circle || "bg-[#e3f4ec]", ink || "text-[#156b55]", "dark:bg-primary/15 dark:text-primary"))}>
              <Icon strokeWidth={2.1} className="h-[52%] w-[52%]" />
            </span>
            {counts ? <span className={cn("absolute right-1.5 top-1.5 min-w-[18px] rounded-full px-1 text-[10.5px] font-semibold leading-[16px] tabular-nums", active ? "bg-white/20 text-white" : "bg-[#eef5f2] text-[#3a5468] dark:bg-surface-secondary dark:text-accent-subtle")}>{counts[key] ?? 0}</span> : null}
            <span className={cn("line-clamp-2 w-full leading-tight", active ? "font-semibold" : "font-medium text-[#13304a] dark:text-accent", en ? "text-[11px] capitalize" : "text-[11px]")}>{tr(tileLabelKey(key))}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Product card (design): photo with an outline heart, two-line name, green price, then a full-width Add to Cart —
 *  or, once in the cart, its quantity and View cart. */
export function ShopBigCard({ product: p, onOpen, onAdd }: { product: ShopProduct; onOpen: () => void; onAdd: (() => void) | null }) {
  const { tr, language } = useShopTr();
  const out = p.stock < 1;
  const name = productName(p, language);
  return (
    <li className="relative flex min-w-0 flex-col rounded-[20px] bg-surface p-[min(3vw,12px)] shadow-[0_6px_20px_rgba(14,59,67,0.07)] dark:border dark:border-border">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 flex-col text-left" aria-label={name}>
        <span className="relative block aspect-[1/0.82] w-full overflow-hidden rounded-[14px] px-5 py-1">
          <ProductImage src={p.thumbnail} category={p.category} alt="" className="h-full w-full object-contain" />
          {out && <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/45 px-1 text-center text-xs font-semibold text-white">{tr("shOutOfStock")}</span>}
        </span>
        <span className="mt-2 line-clamp-2 text-[12.5px]/[1.3] font-medium text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">{name}</span>
        <span className="mt-0.5 truncate text-[14.5px] font-bold tabular-nums text-[#13304a] dark:text-accent">{formatLKR(p.price, language)}</span>
        {p.ratingCount && p.ratingAvg !== undefined ? (
          <span className="mt-0.5 flex min-w-0 items-center gap-1 text-[11.5px] text-[#3a5468] dark:text-accent-muted">
            <Star aria-hidden="true" className="h-3.5 w-3.5 shrink-0 fill-star text-star" /><span className="font-semibold text-[#13304a] dark:text-accent">{p.ratingAvg.toFixed(1)}</span>
            <span className="truncate">{tr(p.ratingCount === 1 ? "pdReviewCount1" : "pdReviewCountN").replace("{n}", String(p.ratingCount))}</span>
          </span>
        ) : null}
      </button>
      <WishlistButton productId={p.id} className="absolute right-1.5 top-1.5 h-9 w-9 !bg-transparent !shadow-none [&>svg]:h-[22px] [&>svg]:w-[22px] [&>svg]:text-[#156b55] dark:[&>svg]:text-primary" />
      <button type="button" disabled={!onAdd} onClick={onAdd ?? undefined} className="mt-2 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-[#e3f4ec] px-2 text-[12.5px] font-semibold text-[#156b55] disabled:bg-surface-tertiary disabled:text-accent-faint dark:bg-primary/15 dark:text-primary">
        <ShoppingCart className="h-4 w-4 shrink-0" /><span className="truncate">{out ? tr("shOutOfStock") : onAdd ? tr("shAddToCart") : tr("shMaxInCart")}</span>
      </button>
    </li>
  );
}

/** Compact card (the design's lower row): photo beside the name and price, heart; opens the product. */
export function ShopCompactCard({ product: p, onOpen }: { product: ShopProduct; onOpen: () => void }) {
  const { tr, language } = useShopTr();
  const { lines } = useCart();
  const qty = lines.find((l) => l.productId === p.id)?.qty ?? 0;
  const name = productName(p, language);
  return (
    <li className="relative min-w-0 rounded-[20px] border border-[#e8f0ed] bg-surface shadow-[0_4px_16px_rgba(14,59,67,0.06)] dark:border-border">
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-2 p-2.5 pr-3 text-left" aria-label={name}>
        <span className="relative h-[72px] w-[60px] shrink-0 overflow-hidden rounded-lg">
          <ProductImage src={p.thumbnail} category={p.category} alt="" className="h-full w-full object-contain" />
        </span>
        <span className="min-w-0 flex-1 pr-5">
          <span className="line-clamp-2 text-[12.5px] leading-snug text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">{name}</span>
          <span className="mt-1 block whitespace-nowrap text-[14px] font-bold text-[#156b55] dark:text-primary">{formatLKR(p.price, language)}</span>
          {p.stock < 1 ? <span className="block text-xs text-danger-fg">{tr("shOutOfStock")}</span>
            : qty > 0 ? <span className="flex items-center gap-1 text-xs font-medium text-[#156b55] dark:text-success-fg"><Check className="h-3.5 w-3.5" strokeWidth={3} />{qty}</span> : null}
        </span>
      </button>
      <WishlistButton productId={p.id} className="absolute right-1 top-1 h-8 w-8 [&>svg]:h-5 [&>svg]:w-5" />
    </li>
  );
}

/** Floating pill at the bottom right (design): Chat with AI with a gold sparkle, or the cart once something is in it. */
export function ShopFab({ cartCount, onCart, onChat }: { cartCount: number; onCart: () => void; onChat: () => void }) {
  const { tr } = useShopTr();
  const cart = cartCount > 0;
  return (
    <button
      type="button"
      onClick={cart ? onCart : onChat}
      className="fixed bottom-[calc(6.4rem+env(safe-area-inset-bottom,0px))] right-3 z-30 flex h-[46px] items-center gap-2 rounded-full bg-[#156b55] pl-3 pr-4 text-white shadow-[0_8px_22px_rgba(21,107,85,0.38)] dark:bg-primary lg:hidden"
    >
      <span className="relative flex h-7 w-7 items-center justify-center rounded-full border-2 border-white/90">
        {cart ? <ShoppingCart className="h-4 w-4" /> : <MessageCircleMore className="h-4 w-4" />}
        {cart ? <span key={cartCount} className="absolute -right-2.5 -top-2.5 flex h-5 min-w-5 animate-bump items-center justify-center rounded-full bg-white px-1 text-xs font-bold tabular-nums text-[#156b55]">{cartCount}</span> : null}
      </span>
      <span className="text-[14px] font-semibold leading-tight">{cart ? tr("shCart") : tr("psChatAi")}</span>
      {!cart && <Sparkles aria-hidden="true" className="absolute -right-1 -top-2 h-[18px] w-[18px] fill-[#f5b82e] text-[#f5b82e]" />}
    </button>
  );
}

type Species = "all" | "dog" | "cat";
/** Filters behind the search row's slider button: which pet, then the owner's own lists (saved items, orders, cart). */
export function ShopFilterSheet({ open, onOpenChange, species, onSpecies, savedOnly, onSavedOnly, savedCount, openOrders, onOrders, cartCount, onCart }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  species: Species;
  onSpecies: (s: Species) => void;
  savedOnly: boolean;
  onSavedOnly: (v: boolean) => void;
  savedCount: number;
  openOrders: number;
  onOrders: () => void;
  cartCount: number;
  onCart: () => void;
}) {
  const { tr } = useShopTr();
  const pets = [
    { key: "all" as const, icon: PawPrint, label: tr("shAllPets") },
    { key: "dog" as const, icon: Dog, label: tr("shDogs") },
    { key: "cat" as const, icon: Cat, label: tr("shCats") },
  ];
  const rows = [
    { key: "saved", icon: Heart, label: tr("psSaved"), n: savedCount, on: savedOnly, act: () => onSavedOnly(!savedOnly) },
    { key: "orders", icon: Package, label: tr("psMyOrders"), n: openOrders, on: false, act: onOrders },
    { key: "cart", icon: ShoppingCart, label: tr("shMyCart"), n: cartCount, on: false, act: onCart },
  ];
  const head = "text-[12px] font-semibold uppercase tracking-[0.04em] text-[#3a5468] dark:text-accent-subtle";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-3xl max-sm:p-5">
        <DialogHeader><DialogTitle className="text-[17px]">{tr("psFilters")}</DialogTitle></DialogHeader>
        <p className={cn("mt-2", head)}>{tr("psPet")}</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {pets.map((o) => {
            const on = species === o.key;
            return (
              <button key={o.key} type="button" aria-pressed={on} onClick={() => onSpecies(o.key)}
                className={cn("flex min-h-[64px] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-1.5 py-2 text-[12.5px] font-semibold leading-tight",
                  on ? "bg-[#156b55] text-white dark:bg-primary dark:text-primary-fg" : "bg-[#eef8f3] text-[#13304a] dark:bg-surface-secondary dark:text-accent")}>
                <o.icon className={cn("h-5 w-5 shrink-0", !on && "text-[#156b55] dark:text-primary")} />
                <span className="text-center [overflow-wrap:anywhere]">{o.label}</span>
              </button>
            );
          })}
        </div>
        <p className={cn("mt-5", head)}>{tr("psYourShopping")}</p>
        <ul className="mt-2 divide-y divide-[#e8efed] overflow-hidden rounded-2xl bg-[#f6fbf9] dark:divide-border dark:bg-surface-secondary">
          {rows.map((r) => (
            <li key={r.key}>
              <button type="button" onClick={r.act} aria-pressed={r.key === "saved" ? r.on : undefined} className="flex min-h-[52px] w-full items-center gap-3 px-3.5 text-left">
                <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", r.on ? "bg-[#156b55] text-white" : "bg-[#e0f3e9] text-[#156b55] dark:bg-primary/15 dark:text-primary")}>
                  <r.icon className={cn("h-[18px] w-[18px]", r.on && "fill-current")} />
                </span>
                <span className="min-w-0 flex-1 text-[14px] font-medium text-[#13304a] dark:text-accent">{r.label}</span>
                {r.n ? <span className="shrink-0 rounded-full bg-[#e0f3e9] px-2 py-0.5 text-[12px] font-semibold tabular-nums text-[#156b55] dark:bg-primary/15 dark:text-primary">{r.n}</span> : null}
                {r.key === "saved"
                  ? <span aria-hidden="true" className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2", r.on ? "border-[#156b55] bg-[#156b55] text-white" : "border-[#b9cdc6]")}>{r.on ? <Check className="h-3 w-3" strokeWidth={3} /> : null}</span>
                  : <ChevronRight className="h-4 w-4 shrink-0 text-[#7b8a96]" />}
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button type="button" onClick={() => { onSpecies("all"); onSavedOnly(false); }} className="h-11 rounded-full border-[1.5px] border-[#156b55] text-[14px] font-semibold text-[#156b55] dark:border-primary dark:text-primary">{tr("psClear")}</button>
          <button type="button" onClick={() => onOpenChange(false)} className="h-11 rounded-full bg-[#156b55] text-[14px] font-semibold text-white dark:bg-primary">{tr("psDone")}</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
