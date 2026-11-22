import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { goToPayhere, payhereBases, payhereEmail } from "../../lib/payhere";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ArrowDownWideNarrow, ArrowLeft, ArrowRight, ArrowUpNarrowWide, Cat, Check, ChevronDown, CreditCard, Dog, Heart, Landmark, LayoutGrid, LifeBuoy, Package, PackageCheck, Search, ShieldCheck, ShoppingBag, ShoppingCart, SlidersHorizontal, Sparkles, Star, Stethoscope, Truck, TriangleAlert, Wallet, X } from "lucide-react";
import { cn } from "../../lib/utils";
import { useIsPhone } from "../../lib/use-phone";
import { SortMenu } from "../ui/sort-menu";
import { toast } from "../../lib/use-toast";
import { useCart } from "../../lib/cart";
import { useWishlist } from "../../lib/wishlist";
import {
  SHOP_CATEGORIES, cancelOrder, confirmReceived, formatLKR, getShopSettings, listOrders, listProducts, retryPayhere, sendPaymentSlip,
  type ShopOrder, type ShopProduct, type ShopSettings,
} from "../../lib/shop-api";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { EmptyState, FeatureBanner, Skeleton } from "../ui/page";
import { confirmAction, fill } from "../ConfirmHost";
import { CardBrandLogo } from "./CardBrandLogo";
import { ShopRecommendedStrip } from "./Recommendations";
import { GetHelpDialog, HelpRequests, useMyTickets } from "./ShopHelp";
import { ShopBigCard, ShopFab, ShopFilterSheet, ShopHero, ShopTiles } from "./PhoneShop";
import { BankDetails, CartAddedPanel, FloatingCartButton, OrderProgress, ProductCard, SHOP_TILES, SlipDialog, StatusPill, tileLabelKey, tileMatches, useQuickAdd, useShopTr, type ShopTile } from "./ShopUI";

type View = "shop" | "orders";
type Species = "all" | "dog" | "cat";
type ShopSort = "featured" | "priceLow" | "priceHigh" | "rating" | "newest";

/**
 * Owner's pet shop: everyday care products, a cart, checkout with bank
 * transfer, and the owner's orders. Kept apart from health results on purpose
 * — nothing here is suggested by the AI risk check (see shop.models.ts).
 */
export function ShopSection() {
  const { tr, locale, language } = useShopTr();
  const [view, setView] = useState<View>("shop");
  const [products, setProducts] = useState<ShopProduct[] | null>(null);
  // A failed load must not read as "the shop has no products".
  const [productsFailed, setProductsFailed] = useState(false);
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [orders, setOrders] = useState<ShopOrder[] | null>(null);
  const [tile, setTile] = useState<ShopTile>("all");
  const [species, setSpecies] = useState<Species>("all");
  const [query, setQuery] = useState("");
  const [paying, setPaying] = useState<ShopOrder | null>(null);
  const [helpFor, setHelpFor] = useState<{ order: ShopOrder | null } | null>(null);
  const { tickets, reload: reloadTickets } = useMyTickets();
  const [payInfo, setPayInfo] = useState<ShopOrder | null>(null);
  const { lines, reload: reloadCart } = useCart();
  const quickAdd = useQuickAdd();
  const savedIds = useWishlist((s) => s.ids);
  const [savedOnly, setSavedOnly] = useState(false);
  const [sortKey, setSortKey] = useState<ShopSort>("featured");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const isPhone = useIsPhone();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  // Links into the shop: ?view=orders (order confirmation), ?category= and
  // ?species= (the pet boarding trip checklist).
  useEffect(() => {
    const v = params.get("view");
    const c = params.get("category");
    const sp = params.get("species");
    if (!v && !c && !sp) return;
    if (v === "orders") setView("orders");
    if (c && (SHOP_CATEGORIES as readonly string[]).includes(c)) {
      setView("shop");
      // Food has a tile per pet; everything else is its own tile.
      setTile(c === "food" ? (sp === "cat" ? "catFood" : "dogFood") : (c as ShopTile));
    }
    if (sp === "dog" || sp === "cat") setSpecies(sp);
    const next = new URLSearchParams(params);
    ["view", "category", "species"].forEach((k) => next.delete(k));
    setParams(next, { replace: true });
  }, [params, setParams]);

  const loadProducts = useCallback(() => {
    setProductsFailed(false);
    listProducts().then(setProducts).catch(() => { setProducts([]); setProductsFailed(true); });
  }, []);
  const loadOrders = useCallback(() => {
    listOrders().then(setOrders).catch(() => setOrders([]));
  }, []);
  useEffect(() => {
    reloadCart();
    loadProducts();
    loadOrders();
    getShopSettings().then(setSettings).catch(() => setSettings(null));
  }, [loadProducts, loadOrders, reloadCart]);

  const byId = useMemo(() => new Map((products ?? []).map((p) => [p.id, p])), [products]);
  const cartCount = lines.reduce((n, l) => n + (byId.has(l.productId) ? l.qty : 0), 0);
  const openOrders = (orders ?? []).filter((o) => o.status === "awaiting_payment").length;
  const savedCount = savedIds.filter((id) => byId.has(id)).length;

  const shown = (products ?? []).filter((p) => {
    if (savedOnly && !savedIds.includes(p.id)) return false;
    if (!tileMatches(tile, p)) return false;
    if (species !== "all" && p.species !== "all" && p.species !== species) return false;
    const q = query.trim().toLowerCase();
    return !q || `${p.name} ${p.nameSi ?? ""} ${p.nameTa ?? ""} ${p.description}`.toLowerCase().includes(q);
  });

  const featured = (products ?? []).filter((p) => p.featured);
  const showFeatured = tile === "all" && !query.trim() && !savedOnly && species === "all" && featured.length > 0;
  const grid = (list: ShopProduct[]) => (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
      {list.map((p) => (
        <ProductCard key={p.id} product={p} onOpen={() => navigate(`/pets/shop/product/${p.id}`)} onAdd={quickAdd(p)} />
      ))}
    </ul>
  );
  const pill = "inline-flex h-12 items-center gap-2.5 rounded-full border border-[#dfece7] bg-surface px-4 text-[14px] font-semibold text-[#0e3b43] shadow-xs transition-colors hover:border-primary/40 dark:border-border dark:text-accent";

  const sortedShown = (() => {
    const list = [...shown];
    if (sortKey === "priceLow") return list.sort((a, b) => a.price - b.price);
    if (sortKey === "priceHigh") return list.sort((a, b) => b.price - a.price);
    if (sortKey === "rating") return list.sort((a, b) => (b.ratingAvg ?? 0) - (a.ratingAvg ?? 0) || (b.ratingCount ?? 0) - (a.ratingCount ?? 0));
    if (sortKey === "newest") return list.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
    // Featured first, then the rest as listed.
    return list.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
  })();

  if (isPhone && view === "shop") {
    // "SathSuwā Pet Shop App.png": hero card, search + filters, category tiles, All Products with the sort,
    // every product as the same card (photo, name, price, Add to cart), and a floating Chat with AI / Cart button.
    const open = (p: ShopProduct) => navigate(`/pets/shop/product/${p.id}`);
    return (
      <div className="space-y-3 animate-in">
        <ShopHero onShop={() => document.getElementById("all-products")?.scrollIntoView({ behavior: "smooth", block: "start" })} />

        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#2d3b55] dark:text-accent-subtle" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr("psSearch")}
              aria-label={tr("shSearchPh")}
              className="h-11 w-full rounded-full border border-[#e3ece9] bg-surface pl-11 pr-3 text-[13.5px] text-accent shadow-[0_2px_10px_rgba(14,59,67,0.05)] placeholder:text-[#7a8696] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-border"
            />
          </div>
          <button type="button" onClick={() => setFiltersOpen(true)} aria-label={tr("psFilters")} className={cn("relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border bg-surface shadow-[0_2px_10px_rgba(14,59,67,0.05)]", species !== "all" || savedOnly ? "border-[#1b6f5e] dark:border-primary" : "border-[#e3ece9] dark:border-border")}>
            <SlidersHorizontal className="h-5 w-5 text-[#0e3b43] dark:text-accent" />
            {openOrders ? <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-warning px-1 text-xs font-bold leading-none tabular-nums text-white">{openOrders}</span> : null}
          </button>
        </div>

        <ShopTiles value={savedOnly ? ("" as ShopTile) : tile} onChange={(t) => { setTile(t); setSavedOnly(false); }} />

        <ShopRecommendedStrip />

        {products === null ? (
          <div className="grid grid-cols-2 gap-2.5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[230px] rounded-[20px]" />)}</div>
        ) : (
          <section id="all-products" className="scroll-mt-20 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className={cn("flex min-w-0 overflow-hidden font-bold text-[#0d2a4a] dark:text-accent", language === "en" ? "items-baseline gap-2 text-[18px]" : "flex-col text-[16px]/[1.3]")}>
                <span className="truncate">{savedOnly ? tr("psSaved") : tile === "all" ? tr("psAllProducts") : tr(tileLabelKey(tile))}</span>
                <span className="shrink-0 text-[13px] font-normal text-[#5a6678] dark:text-accent-subtle">{tr("phItemsN").replace("{n}", String(shown.length))}</span>
              </h2>
              <SortMenu<ShopSort>
                label={tr("sortBy")}
                value={sortKey}
                onChange={setSortKey}
                className="min-w-0 max-w-[46%] shrink-0 [&>span]:hidden [&_button]:h-10 [&_button]:min-w-0 [&_button]:max-w-full [&_button]:rounded-full [&_button]:border-[#e3ece9] [&_button]:pl-4 [&_button]:pr-3 [&_button]:text-[13.5px] [&_button]:text-[#0e3b43] dark:[&_button]:border-border dark:[&_button]:text-accent"
                options={[
                  { key: "featured", icon: Star, label: tr("phSortFeatured") },
                  { key: "priceLow", icon: ArrowUpNarrowWide, label: tr("phSortPriceLow") },
                  { key: "priceHigh", icon: ArrowDownWideNarrow, label: tr("phSortPriceHigh") },
                  { key: "rating", icon: Star, label: tr("phSortRating") },
                  { key: "newest", icon: Sparkles, label: tr("phSortNewest") },
                ]}
              />
            </div>
            {species !== "all" && (
              <button type="button" onClick={() => setSpecies("all")} className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-[13px] font-semibold text-primary">
                {species === "dog" ? <Dog className="h-4 w-4" /> : <Cat className="h-4 w-4" />}{tr(species === "dog" ? "shDogs" : "shCats")}<X className="h-3.5 w-3.5" />
              </button>
            )}
            {sortedShown.length === 0 ? (
              <section className="rounded-2xl border border-border bg-surface shadow-xs">
                {savedOnly
                  ? <EmptyState icon={Heart} title={tr("shWishlistEmpty")} description={tr("shWishlistEmptyDesc")} />
                  : productsFailed
                    ? <EmptyState tone="error" icon={TriangleAlert} title={tr("shLoadFailed")} description={tr("shLoadFailedDesc")} action={<Button variant="secondary" onClick={() => { setProducts(null); loadProducts(); }}>{tr("tryAgain")}</Button>} />
                  : products.length === 0
                    ? <EmptyState icon={ShoppingBag} title={tr("shNoProducts")} description={tr("shNoProductsDesc")} />
                    : <EmptyState icon={Search} title={tr("noMatches")} description={tr("noMatchesDesc")} />}
              </section>
            ) : (
              <>
                <ul className="grid grid-cols-2 gap-2.5">{sortedShown.map((p) => <ShopBigCard key={p.id} product={p} onOpen={() => open(p)} onAdd={quickAdd(p)} />)}</ul>
              </>
            )}
          </section>
        )}

        <p className="flex items-start gap-2.5 rounded-xl bg-[#eef6f4] px-3.5 py-3 text-xs leading-relaxed text-[#0e4c5f] dark:bg-surface-tertiary dark:text-accent-muted">
          <Stethoscope className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{tr("shNoMedicines")}
        </p>
        <ShopFab cartCount={cartCount} onCart={() => navigate("/pets/shop/checkout")} onChat={() => navigate("/pets?tab=ai")} />
        <ShopFilterSheet
          open={filtersOpen}
          onOpenChange={setFiltersOpen}
          species={species}
          onSpecies={setSpecies}
          savedOnly={savedOnly}
          onSavedOnly={setSavedOnly}
          savedCount={savedCount}
          openOrders={openOrders}
          onOrders={() => { setFiltersOpen(false); setView("orders"); }}
        />
        <CartAddedPanel cartCount={cartCount} />
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-in">
      <FeatureBanner icon={ShoppingBag} title={tr("shTitle")} subtitle={tr("shSubtitle")} tagline={[tr("shTagline1"), tr("shTagline2")]}>
        <ul className="mt-5 hidden flex-wrap gap-3 sm:flex">
          {([
            [Truck, "shFeatDelivery", "shFeatDeliveryDesc"],
            [ShieldCheck, "shFeatPay", "shFeatPayDesc"],
            [Heart, "shFeatEssentials", "shFeatEssentialsDesc"],
          ] as const).map(([Icon, title, desc]) => (
            <li key={title} className="flex items-center gap-3 rounded-2xl border border-white bg-white/75 py-2.5 pl-3 pr-5 shadow-[0_1px_6px_rgba(14,59,67,0.05)] dark:border-border dark:bg-surface-secondary">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e2f3ec] text-[#1d8a76] dark:bg-primary/15 dark:text-primary"><Icon className="h-5 w-5" strokeWidth={1.8} /></span>
              <span className="leading-tight">
                <span className="block whitespace-nowrap text-[14px] font-semibold text-[#0e3b43] dark:text-accent">{tr(title)}</span>
                <span className="mt-0.5 block whitespace-nowrap text-xs text-accent-subtle">{tr(desc)}</span>
              </span>
            </li>
          ))}
        </ul>
      </FeatureBanner>

      {view === "shop" ? (
        <>
          {/* Search, category, saved items, orders and cart */}
          <div className="flex flex-wrap items-center gap-2.5 rounded-[20px] border border-[#e3efea] bg-surface p-3 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border sm:gap-3">
            <div className="relative min-w-0 flex-1 basis-60 lg:max-w-[600px]">
              <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#5a7389]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr("shSearchPh")}
                aria-label={tr("shSearchPh")}
                className="h-12 w-full rounded-full border border-[#dfece7] bg-surface pl-11 pr-4 text-[14px] text-accent shadow-xs placeholder:text-[#7a8f9c] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-border"
              />
            </div>
            <CategoryMenu value={tile} onChange={setTile} />
            <div className="ml-auto flex items-center gap-2">
              <button type="button" onClick={() => setSavedOnly((v) => !v)} aria-pressed={savedOnly} aria-label={tr("shWishlist")} className={cn(pill, "px-3.5", savedOnly && "border-primary bg-primary/[0.07]")}>
                <Heart className={cn("h-5 w-5 text-[#1d8a76] dark:text-primary", savedOnly && "fill-current")} />
                {savedCount ? <span className="tabular-nums">{savedCount}</span> : null}
              </button>
              <button type="button" onClick={() => setView("orders")} className={pill} aria-label={tr("shTabOrders")}>
                <Package className="h-5 w-5 text-[#1d8a76] dark:text-primary" /><span className="hidden md:inline">{tr("shTabOrders")}</span>
                {openOrders ? <span className="flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-warning-light px-1.5 text-xs font-bold tabular-nums text-warning-fg">{openOrders}</span> : null}
              </button>
              <button type="button" onClick={() => navigate("/pets/shop/checkout")} className={pill} aria-label={tr("shMyCart")}>
                <ShoppingCart className="h-5 w-5 text-[#0e3b43] dark:text-accent" /><span className="hidden sm:inline">{tr("shMyCart")}</span>
                <span key={cartCount} className="flex h-7 min-w-[1.75rem] animate-bump items-center justify-center rounded-full bg-[#1b6f5e] px-1.5 text-[13px] font-bold tabular-nums text-white dark:bg-primary">{cartCount}</span>
              </button>
            </div>
          </div>

          {/* Category tiles */}
          <div className="-mx-1 flex gap-3 overflow-x-auto px-1 py-1 [scrollbar-width:none] xl:grid xl:grid-cols-9 xl:overflow-visible">
            {SHOP_TILES.map(({ key, icon: Icon, circle, ink }) => {
              const active = tile === key && !savedOnly;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => { setTile(key); setSavedOnly(false); }}
                  className={cn(
                    "flex h-[100px] w-[104px] shrink-0 flex-col items-center justify-center gap-2 rounded-[18px] border px-1.5 text-center text-[14px] font-medium transition-all xl:w-auto",
                    active
                      ? "border-transparent bg-gradient-to-br from-[#2f957f] to-[#1b6f5e] text-white shadow-md shadow-primary/20"
                      : "border-[#e3efea] bg-surface text-[#0e3b43] shadow-[0_2px_8px_rgba(14,59,67,0.04)] hover:-translate-y-0.5 hover:border-primary/30 dark:border-border dark:text-accent",
                  )}
                >
                  {key === "all"
                    ? <Icon className="h-8 w-8" strokeWidth={1.8} />
                    : <span className={cn("flex h-12 w-12 items-center justify-center rounded-full dark:bg-primary/15 dark:text-primary", circle, ink)}><Icon className="h-6 w-6" strokeWidth={2} /></span>}
                  <span className="w-full truncate leading-tight">{tr(tileLabelKey(key))}</span>
                </button>
              );
            })}
          </div>

          <ShopRecommendedStrip />

          {products === null ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-[330px] rounded-[18px]" />)}</div>
          ) : (
            <>
              {showFeatured && (
                <section>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h2 className="flex items-center gap-2.5 text-[18px] font-bold text-[#0e3b43] dark:text-accent"><Star className="h-6 w-6 text-[#1d8a76] dark:text-primary" strokeWidth={1.8} />{tr("shFeatured")}</h2>
                    <button type="button" onClick={() => document.getElementById("all-products")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="inline-flex items-center gap-1 py-2 text-sm font-semibold text-[#1d8a76] hover:underline dark:text-primary">{tr("viewAll")}<ArrowRight className="h-4 w-4" /></button>
                  </div>
                  {grid(featured.slice(0, 6))}
                </section>
              )}

              <section id="all-products" className="scroll-mt-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h2 className="flex flex-wrap items-center gap-x-2.5 text-[18px] font-bold text-[#0e3b43] dark:text-accent">
                    {savedOnly ? <Heart className="h-6 w-6 text-[#1d8a76] dark:text-primary" strokeWidth={1.8} /> : <LayoutGrid className="h-6 w-6 text-[#1d8a76] dark:text-primary" strokeWidth={1.8} />}
                    {savedOnly ? tr("shWishlist") : tile === "all" ? tr("shAllProducts") : tr(tileLabelKey(tile))}
                    <span className="text-sm font-medium text-accent-faint">{tr("shProductCount").replace("{n}", String(shown.length))}</span>
                  </h2>
                  {species !== "all" && (
                    <button type="button" onClick={() => setSpecies("all")} className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-[13px] font-semibold text-primary">
                      {species === "dog" ? <Dog className="h-4 w-4" /> : <Cat className="h-4 w-4" />}{tr(species === "dog" ? "shDogs" : "shCats")}<X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                {shown.length === 0 ? (
                  <section className="rounded-2xl border border-border bg-surface shadow-xs">
                    {savedOnly
                      ? <EmptyState icon={Heart} title={tr("shWishlistEmpty")} description={tr("shWishlistEmptyDesc")} />
                      : productsFailed
                        ? <EmptyState tone="error" icon={TriangleAlert} title={tr("shLoadFailed")} description={tr("shLoadFailedDesc")} action={<Button variant="secondary" onClick={() => { setProducts(null); loadProducts(); }}>{tr("tryAgain")}</Button>} />
                      : products.length === 0
                        ? <EmptyState icon={ShoppingBag} title={tr("shNoProducts")} description={tr("shNoProductsDesc")} />
                        : <EmptyState icon={Search} title={tr("noMatches")} description={tr("noMatchesDesc")} />}
                  </section>
                ) : grid(shown)}
              </section>
            </>
          )}

          <p className="flex items-start gap-2.5 rounded-xl bg-[#eef6f4] px-4 py-3 text-xs leading-relaxed text-[#0e4c5f] dark:bg-surface-tertiary dark:text-accent-muted">
            <Stethoscope className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{tr("shNoMedicines")}
          </p>

          <FloatingCartButton count={cartCount} onClick={() => navigate("/pets/shop/checkout")} />
          <CartAddedPanel cartCount={cartCount} />
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" onClick={() => setView("shop")} className="inline-flex min-h-[40px] items-center gap-1.5 py-2 pr-3 text-sm font-medium text-accent-subtle hover:text-accent">
              <ArrowLeft className="h-4 w-4" />{tr("shBackToShop")}
            </button>
            <Button size="sm" variant="secondary" onClick={() => setHelpFor({ order: null })}><LifeBuoy />{tr("helpGetHelp")}</Button>
          </div>
          <HelpRequests tickets={tickets} />
          <MyOrders
            onHelp={(o) => setHelpFor({ order: o })}
            orders={orders}
            locale={locale}
            onPay={setPaying}
            onShowPayInfo={setPayInfo}
            onChanged={loadOrders}
            onShop={() => setView("shop")}
          />
        </>
      )}

      <GetHelpDialog
        open={Boolean(helpFor)}
        order={helpFor?.order}
        orders={orders ?? []}
        onClose={() => setHelpFor(null)}
        onSent={() => { setHelpFor(null); reloadTickets(); }}
      />
      <SlipDialog
        open={Boolean(paying)}
        order={paying}
        onClose={() => setPaying(null)}
        onSend={async (slip, reference) => {
          await sendPaymentSlip(paying!.id, slip, reference);
          toast({ title: tr("shSlipSent"), description: tr("shSlipSentDesc"), variant: "success" });
          loadOrders();
          setView("orders");
        }}
      />
      <Dialog open={Boolean(payInfo)} onOpenChange={(o) => { if (!o) setPayInfo(null); }}>
        <DialogContent className="max-w-md">
          {payInfo && settings && (
            <>
              <DialogHeader>
                <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-[#dff4ec] text-[#17734f] dark:bg-success/15 dark:text-success-fg"><Wallet className="h-6 w-6" /></div>
                <DialogTitle>{payInfo.history.length <= 1 ? tr("shOrderPlaced") : tr("shPaymentDetails")}</DialogTitle>
                <DialogDescription>{tr("shOrderNo").replace("{order}", payInfo.orderNumber)}</DialogDescription>
              </DialogHeader>
              <div className="mt-4"><BankDetails settings={settings} order={payInfo} /></div>
              <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
                <Button variant="secondary" className="h-11 flex-1 rounded-full" onClick={() => { setPayInfo(null); setView("orders"); }}>{tr("shLater")}</Button>
                <Button className="h-11 flex-1 rounded-full" onClick={() => { const o = payInfo; setPayInfo(null); setPaying(o); }}>{tr("shUploadSlip")}</Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MyOrders({ orders, locale, onPay, onShowPayInfo, onChanged, onShop, onHelp }: {
  orders: ShopOrder[] | null;
  onHelp: (o: ShopOrder) => void;
  locale: string;
  onPay: (o: ShopOrder) => void;
  onShowPayInfo: (o: ShopOrder) => void;
  onChanged: () => void;
  onShop: () => void;
}) {
  const { tr, language } = useShopTr();
  const navigate = useNavigate();
  if (orders === null) return <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-40 rounded-2xl" />)}</div>;
  if (!orders.length) {
    return (
      <section className="rounded-2xl border border-border bg-surface shadow-xs">
        <EmptyState icon={ShoppingBag} title={tr("shNoOrders")} description={tr("shNoOrdersDesc")} action={<Button onClick={onShop}><ShoppingBag />{tr("shKeepShopping")}</Button>} />
      </section>
    );
  }

  async function received(o: ShopOrder) {
    const ok = await confirmAction({ tone: "success", title: fill(tr("cfReceivedTitle"), { order: o.orderNumber }), description: tr("cfReceivedDesc"), confirmLabel: tr("shConfirmReceived") });
    if (!ok) return;
    try { await confirmReceived(o.id); toast({ title: tr("shSt_delivered"), description: o.orderNumber, variant: "success" }); onChanged(); } catch (err) { toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" }); }
  }

  async function cancel(o: ShopOrder) {
    const ok = await confirmAction({ tone: "danger", title: fill(tr("cfCancelOrderTitle"), { order: o.orderNumber }), description: tr("cfCancelOrderDesc"), confirmLabel: tr("shCancelOrder") });
    if (!ok) return;
    try { await cancelOrder(o.id); toast({ title: tr("shOrderCancelled"), variant: "success" }); onChanged(); } catch (err) { toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" }); }
  }

  return (
    <ul className="space-y-4">
      {orders.map((o) => (
        <li key={o.id} className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[15px] font-bold text-[#0e3b43] dark:text-accent">{tr("shOrderNo").replace("{order}", o.orderNumber)}</p>
              <p className="text-xs text-accent-subtle">{new Date(o.createdAt).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })} · {tr("shItems").replace("{n}", String(o.items.reduce((n, i) => n + i.qty, 0)))}</p>
            </div>
            <StatusPill status={o.status} />
          </div>

          <ul className="mt-3 flex flex-wrap gap-2">
            {o.items.map((item) => (
              <li key={item.productId} className="flex items-center gap-2 rounded-xl bg-surface-secondary px-2 py-1.5 pr-3">
                <span className="h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-surface">{item.thumbnail ? <img src={item.thumbnail} alt="" className="h-full w-full object-cover" /> : null}</span>
                <span className="text-xs text-accent"><span className="font-semibold">{item.qty} ×</span> {item.name}</span>
                {/* Delivered: the owner can now review it (verified purchase). */}
                {o.status === "delivered" && (
                  <button type="button" onClick={() => navigate(`/pets/shop/product/${item.productId}#reviews`)} className="ml-1 inline-flex items-center gap-1 rounded-full bg-[#fff4dc] px-2 py-1 text-xs font-semibold text-[#9a6206] hover:bg-[#ffeac0] dark:bg-warning/15 dark:text-warning-fg">
                    <Star className="h-3 w-3" fill="currentColor" strokeWidth={0} />{tr("shRateItem")}
                  </button>
                )}
              </li>
            ))}
          </ul>

          {o.status !== "cancelled" && <div className="mt-4"><OrderProgress status={o.status} /></div>}

          {o.adminNote && (o.status === "awaiting_payment" || o.status === "cancelled") ? (
            <p className="mt-3 rounded-xl bg-warning-light px-3.5 py-2.5 text-[13px] text-warning-fg"><span className="font-semibold">{tr("shShopNote")}:</span> {o.adminNote}</p>
          ) : null}
          {o.status === "payment_submitted" ? <p className="mt-3 text-[13px] text-accent-subtle">{tr("shSlipSentDesc")}</p> : null}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            <div>
              <p className="text-sm text-accent-subtle">{tr("shTotal")}: <span className="font-bold text-accent">{formatLKR(o.total, language)}</span></p>
              <p className="flex items-center gap-1.5 text-xs text-accent-faint">
                {o.paymentMethod === "card" ? <CreditCard className="h-3.5 w-3.5" /> : <Landmark className="h-3.5 w-3.5" />}
                {o.paymentMethod === "card" ? <><CardBrandLogo brand={o.cardBrand} className="h-4 w-7" /> •••• {o.cardLast4}</> : tr("shBankTransfer")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="tertiary" onClick={() => onHelp(o)}><LifeBuoy />{tr("helpGetHelp")}</Button>
              {(o.status === "awaiting_payment" || o.status === "payment_submitted") && (
                <Button size="sm" variant="dangerOutline" onClick={() => void cancel(o)}>{tr("shCancelOrder")}</Button>
              )}
              {o.status === "shipped" && (
                <Button size="sm" variant="success" onClick={() => void received(o)}><PackageCheck />{tr("shConfirmReceived")}</Button>
              )}
              {o.status === "awaiting_payment" && o.gateway === "payhere" && (
                <Button size="sm" onClick={async () => {
                  try { goToPayhere(await retryPayhere(o.id, { email: await payhereEmail(), ...payhereBases() })); }
                  catch (err) { toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" }); }
                }}><CreditCard />{tr("shPayNow")}</Button>
              )}
              {o.status === "awaiting_payment" && o.gateway !== "payhere" && (
                <>
                  <Button size="sm" variant="secondary" onClick={() => onShowPayInfo(o)}><Wallet />{tr("shPaymentDetails")}</Button>
                  <Button size="sm" onClick={() => onPay(o)}>{o.hasPaymentSlip ? tr("shSendAgain") : tr("shUploadSlip")}</Button>
                </>
              )}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** "All categories" pill from the shop design; kept in step with the tiles. */
function CategoryMenu({ value, onChange, compact }: { value: ShopTile; onChange: (tile: ShopTile) => void; compact?: boolean }) {
  const { tr } = useShopTr();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className={cn("group inline-flex h-12 items-center justify-between gap-3 rounded-full border border-[#dfece7] bg-surface pl-5 pr-4 text-[14px] font-medium text-[#0e3b43] shadow-xs outline-none transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-primary data-[state=open]:border-primary dark:border-border dark:text-accent", compact ? "h-11 w-[36%] max-w-[160px] shrink-0 gap-0.5 pl-3 pr-2 text-[13px]" : "min-w-[168px]")}>
        <span className="truncate">{value === "all" ? tr(compact ? "phCategoryShort" : "shAllCategories") : tr(tileLabelKey(value))}</span>
        <ChevronDown className="h-4 w-4 text-accent-faint transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={6} className="z-50 w-56 rounded-xl border border-border bg-surface p-1.5 shadow-lg">
          {SHOP_TILES.map(({ key, icon: Icon, ink }) => (
            <DropdownMenu.Item
              key={key}
              onSelect={() => onChange(key)}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-accent outline-none data-[highlighted]:bg-surface-secondary"
            >
              <Icon className={cn("h-4 w-4", key === "all" ? "text-primary" : ink)} />
              <span className="flex-1">{key === "all" ? tr("shAllCategories") : tr(tileLabelKey(key))}</span>
              {value === key ? <Check className="h-4 w-4 text-primary" /> : null}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
