import type { ComponentType } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Check, Heart, LayoutGrid, MessageCircleMore, Minus, Package, Plus, ShoppingBag, ShoppingCart, Sparkles } from "lucide-react";
import { cn } from "../../lib/utils";
import { MAX_PER_ITEM, useCart } from "../../lib/cart";
import { formatLKR, productName, type ShopProduct } from "../../lib/shop-api";
import { PhoneHero } from "../ui/page";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { ProductImage, SHOP_TILES, WishlistButton, tileLabelKey, useShopTr, type ShopTile } from "./ShopUI";
import shopHeroArt from "../../assets/images/shop-hero-design.webp";
import shopBagIcon from "../../assets/images/shop-bag-icon.webp";
import catDogFood from "../../assets/images/shop-cat-dogfood.webp";
import catCatFood from "../../assets/images/shop-cat-catfood.webp";
import catTreats from "../../assets/images/shop-cat-treats.webp";
import catAccessories from "../../assets/images/shop-cat-accessories.webp";

/**
 * Phone Pet Shop pieces ("SathSuwā Pet Shop App.png"): the hero card cut from
 * the design, category tiles, the large and compact product cards, the filter
 * sheet and the floating Chat with AI / Cart button.
 */

/** The design's hero card (mint card, dog and cat with food jar, bowl and ball) with the text set live. */
export function ShopHero({ onShop }: { onShop: () => void }) {
  const { tr, language } = useShopTr();
  return (
    <section className="relative -mx-4 -mt-20 bg-gradient-to-b from-[#f3fcf8] to-transparent px-2 pt-16 dark:from-surface">
      <div className="relative dark:hidden">
        <img src={shopHeroArt} alt="" aria-hidden="true" className="w-full select-none" />
        <div className="absolute bottom-[5%] left-[3.5%] top-[27%] flex w-[52%] items-center gap-2">
          <img src={shopBagIcon} alt="" aria-hidden="true" className="w-[25%] max-w-[64px] shrink-0 select-none" />
          <div className="min-w-0">
            <h2 className={cn("font-bold tracking-tight text-[#0d2a4a]", language === "en" ? "text-[19px]/[1.1]" : "text-[15px]/[1.25]")}>{tr("psTitle")}</h2>
            <p className="mt-0.5 line-clamp-2 text-xs/[1.3] text-[#23324d]">{tr("psSub")}</p>
            <button type="button" onClick={onShop} className="mt-1.5 inline-flex h-7 max-w-full items-center gap-1 rounded-full bg-[#1b6f5e] pl-3 pr-2.5 text-xs font-semibold text-white shadow-sm">
              <span className="truncate">{tr("psShopHappy")}</span><ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          </div>
        </div>
      </div>
      <PhoneHero art="photo" icon={ShoppingBag} title={tr("psTitle")} subtitle={tr("psSub")} className="mx-2 hidden dark:block" />
    </section>
  );
}

// Illustrations cut from the design for its four tiles; the other real categories use matching icons.
const TILE_ART: Partial<Record<ShopTile, string>> = { dogFood: catDogFood, catFood: catCatFood, treats: catTreats, accessories: catAccessories };

/** Category tiles: icon over label, alternating cream / mint, the active one solid green. */
export function ShopTiles({ value, onChange }: { value: ShopTile; onChange: (t: ShopTile) => void }) {
  const { tr, language } = useShopTr();
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 pt-0.5 [scrollbar-width:none]">
      {SHOP_TILES.map(({ key, icon: Icon }, i) => {
        const active = value === key;
        const art = TILE_ART[key];
        return (
          <button
            key={key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(key)}
            className={cn(
              "flex h-[66px] shrink-0 flex-col items-center justify-center gap-1 rounded-[16px] border px-0.5 text-center transition-colors", language === "en" ? "w-[68px]" : "w-[86px]",
              active
                ? "border-transparent bg-[#1b6f5e] text-white shadow-[0_4px_12px_rgba(27,111,94,0.25)] dark:bg-primary"
                : cn("text-[#0e3b43] shadow-[0_2px_8px_rgba(14,59,67,0.05)] dark:border-border dark:bg-surface dark:text-accent", i % 2 ? "border-[#f3e6cf] bg-[#fdf5e7]" : "border-[#d9efe4] bg-[#eaf7f0]"),
            )}
          >
            {key === "all" ? (
              <LayoutGrid className={cn("h-6 w-6", active ? "text-white" : "text-[#1b6f5e] dark:text-primary")} strokeWidth={1.8} />
            ) : art ? (
              <img src={art} alt="" aria-hidden="true" className="h-6 w-auto max-w-[40px] select-none object-contain" />
            ) : (
              <Icon className={cn("h-6 w-6", active ? "text-white" : "text-[#1b6f5e] dark:text-primary")} strokeWidth={1.8} />
            )}
            <span className={cn("line-clamp-2 text-xs leading-tight", language === "en" && "capitalize")}>{tr(tileLabelKey(key))}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Large card: heart, photo, name, price, then Add to cart — or, once in the cart, its quantity and View cart. */
export function ShopBigCard({ product: p, onOpen, onAdd }: { product: ShopProduct; onOpen: () => void; onAdd: (() => void) | null }) {
  const { tr, language } = useShopTr();
  const navigate = useNavigate();
  const { lines, setQty } = useCart();
  const qty = lines.find((l) => l.productId === p.id)?.qty ?? 0;
  const out = p.stock < 1;
  const name = productName(p, language);
  return (
    <li className="relative flex min-w-0 flex-col rounded-[20px] border border-[#e8f0ed] bg-surface p-2.5 shadow-[0_4px_16px_rgba(14,59,67,0.06)] dark:border-border">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 flex-col text-left" aria-label={name}>
        <span className="relative block h-[100px] w-full overflow-hidden rounded-xl">
          <ProductImage src={p.thumbnail} category={p.category} alt="" className="h-full w-full object-contain" />
          {out && <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/45 px-1 text-center text-xs font-semibold text-white">{tr("shOutOfStock")}</span>}
        </span>
        <span className="mt-1.5 line-clamp-2 text-[12.5px] leading-snug text-[#1f2f45] [overflow-wrap:anywhere] dark:text-accent">{name}</span>
        <span className="mt-0.5 text-[14px] font-bold text-[#17806a] dark:text-primary">{formatLKR(p.price, language)}</span>
      </button>
      <WishlistButton productId={p.id} className="absolute right-1.5 top-1.5 h-8 w-8 [&>svg]:h-5 [&>svg]:w-5" />
      {qty > 0 && !out ? (
        <div className="mt-2 flex items-center gap-1.5">
          <span className="inline-flex h-8 shrink-0 items-center rounded-full border border-[#dbe5e1] bg-surface dark:border-border">
            <button type="button" aria-label={tr("shLess")} onClick={() => setQty(p.id, qty - 1)} className="flex h-8 w-6 items-center justify-center text-[#0e3b43] dark:text-accent"><Minus className="h-4 w-4" /></button>
            <span className="min-w-[1.5ch] text-center text-[13px] font-semibold tabular-nums text-[#0e3b43] dark:text-accent" aria-live="polite">{qty}</span>
            <button type="button" aria-label={tr("shMore")} disabled={!onAdd || qty >= Math.min(MAX_PER_ITEM, p.stock)} onClick={onAdd ?? undefined} className="flex h-8 w-6 items-center justify-center text-[#0e3b43] disabled:opacity-40 dark:text-accent"><Plus className="h-4 w-4" /></button>
          </span>
          <button type="button" onClick={() => navigate("/pets/shop/checkout")} className="inline-flex h-8 min-w-0 flex-1 items-center justify-center gap-1 rounded-full bg-[#1b6f5e] px-1.5 text-xs font-semibold text-white dark:bg-primary">
            <ShoppingCart className="h-3.5 w-3.5 shrink-0 max-[359px]:hidden" /><span className="truncate">{tr("shViewCart")}</span>
          </button>
        </div>
      ) : (
        <button type="button" disabled={!onAdd} onClick={onAdd ?? undefined} className="mt-2 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-full bg-[#e3f4ec] px-2 text-[12.5px] font-medium text-[#1b5e4f] disabled:bg-surface-tertiary disabled:text-accent-faint dark:bg-primary/15 dark:text-primary">
          <ShoppingCart className="h-4 w-4 shrink-0" /><span className="truncate">{out ? tr("shOutOfStock") : onAdd ? tr("shAddToCart") : tr("shMaxInCart")}</span>
        </button>
      )}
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
          <span className="line-clamp-2 text-[12.5px] leading-snug text-[#1f2f45] [overflow-wrap:anywhere] dark:text-accent">{name}</span>
          <span className="mt-1 block whitespace-nowrap text-[14px] font-bold text-[#17806a] dark:text-primary">{formatLKR(p.price, language)}</span>
          {p.stock < 1 ? <span className="block text-xs text-danger-fg">{tr("shOutOfStock")}</span>
            : qty > 0 ? <span className="flex items-center gap-1 text-xs font-medium text-[#17734f] dark:text-success-fg"><Check className="h-3.5 w-3.5" strokeWidth={3} />{qty}</span> : null}
        </span>
      </button>
      <WishlistButton productId={p.id} className="absolute right-1 top-1 h-8 w-8 [&>svg]:h-5 [&>svg]:w-5" />
    </li>
  );
}

/** Floating button at the bottom right: the cart once something is in it, otherwise Chat with AI (design). */
export function ShopFab({ cartCount, onCart, onChat }: { cartCount: number; onCart: () => void; onChat: () => void }) {
  const { tr } = useShopTr();
  const cart = cartCount > 0;
  return (
    <button
      type="button"
      onClick={cart ? onCart : onChat}
      className="fixed bottom-[calc(6.25rem+env(safe-area-inset-bottom,0px))] right-3 z-30 flex flex-col items-center justify-center gap-0.5 rounded-[22px] bg-[#1b6f5e] px-3.5 py-2 text-white shadow-[0_8px_22px_rgba(27,111,94,0.35)] dark:bg-primary lg:hidden"
    >
      <span className="relative">
        {cart ? <ShoppingCart className="h-6 w-6" /> : <MessageCircleMore className="h-6 w-6" />}
        {cart
          ? <span key={cartCount} className="absolute -right-2.5 -top-2 flex h-5 min-w-5 animate-bump items-center justify-center rounded-full bg-white px-1 text-xs font-bold tabular-nums text-[#1b6f5e]">{cartCount}</span>
          : <Sparkles aria-hidden="true" className="absolute -right-2.5 -top-2 h-3.5 w-3.5 fill-[#f5c84c] text-[#f5c84c]" />}
      </span>
      <span className="text-[12.5px] font-semibold leading-tight">{cart ? tr("shCart") : tr("psChatAi")}</span>
    </button>
  );
}

type Species = "all" | "dog" | "cat";
/** Filters behind the search row's slider button: which pet, saved items, and My orders. */
export function ShopFilterSheet({ open, onOpenChange, species, onSpecies, savedOnly, onSavedOnly, savedCount, openOrders, onOrders }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  species: Species;
  onSpecies: (s: Species) => void;
  savedOnly: boolean;
  onSavedOnly: (v: boolean) => void;
  savedCount: number;
  openOrders: number;
  onOrders: () => void;
}) {
  const { tr } = useShopTr();
  const chip = (on: boolean) => cn("inline-flex h-10 flex-1 items-center justify-center rounded-full border px-3 text-[13px] font-medium", on ? "border-transparent bg-[#1b6f5e] text-white dark:bg-primary" : "border-[#e3ece9] bg-surface text-[#0e3b43] dark:border-border dark:text-accent");
  const Row = ({ icon: Icon, label, badge, on, onClick }: { icon: ComponentType<{ className?: string }>; label: string; badge?: number; on?: boolean; onClick: () => void }) => (
    <button type="button" onClick={onClick} aria-pressed={on} className={cn("flex min-h-12 w-full items-center gap-3 rounded-2xl border px-3.5 text-left text-[14px] font-medium", on ? "border-[#1b6f5e] bg-[#e8f6ef] text-[#1b6f5e] dark:border-primary dark:bg-primary/10 dark:text-primary" : "border-[#e3ece9] text-[#0e3b43] dark:border-border dark:text-accent")}>
      <Icon className="h-5 w-5 shrink-0 text-[#1b6f5e] dark:text-primary" /><span className="flex-1">{label}</span>
      {badge ? <span className="rounded-full bg-[#e3f4ec] px-2 py-0.5 text-xs font-semibold tabular-nums text-[#1b6f5e] dark:bg-primary/15 dark:text-primary">{badge}</span> : null}
    </button>
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-3xl max-sm:p-5">
        <DialogHeader><DialogTitle>{tr("psFilters")}</DialogTitle></DialogHeader>
        <p className="mt-3 text-[13px] font-semibold text-[#0e3b43] dark:text-accent">{tr("psPet")}</p>
        <div className="mt-2 flex gap-2">
          {(["all", "dog", "cat"] as const).map((s) => (
            <button key={s} type="button" aria-pressed={species === s} onClick={() => onSpecies(s)} className={chip(species === s)}>{tr(s === "all" ? "shAllPets" : s === "dog" ? "shDogs" : "shCats")}</button>
          ))}
        </div>
        <div className="mt-4 space-y-2">
          <Row icon={Heart} label={tr("psSaved")} badge={savedCount} on={savedOnly} onClick={() => onSavedOnly(!savedOnly)} />
          <Row icon={Package} label={tr("psMyOrders")} badge={openOrders} onClick={onOrders} />
        </div>
        <button type="button" onClick={() => onOpenChange(false)} className="mt-5 h-11 w-full rounded-full bg-[#1b6f5e] text-[14px] font-semibold text-white dark:bg-primary">{tr("psDone")}</button>
      </DialogContent>
    </Dialog>
  );
}
