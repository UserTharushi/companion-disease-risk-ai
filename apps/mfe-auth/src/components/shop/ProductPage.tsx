import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useUrlState } from "../../lib/use-url-state";
import { SolidPaw } from "../ui/solid-paw";
import { scrollPageTop } from "../../lib/scroll";
import { useIsPhone } from "../../lib/use-phone";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, BicepsFlexed, Bone, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Image as ImageIcon, Info, Droplet, FileText, Heart, Leaf, Loader2, Minus,
  Package, PawPrint, Plus, RotateCcw, ShieldCheck, ShoppingBag, ShoppingCart, Sparkles, Star, Tag, Truck, Utensils, Wheat, Zap, ZoomIn, type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { MAX_PER_ITEM, useCart } from "../../lib/cart";
import { useWishlist } from "../../lib/wishlist";
import { toast } from "../../lib/use-toast";
import {
  addReview, formatLKR, getProduct, getShopSettings, listProducts, listReviews, productName,
  type HighlightIcon, type ShopProduct, type ShopReviews, type ShopSettings,
} from "../../lib/shop-api";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { EmptyState, Skeleton } from "../ui/page";
import { CategoryBadge, ProductCard, ProductImage, Stars, useQuickAdd, useShopTr } from "./ShopUI";
import { ShopBigCard } from "./PhoneShop";

/** Icons for the admin-picked highlight / benefit icon keys. */
export const HIGHLIGHT_ICON: Record<HighlightIcon, LucideIcon> = {
  protein: BicepsFlexed,
  energy: Zap,
  grain: Wheat,
  paw: PawPrint,
  heart: Heart,
  leaf: Leaf,
  bone: Bone,
  shield: ShieldCheck,
  sparkle: Sparkles,
  drop: Droplet,
};

type Tab = "details" | "feeding" | "ingredients" | "reviews";
type PhoneTab = "details" | "reviews" | "similar";

/**
 * One product (product page design): photo rail and zoomable photo; category,
 * name, rating, price, stock, highlights, quantity, Add to cart and wishlist;
 * tabs for details, feeding guide, ingredients and verified-buyer reviews;
 * then a row of similar products.
 */
export function ProductPage({ productId, onBack }: { productId: string; onBack: () => void }) {
  const { tr, language } = useShopTr();
  const navigate = useNavigate();
  const [product, setProduct] = useState<ShopProduct | null | undefined>(undefined);
  const [similar, setSimilar] = useState<ShopProduct[] | null>(null);
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [reviews, setReviews] = useState<ShopReviews | null>(null);
  const [photo, setPhoto] = useState(0);
  const [qty, setQty] = useState(1);
  const [tab, setTab] = useUrlState<Tab>("pt", "details");
  const [zoomOpen, setZoomOpen] = useState(false);
  const [added, setAdded] = useState<number | null>(null);
  const [cartProducts, setCartProducts] = useState<ShopProduct[]>([]);
  const { lines, add, reload } = useCart();
  const quickAdd = useQuickAdd();
  const saved = useWishlist((s) => s.ids.includes(productId));
  const toggleSaved = useWishlist((s) => s.toggle);
  const tabsRef = useRef<HTMLDivElement>(null);
  const isPhone = useIsPhone();
  const [openPanel, setOpenPanel] = useState<string | null>(null);
  const [fullText, setFullText] = useState(false);
  const [phoneTab, setPhoneTab] = useState<PhoneTab>("details");
  const photoRow = useRef<HTMLDivElement>(null);
  const descRef = useRef<HTMLParagraphElement>(null);
  const [descCut, setDescCut] = useState(false);
  const latin = language === "en";
  // "Read more" only when the description is really cut off.
  useEffect(() => { const el = descRef.current; setDescCut(!!el && el.scrollHeight > el.clientHeight + 1); }, [product, phoneTab, fullText, isPhone]);

  const loadReviews = useCallback(() => {
    listReviews(productId).then(setReviews).catch(() => setReviews({ reviews: [], breakdown: [], canReview: false }));
  }, [productId]);

  useEffect(() => {
    reload();
    setProduct(undefined); setSimilar(null); setReviews(null); setPhoto(0); setQty(1); setTab("details"); setPhoneTab("details"); setFullText(false);
    scrollPageTop();
    let active = true;
    getProduct(productId)
      .then((p) => {
        if (!active) return;
        setProduct(p);
        // Only items related to this one: the same kind of item for the same pet
        // (owner, Nov 27 — a kitten food under a dog food read as unrelated).
        // Same species first, then "all pets" items; none → the row is hidden.
        listProducts().then((all) => {
          if (!active) return;
          const related = all.filter((x) => x.id !== p.id && x.stock > 0 && x.category === p.category
            && (p.species === "all" || x.species === "all" || x.species === p.species));
          related.sort((a, b) => Number(b.species === p.species) - Number(a.species === p.species));
          setSimilar(related.slice(0, 10));
          setCartProducts(all);
        }).catch(() => setSimilar([]));
      })
      .catch(() => { if (active) setProduct(null); });
    getShopSettings().then((s) => { if (active) setSettings(s); }).catch(() => undefined);
    loadReviews();
    // "Rate" from My orders lands on the reviews tab.
    if (window.location.hash === "#reviews") { setTab("reviews"); setPhoneTab("reviews"); }
    return () => { active = false; };
  }, [productId, reload, loadReviews]);

  const photos = useMemo(() => (product?.photos?.length ? product.photos : product?.thumbnail ? [product.thumbnail] : []), [product]);
  const inCart = lines.find((l) => l.productId === productId)?.qty ?? 0;

  const back = (
    <button type="button" onClick={onBack} className="inline-flex min-h-[40px] items-center gap-2 py-2 pr-3 text-[14px] font-medium text-[#13304a] hover:text-primary dark:text-accent">
      <ArrowLeft className="h-4 w-4" />{tr("shBackToShop")}
    </button>
  );
  const frame = "rounded-[22px] border border-[#e3efea] bg-surface p-4 shadow-[0_2px_14px_rgba(14,59,67,0.05)] dark:border-border sm:p-6";

  if (product === undefined) {
    return (
      <div className={cn("animate-in", frame)}>
        {back}
        <div className="mt-3 grid gap-6 lg:grid-cols-2"><Skeleton className="aspect-square rounded-2xl" /><div className="space-y-3"><Skeleton className="h-8 w-2/3" /><Skeleton className="h-6 w-1/3" /><Skeleton className="h-40 w-full" /></div></div>
      </div>
    );
  }
  if (product === null) {
    return (
      <div className={cn("animate-in", frame)}>
        {back}
        <EmptyState icon={ShoppingBag} title={tr("shProductNotFound")} description={tr("shProductNotFoundDesc")} action={<Button onClick={onBack}>{tr("shBackToShop")}</Button>} />
      </div>
    );
  }

  const name = productName(product, language);
  const out = product.stock < 1;
  const room = Math.max(0, Math.min(MAX_PER_ITEM, product.stock) - inCart);
  const speciesLabel = tr(product.species === "dog" ? "shDogs" : product.species === "cat" ? "shCats" : "shAllPets");

  const addToCart = () => {
    const n = Math.min(qty, room);
    if (n < 1) return;
    add(product.id, n, product.stock);
    setQty(1);
    setAdded(n);
  };
  const cartCount = lines.reduce((sum, l) => sum + l.qty, 0);
  const cartTotal = lines.reduce((sum, l) => sum + (cartProducts.find((p) => p.id === l.productId)?.price ?? (l.productId === product.id ? product.price : 0)) * l.qty, 0);

  const deliveryText = settings
    ? settings.deliveryFee === 0
      ? tr("shDeliveryFreeAll")
      : settings.freeDeliveryOver > 0
        ? tr("shDeliveryLine").replace("{fee}", formatLKR(settings.deliveryFee, language)).replace("{amount}", formatLKR(settings.freeDeliveryOver, language))
        : tr("shDeliveryFlat").replace("{fee}", formatLKR(settings.deliveryFee, language))
    : null;
  const stockText = out ? tr("shOutOfStock") : product.stock <= 5 ? tr("shOnlyLeft").replace("{n}", String(product.stock)) : tr("shInStock");
  const openReviews = () => { setTab("reviews"); tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };


  const addedDialog = (
    <>
      {/* Added: carry on shopping, or go to the cart. */}
      <Dialog open={added !== null} onOpenChange={(o) => { if (!o) setAdded(null); }}>
        <DialogContent className="max-w-md rounded-3xl max-sm:p-5">
          <DialogHeader className="text-left">
            <DialogTitle>{tr("shAddedTitle")}</DialogTitle>
            <DialogDescription>{tr("shCartNow").replace("{n}", String(cartCount)).replace("{amount}", formatLKR(cartTotal, language))}</DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-[#f4faf8] p-2.5 dark:bg-surface-secondary">
            <span className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-white"><ProductImage src={product.thumbnail || photos[0]} category={product.category} alt="" className="h-full w-full" /></span>
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-sm font-semibold text-accent">{name}</p>
              <p className="text-xs text-accent-subtle">{added} × {formatLKR(product.price, language)}</p>
            </div>
          </div>
          {/* Two equal pills, each label on one line (13px; the icons drop on narrow phones; SI/TA may wrap) */}
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <Button variant="outline" className={cn("h-auto min-h-11 rounded-full border-2 border-[#156b55] px-2 py-2 text-center text-[13px] font-semibold leading-tight text-[#156b55] hover:bg-primary/5 dark:border-primary dark:text-primary", language === "en" ? "whitespace-nowrap" : "whitespace-normal")} onClick={() => { setAdded(null); navigate("/pets?tab=shop"); }}><ShoppingBag className="max-[389px]:hidden" />{tr("shContinueShopping")}</Button>
            <Button className={cn("h-auto min-h-11 rounded-full bg-[#156b55] px-2 py-2 text-center text-[13px] font-semibold leading-tight hover:bg-[#0f5545] dark:bg-primary", language === "en" ? "whitespace-nowrap" : "whitespace-normal")} onClick={() => { setAdded(null); navigate("/pets/shop/checkout"); }}><ShoppingCart className="max-[389px]:hidden" />{tr("shViewCart")}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );

  if (isPhone) {
    // "SathSuwā Dog Food Product Page i.png": a full-width photo card (swipe between photos, "1 / n", heart), name,
    // rating, price, the "Suitable for" pill, pill tabs Details / Reviews / Similar Products, the description card
    // (Read more), Key Features from the admin's highlights, then quantity + Add to cart.
    const phoneTabs: Array<{ key: PhoneTab; label: string; icon: LucideIcon }> = [
      { key: "details", label: tr("ppTabDetails"), icon: Info },
      { key: "reviews", label: tr("shReviews"), icon: Star },
      { key: "similar", label: tr("ppTabSimilar"), icon: ImageIcon },
    ];
    const card = "rounded-[20px] border border-[#e9f0ee] bg-surface px-4 py-3.5 shadow-[0_3px_14px_rgba(14,59,67,0.05)] dark:border-border";
    const extra = (key: string, title: string, body: string) => (
      <div className={cn(card, "py-0")}>
        <button type="button" aria-expanded={openPanel === key} onClick={() => setOpenPanel(openPanel === key ? null : key)} className="flex min-h-12 w-full items-center gap-2.5 text-left">
          <span className="flex-1 text-[14px] font-bold text-[#13304a] dark:text-accent">{title}</span>
          <ChevronDown className={cn("h-5 w-5 text-[#3a5468] transition-transform", openPanel === key && "rotate-180")} />
        </button>
        {openPanel === key && <p className="whitespace-pre-line pb-3.5 text-[12.5px]/[1.55] text-[#3a5468] dark:text-accent-muted">{body}</p>}
      </div>
    );
    return (
      <div className="animate-in -mx-4 -mt-20 bg-gradient-to-b from-[#eef9f4] to-transparent bg-[length:100%_300px] bg-no-repeat px-4 pt-20 dark:from-surface">
        {/* One card: the photo on the left (swipe between photos, tap to zoom), the name, rating, price, stock and
            "Suitable for" on the right — the photo no longer takes a whole wide box of its own. */}
        <section className="flex items-stretch gap-3 rounded-[22px] bg-white p-2.5 shadow-[0_6px_20px_rgba(14,59,67,0.08)] dark:bg-surface">
          <div className="relative aspect-square w-[44%] max-w-[190px] shrink-0 self-center overflow-hidden rounded-[16px] bg-[#f6faf8] dark:bg-surface-secondary">
            <div ref={photoRow} onScroll={(e) => { const el = e.currentTarget; const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth)); if (i !== photo) setPhoto(i); }}
              className="flex h-full snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {(photos.length ? photos : [""]).map((src, i) => (
                <button key={i} type="button" onClick={() => photos.length && setZoomOpen(true)} aria-label={tr("shZoomOpen")} className="h-full w-full shrink-0 snap-center p-1.5">
                  {src ? <img src={src} alt={i === 0 ? name : ""} draggable={false} className="h-full w-full object-contain" /> : <ProductImage category={product.category} alt={name} className="h-full w-full" />}
                </button>
              ))}
            </div>
            {photos.length > 1 && (
              <span className="pointer-events-none absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-[#1f2b33]/70 px-2 py-0.5 text-[11px] font-medium tabular-nums text-white backdrop-blur-sm">
                <ImageIcon className="h-3 w-3" />{photo + 1} / {photos.length}
              </span>
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col justify-center py-1">
            <CategoryBadge product={product} className="-ml-0.5 mb-1 self-start text-[11.5px] [&>span:first-child]:h-5 [&>span:first-child]:w-5" />
            <div className="flex items-start gap-1">
              <h1 className="min-w-0 flex-1 text-[15.5px]/[1.25] font-bold text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">{name}</h1>
              <button type="button" aria-pressed={saved} aria-label={tr(saved ? "shUnsave" : "shSave")} onClick={() => toggleSaved(product.id)} className="-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#156b55] dark:text-primary">
                <Heart className={cn("h-5 w-5", saved && "fill-current")} strokeWidth={2.2} />
              </button>
            </div>
            {product.ratingCount ? (
              <button type="button" onClick={() => setPhoneTab("reviews")} className="mt-1 inline-flex min-h-6 items-center gap-1 self-start text-[12.5px]">
                <Star className="h-4 w-4 text-[#f5a524]" fill="currentColor" strokeWidth={0} />
                <span className="font-semibold text-[#13304a] dark:text-accent">{product.ratingAvg?.toFixed(1)}</span>
                <span className="text-[#1d6fb0] dark:text-info-fg">{product.ratingCount === 1 ? tr("ppReview1") : tr("ppReviews").replace("{n}", String(product.ratingCount))}</span>
              </button>
            ) : null}
            <p className="mt-1.5 text-[20px] font-bold leading-tight text-[#156b55] dark:text-primary">{formatLKR(product.price, language)}</p>
            {out || product.stock <= 5 ? <p className={cn("text-[12px] font-semibold", out ? "text-danger-fg" : "text-warning-fg")}>{stockText}</p> : null}
            <p className="mt-2 inline-flex max-w-full items-center gap-1 self-start rounded-full bg-[#e6f4ee] px-2 py-0.5 text-[11px] text-[#13304a] dark:bg-primary/10 dark:text-accent">
              <PawPrint className="h-3 w-3 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={2.2} /><span className="truncate">{tr("ppSuitableFor").replace("{pets}", speciesLabel)}</span>
            </p>
          </div>
        </section>

        {/* Product Highlights: the admin's own highlights (none = no strip) */}
          {product.highlights?.length ? (
            <section className={cn(card, "mt-3.5 rounded-[22px]")}>
              <h2 className="flex items-center gap-2.5 text-[15px] font-bold text-[#13304a] dark:text-accent"><SolidPaw className="h-5 w-5 text-[#156b55] dark:text-primary" />{tr("kkHighlights")}</h2>
              <ul className={cn("mt-2.5 grid divide-x divide-[#e6eeeb] dark:divide-border", ["grid-cols-1", "grid-cols-1", "grid-cols-2", "grid-cols-3", "grid-cols-4"][Math.min(4, product.highlights.length)])}>
                {product.highlights.slice(0, 4).map((h) => {
                  const Icon = HIGHLIGHT_ICON[h.icon] ?? PawPrint;
                  return (
                    <li key={h.title} className="flex min-w-0 flex-col items-center gap-1.5 px-1 text-center">
                      <Icon className="h-7 w-7 text-[#156b55] dark:text-primary" strokeWidth={1.7} />
                      <span className="line-clamp-2 text-[11.5px]/[1.25] text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">{h.title}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        {/* Quantity + Add to cart */}
        <div className="mt-3.5 flex items-center gap-2.5">
          {!out && (
            <span className="inline-flex h-11 w-[36%] max-w-[150px] shrink-0 items-center justify-between rounded-full border-[1.5px] border-[#dbe5e1] bg-surface px-1 dark:border-border">
              <button type="button" aria-label={tr("shLess")} disabled={qty <= 1} onClick={() => setQty(qty - 1)} className="flex h-10 w-10 items-center justify-center text-[#13304a] disabled:opacity-40 dark:text-accent"><Minus className="h-[18px] w-[18px]" strokeWidth={2.4} /></button>
              <span className="text-[17px] font-semibold tabular-nums text-[#13304a] dark:text-accent" aria-live="polite">{Math.min(qty, Math.max(1, room))}</span>
              <button type="button" aria-label={tr("shMore")} disabled={qty >= Math.max(1, room)} onClick={() => setQty(qty + 1)} className="flex h-10 w-10 items-center justify-center text-[#13304a] disabled:opacity-40 dark:text-accent"><Plus className="h-[18px] w-[18px]" strokeWidth={2.4} /></button>
            </span>
          )}
          <button type="button" disabled={out || room < 1} onClick={addToCart} className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-[#156b55] px-3 py-2 text-center text-[15px] font-semibold leading-tight text-white shadow-[0_6px_14px_rgba(17,96,74,0.25)] active:scale-[0.99] disabled:bg-surface-tertiary disabled:text-accent-faint disabled:shadow-none dark:bg-primary">
            <ShoppingCart className="h-5 w-5 shrink-0" /><span>{out ? tr("shOutOfStock") : room < 1 ? tr("shMaxInCart") : tr("shAddToCart")}</span>
          </button>
        </div>
        {inCart > 0 && (
          <button type="button" onClick={() => navigate("/pets/shop/checkout")} className="mt-1 flex min-h-9 items-center gap-1.5 text-[13px] font-semibold text-[#156b55] dark:text-primary">
            <ShoppingCart className="h-4 w-4" />{tr("shInYourCart").replace("{n}", String(inCart))} · {tr("shViewCart")}
          </button>
        )}

        {/* Delivery | Secure Checkout (the shop's real delivery terms) */}
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          {([[Truck, "kkDelivery", deliveryText || "—"], [ShieldCheck, "kkSecureCheckout", tr("kkInfoSafe")]] as const).map(([Icon, title, line]) => (
            <div key={title} className="flex min-w-0 items-center gap-2.5 rounded-[18px] border border-[#e3efea] bg-surface p-2.5 shadow-[0_3px_12px_rgba(14,59,67,0.06)] dark:border-border">
              <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Icon className="h-[18px] w-[18px]" strokeWidth={1.9} /></span>
              <span className="min-w-0"><span className="block text-[12.5px] font-semibold text-[#13304a] dark:text-accent">{tr(title)}</span><span className="block text-[11px]/[1.3] text-[#3a5468] dark:text-accent-muted">{line}</span></span>
            </div>
          ))}
        </div>

        {/* Pill tabs */}
        <div ref={tabsRef} role="tablist" className="mt-4 grid scroll-mt-20 grid-cols-[1fr_1fr_1.25fr] gap-1.5 rounded-[22px] bg-[#f3f7f5] p-1 pb-0 dark:bg-surface">
          {phoneTabs.map((t) => {
            const on = phoneTab === t.key;
            return (
              <button key={t.key} type="button" role="tab" aria-selected={on} onClick={() => setPhoneTab(t.key)} className="flex min-w-0 flex-col items-center gap-1">
                <span className={cn("inline-flex w-full items-center justify-center gap-1.5 rounded-full px-2 font-medium", latin ? "h-[34px] whitespace-nowrap text-[12.5px]" : "min-h-[34px] py-1 text-center text-[11px]/[1.2]",
                  on ? "bg-[#156b55] text-white shadow-[0_4px_10px_rgba(17,96,74,0.25)] dark:bg-primary" : "bg-[#e9efed] text-[#13304a] dark:bg-surface-secondary dark:text-accent")}>
                  <t.icon className={cn("h-4 w-4 shrink-0", !latin && "hidden", latin && "max-[379px]:hidden")} strokeWidth={2} /><span className={cn(latin && "truncate")}>{t.label}</span>
                </span>
                <span aria-hidden="true" className={cn("h-[3px] w-[78%] rounded-full", on ? "bg-[#156b55] dark:bg-primary" : "bg-transparent")} />
              </button>
            );
          })}
        </div>

        <div className="mt-2.5 space-y-3">
          {phoneTab === "details" && (
            <>
              <section className={card}>
                <h2 className="flex items-center gap-2.5 text-[15px] font-bold text-[#13304a] dark:text-accent"><FileText className="h-5 w-5 text-[#156b55] dark:text-primary" strokeWidth={1.9} />{tr("ppDescTitle")}</h2>
                <p ref={descRef} className={cn("mt-2 whitespace-pre-line text-[13.5px]/[1.45] text-[#13304a] dark:text-accent-muted", !fullText && "line-clamp-3")}>{product.description || tr("shNoDescription")}</p>
                {(descCut || fullText) && (
                  <button type="button" onClick={() => setFullText((v) => !v)} className="mt-1 inline-flex min-h-8 items-center gap-1 text-[13px] font-semibold text-[#156b55] dark:text-primary">{tr(fullText ? "phReadLess" : "phReadMore")}<ChevronDown className={cn("h-4 w-4 transition-transform", fullText && "rotate-180")} /></button>
                )}
              </section>
              {/* Product details as label | value rows, so each fact has its own line. */}
              <section className={card}>
                <h2 className="flex items-center gap-2.5 text-[15px] font-bold text-[#13304a] dark:text-accent"><Info className="h-5 w-5 text-[#156b55] dark:text-primary" strokeWidth={1.9} />{tr("ppTabDetails")}</h2>
                <dl className="mt-2 divide-y divide-[#edf3f1] text-[13px] dark:divide-border">
                  {([
                    [tr("shCategory"), <CategoryBadge key="c" product={product} className="p-0 text-[13px] [&>span:first-child]:hidden" />],
                    [tr("shBrand"), product.brand],
                    [tr("phSize"), product.size],
                    [tr("ppSuitableFor").replace("{pets}", "").replace(/[:：]\s*$/, "").trim(), speciesLabel],
                    [tr("ppStock"), stockText],
                  ] as Array<[string, ReactNode]>).filter(([, v]) => Boolean(v)).map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between gap-3 py-2">
                      <dt className="shrink-0 text-[#3a5468] dark:text-accent-subtle">{k}</dt>
                      <dd className="min-w-0 text-right font-semibold text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">{v}</dd>
                    </div>
                  ))}
                </dl>
              </section>
              {product.feedingGuide ? extra("feeding", tr("shFeedingGuide"), product.feedingGuide) : null}
              {product.ingredients ? extra("ingredients", tr("shIngredients"), product.ingredients) : null}
            </>
          )}
          {phoneTab === "reviews" && (
            <div className={card}>
              <ReviewsPanel productId={product.id} reviews={reviews} avg={product.ratingAvg} count={product.ratingCount ?? 0} onPosted={() => { loadReviews(); getProduct(product.id).then(setProduct).catch(() => undefined); }} />
            </div>
          )}
          {phoneTab === "similar" && (
            similar === null ? <div className="grid grid-cols-2 gap-2.5">{[0, 1].map((i) => <Skeleton key={i} className="h-56 rounded-2xl" />)}</div>
            : similar.length === 0 ? <div className={card}><EmptyState icon={ShoppingBag} title={tr("ppNoSimilar")} /></div>
            // The shop's own phone cards, two across, so similar items look exactly like the shop list.
            : <ul className="grid grid-cols-2 gap-3">{similar.map((p) => <ShopBigCard key={p.id} product={p} onOpen={() => navigate(`/pets/shop/product/${p.id}`)} onAdd={quickAdd(p)} />)}</ul>
          )}
        </div>

        {addedDialog}
        <ZoomViewer open={zoomOpen} photos={photos} start={photo} name={name} onClose={(i) => { setZoomOpen(false); setPhoto(i); photoRow.current?.scrollTo({ left: i * photoRow.current.clientWidth }); }} />
      </div>
    );
  }

  // Desktop ("Bairo Dog Food Product Page i.png"): Back to shop beside the floating controls; one card with the
  // thumbnail rail, the photo (heart, "1 / n", next), category + stock chips, name, rating, price, description,
  // highlight pills, quantity / Add to Cart / Add to Wishlist; then the pill tabs over their panel, with the shop's
  // real delivery terms where the design has "Safe & Trusted" (the app makes no genuineness promise); similar products.
  const deskTabs: Array<{ key: Tab; icon: LucideIcon; label: string }> = [
    { key: "details", icon: FileText, label: tr("ppDkDetails") },
    { key: "feeding", icon: Utensils, label: tr("ppDkFeeding") },
    { key: "ingredients", icon: Leaf, label: tr("ppDkIngredients") },
    { key: "reviews", icon: Star, label: tr("ppDkReviews") },
  ];
  const panel = (title: string, body: string | undefined, empty: string) => (
    <div>
      <h3 className="text-[20px] font-bold text-[#13304a] dark:text-accent">{title}</h3>
      {body
        ? <p className="mt-3 whitespace-pre-line text-[15px]/[1.6] text-[#3a5468] dark:text-accent-muted">{body}</p>
        : <p className="mt-3 text-[15px] text-accent-faint">{empty}</p>}
    </div>
  );
  const deskPills: Array<{ icon: LucideIcon; title: string; detail?: string }> = (product.highlights ?? []).slice(0, 4).map((h) => ({ icon: HIGHLIGHT_ICON[h.icon] ?? PawPrint, title: h.title, detail: h.detail }));
  for (const f of [
    { icon: PawPrint, title: tr("ppSuitableFor").replace("{pets}", speciesLabel) },
    product.size ? { icon: Package, title: `${tr("phSize")}: ${product.size}` } : null,
    product.brand ? { icon: Tag, title: `${tr("shBrand")}: ${product.brand}` } : null,
    deliveryText ? { icon: Truck, title: deliveryText } : null,
  ]) if (f && deskPills.length < 3) deskPills.push(f);
  // Each fact appears once on the page: what the pills already say is left out of the tab and the side card.
  const inPills = (icon: LucideIcon) => deskPills.some((p) => p.icon === icon);
  const detailFacts = [!inPills(Tag) && product.brand && `${tr("shBrand")}: ${product.brand}`, !inPills(Package) && product.size && `${tr("phSize")}: ${product.size}`].filter(Boolean);
  const sideDelivery = deliveryText && !inPills(Truck) ? deliveryText : null;
  const deskCard = "rounded-[26px] bg-surface shadow-[0_6px_26px_rgba(14,59,67,0.07)] dark:border dark:border-border";
  return (
    <div className="animate-in space-y-5">
      <button type="button" onClick={onBack} className="inline-flex min-h-[40px] items-center gap-2.5 py-2 pr-3 text-[17px] font-medium text-[#13304a] hover:text-[#156b55] dark:text-accent lg:-mt-[60px]">
        <ArrowLeft className="h-5 w-5" />{tr("shBackToShop")}
      </button>

      <section className={cn(deskCard, "grid gap-8 p-5 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-6 xl:gap-8 xl:p-6")}>
        <div className="flex min-w-0 gap-4">
          {photos.length > 1 && (
            <div className="flex w-[96px] shrink-0 flex-col gap-3">
              {photos.slice(0, 5).map((src, i) => (
                <button key={i} type="button" onClick={() => setPhoto(i)} aria-label={`${tr("shPhoto")} ${i + 1}`} aria-pressed={i === photo}
                  className={cn("h-[108px] w-full overflow-hidden rounded-[14px] border-2 bg-white transition dark:bg-surface-secondary", i === photo ? "border-[#156b55] dark:border-primary" : "border-[#e8efec] hover:border-[#156b55]/50 dark:border-border")}>
                  <img src={src} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
          <div className="relative min-w-0 flex-1 self-start">
            <ZoomableImage src={photos[photo]} alt={name} category={product.category} onOpen={() => photos.length && setZoomOpen(true)} />
            {photos.length > 1 && (
              <>
                <span className="pointer-events-none absolute bottom-4 left-4 rounded-full bg-white/90 px-3 py-1 text-[13px] font-medium tabular-nums text-[#13304a] shadow-sm dark:bg-surface dark:text-accent">{photo + 1} / {photos.length}</span>
                <button type="button" aria-label={tr("shNextPhoto")} onClick={() => setPhoto((photo + 1) % photos.length)} className="absolute bottom-4 right-4 flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#13304a] shadow-[0_3px_10px_rgba(14,59,67,0.14)] hover:text-[#156b55] dark:bg-surface dark:text-accent"><ChevronRight className="h-5 w-5" /></button>
              </>
            )}
          </div>
        </div>

        <div className="flex min-w-0 flex-col">
          <div className="flex flex-wrap items-center gap-2.5">
            <CategoryBadge product={product} className="rounded-full bg-[#e3f4ec] py-1.5 pl-2 pr-4 text-[15px] [&>span:first-child]:bg-transparent dark:bg-primary/10" />
            <span className={cn("inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[15px] font-medium", out ? "bg-danger-light text-danger-fg" : product.stock <= 5 ? "bg-warning-light text-warning-fg" : "bg-[#e3f4ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg")}>
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-current" />{out || product.stock <= 5 ? stockText : tr("ctInStock")}
            </span>
          </div>
          <h1 className="mt-3 text-[clamp(24px,1.85vw,31px)]/[1.2] font-bold tracking-tight text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">{name}</h1>
          {product.ratingCount ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[16px]">
              <button type="button" onClick={openReviews} className="inline-flex items-center gap-1.5 text-[#3a5468] hover:text-[#156b55] dark:text-accent-muted">
                <Star className="h-5 w-5 text-[#f5a524]" fill="currentColor" strokeWidth={0} />
                <span className="font-bold text-[#13304a] dark:text-accent">{product.ratingAvg?.toFixed(1)}</span>
                {product.ratingCount === 1 ? tr("ppReview1") : tr("ppReviews").replace("{n}", String(product.ratingCount))}
              </button>
              <span aria-hidden="true" className="h-5 w-px bg-[#c9d6d2] dark:bg-border" />
              <span className="inline-flex items-center gap-1.5 text-[#13304a] dark:text-accent"><ShieldCheck className="h-5 w-5" strokeWidth={2} />{tr("ppVerifiedReviews")}</span>
            </div>
          ) : null}
          <p className="mt-4 text-[clamp(28px,2.2vw,36px)] font-bold leading-none text-[#156b55] dark:text-primary">{formatLKR(product.price, language)}</p>
          {/* A short summary of the item (owner asked, Dec 3): the description's opening paragraph, three lines at
              most, with a link down to the full Product Details tab. */}
          {product.description?.trim() ? (
            <div className="mt-5 rounded-[18px] border border-[#e1eee8] bg-[#f8fcfa] px-4 py-3 dark:border-border dark:bg-surface-secondary">
              <p className="flex items-center gap-2 text-[14px] font-semibold text-[#13304a] dark:text-accent"><FileText className="h-[18px] w-[18px] text-[#156b55] dark:text-primary" />{tr("j1AboutItem")}</p>
              <p className="mt-1.5 line-clamp-3 text-[14px]/[1.5] text-[#3a5468] dark:text-accent-muted">{product.description.trim().split(/\r?\n/)[0]}</p>
              <button type="button" onClick={() => { setTab("details"); tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }} className="mt-1 inline-flex min-h-8 items-center gap-1 text-[13px] font-semibold text-[#156b55] hover:text-[#0f5545] dark:text-primary">
                {tr("j1ReadFullDetails")}<ChevronRight className="h-4 w-4" />
              </button>
            </div>
          ) : null}
          {deskPills.length ? (
            <ul className={cn("mt-5 grid gap-2.5", ["", "grid-cols-1", "grid-cols-2", "grid-cols-3", "grid-cols-2 2xl:grid-cols-4"][deskPills.length])}>
              {deskPills.map((h) => (
                <li key={h.title} title={h.detail || undefined} className="flex min-h-[56px] min-w-0 items-center gap-2.5 rounded-[16px] bg-[#eef8f3] px-3.5 py-2 text-[14px]/[1.25] text-[#13304a] dark:bg-primary/10 dark:text-accent">
                  <h.icon className="h-6 w-6 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.8} /><span className="line-clamp-2 min-w-0 [overflow-wrap:anywhere]">{h.title}</span>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="mt-auto flex flex-wrap items-center gap-3 pt-6">
            {!out && (
              <span className="inline-flex h-[54px] w-[180px] items-center max-2xl:h-[50px] max-2xl:w-[160px] justify-between rounded-full border border-[#dbe5e1] bg-surface px-2 dark:border-border">
                <button type="button" aria-label={tr("shLess")} disabled={qty <= 1} onClick={() => setQty(qty - 1)} className="flex h-10 w-10 items-center justify-center rounded-full text-[#13304a] hover:bg-[#eef8f3] disabled:opacity-40 dark:text-accent"><Minus className="h-5 w-5" /></button>
                <span className="text-[18px] font-semibold tabular-nums text-[#13304a] dark:text-accent" aria-live="polite">{Math.min(qty, Math.max(1, room))}</span>
                <button type="button" aria-label={tr("shMore")} disabled={qty >= Math.max(1, room)} onClick={() => setQty(qty + 1)} className="flex h-10 w-10 items-center justify-center rounded-full text-[#13304a] hover:bg-[#eef8f3] disabled:opacity-40 dark:text-accent"><Plus className="h-5 w-5" /></button>
              </span>
            )}
            <button type="button" disabled={out || room < 1} onClick={addToCart} className="inline-flex h-[54px] min-w-[200px] flex-1 items-center justify-center gap-2.5 rounded-full bg-[#156b55] px-6 text-[18px] max-2xl:h-[50px] max-2xl:text-[16px] font-semibold text-white shadow-[0_6px_16px_rgba(17,96,74,0.25)] transition hover:bg-[#0f5545] disabled:bg-surface-tertiary disabled:text-accent-faint disabled:shadow-none dark:bg-primary">
              <ShoppingCart className="h-6 w-6" />{out ? tr("shOutOfStock") : room < 1 ? tr("shMaxInCart") : tr("ppDkAddToCart")}
            </button>
            <button type="button" aria-pressed={saved} onClick={() => toggleSaved(product.id)} className="inline-flex h-[54px] min-w-[200px] flex-1 items-center justify-center gap-2.5 rounded-full border-[1.5px] border-[#156b55] bg-surface px-6 text-[18px] max-2xl:h-[50px] max-2xl:text-[16px] font-semibold text-[#13304a] transition hover:bg-[#f3fbf7] dark:border-primary dark:text-accent">
              <Heart className={cn("h-6 w-6", saved && "fill-[#156b55] text-[#156b55]")} />{saved ? tr("shInWishlist") : tr("ppDkAddToWishlist")}
            </button>
          </div>
          {inCart > 0 && (
            <button type="button" onClick={() => navigate("/pets/shop/checkout")} className="mt-2 flex w-fit items-center gap-1.5 py-2 text-[15px] font-semibold text-[#156b55] hover:underline dark:text-primary">
              <ShoppingCart className="h-4 w-4" />{tr("shInYourCart").replace("{n}", String(inCart))} · {tr("shViewCart")}
            </button>
          )}
        </div>
      </section>

      {/* Tabs over their panel, the delivery card beside */}
      <section ref={tabsRef} className={cn(deskCard, "scroll-mt-4 p-5 xl:p-6")}>
        <div role="tablist" className="flex flex-wrap gap-3">
          {deskTabs.map((t) => {
            const active = tab === t.key;
            return (
              <button key={t.key} type="button" role="tab" aria-selected={active} onClick={() => setTab(t.key)}
                className={cn("inline-flex h-[50px] items-center gap-2.5 rounded-full px-6 text-[16px] font-medium transition-colors",
                  active ? "bg-[#156b55] font-semibold text-white shadow-[0_4px_12px_rgba(17,96,74,0.22)] dark:bg-primary" : "border border-[#e6eeeb] bg-surface text-[#13304a] hover:border-[#156b55]/50 dark:border-border dark:text-accent")}>
                <t.icon className="h-5 w-5" strokeWidth={1.9} />{t.label}
                {t.key === "reviews" && product.ratingCount ? <span className={cn("text-[13px]", active ? "text-white/80" : "text-accent-faint")}>({product.ratingCount})</span> : null}
              </button>
            );
          })}
        </div>
        <div className={cn("mt-4 grid gap-5", tab !== "reviews" && sideDelivery && "xl:grid-cols-[minmax(0,1fr)_300px] 2xl:grid-cols-[minmax(0,1fr)_320px]")}>
          <div className="min-w-0 rounded-[20px] border border-[#edf2f0] p-5 dark:border-border">
            {tab === "details" && (
              <>
                {panel(tr("shProductDetails"), product.description, tr("shNoDescription"))}
                {product.benefits?.length ? (
                  <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2.5">
                    {product.benefits.map((b) => { const Icon = HIGHLIGHT_ICON[b.icon] ?? PawPrint; return <li key={b.label} className="flex items-center gap-2 text-[15px] text-[#13304a] dark:text-accent"><Icon className="h-5 w-5 text-[#156b55] dark:text-primary" strokeWidth={1.9} />{b.label}</li>; })}
                  </ul>
                ) : null}
                {detailFacts.length ? <p className="mt-4 text-[14px] text-[#3a5468] dark:text-accent-subtle">{detailFacts.join(" · ")}</p> : null}
              </>
            )}
            {tab === "feeding" && panel(tr("shFeedingGuide"), product.feedingGuide, tr("shNoFeedingGuide"))}
            {tab === "ingredients" && panel(tr("shIngredients"), product.ingredients, tr("shNoIngredients"))}
            {tab === "reviews" && <ReviewsPanel productId={product.id} reviews={reviews} avg={product.ratingAvg} count={product.ratingCount ?? 0} onPosted={() => { loadReviews(); getProduct(product.id).then(setProduct).catch(() => undefined); }} />}
          </div>
          {tab !== "reviews" && sideDelivery ? (
            <aside className="flex h-fit items-start gap-4 rounded-[20px] bg-[#eef8f3] p-5 dark:bg-surface-secondary">
              <Truck className="mt-0.5 h-9 w-9 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.7} />
              <div className="min-w-0">
                <p className="text-[18px] font-bold text-[#13304a] dark:text-accent">{tr("ppDelivery")}</p>
                <p className="mt-1 text-[14px]/[1.5] text-[#3a5468] dark:text-accent-muted">{deliveryText}</p>
              </div>
            </aside>
          ) : null}
        </div>
      </section>

      {/* Similar products: the shop's own cards in one even row (4, or 5 from 1536px) — no scroller. */}
      {similar === null ? (
        <div className="grid grid-cols-4 gap-4 2xl:grid-cols-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className={cn("h-72 rounded-2xl", i === 4 && "max-2xl:hidden")} />)}</div>
      ) : similar.length > 0 ? (
        <section className={cn(deskCard, "p-5 xl:p-6")}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2.5 text-[20px] font-bold text-[#13304a] dark:text-accent"><PawPrint className="h-6 w-6 fill-current text-[#156b55] dark:text-primary" />{tr("shSimilarProducts")}</h2>
            {similar.length > 4 && (
              <button type="button" onClick={() => navigate(`/pets?tab=shop&category=${product.category}${product.species === "all" ? "" : `&species=${product.species}`}`)} className="inline-flex items-center gap-1 py-2 text-[15px] font-medium text-[#156b55] hover:underline dark:text-primary">{tr("viewAll")}<ArrowRight className="h-4 w-4" /></button>
            )}
          </div>
          <ul className="grid grid-cols-4 gap-4 2xl:grid-cols-5">
            {similar.slice(0, 5).map((p, i) => <ProductCard key={p.id} className={i === 4 ? "max-2xl:hidden" : undefined} product={p} onOpen={() => navigate(`/pets/shop/product/${p.id}`)} onAdd={quickAdd(p)} />)}
          </ul>
        </section>
      ) : null}

      {addedDialog}
      <ZoomViewer open={zoomOpen} photos={photos} start={photo} name={name} onClose={(i) => { setZoomOpen(false); setPhoto(i); }} />
    </div>
  );
}

/**
 * Verified-buyer reviews: the average and a 5→1 breakdown, the form when the
 * owner has a delivered order to review, then the reviews themselves.
 */
function ReviewsPanel({ productId, reviews, avg, count, onPosted }: {
  productId: string;
  reviews: ShopReviews | null;
  avg?: number;
  count: number;
  onPosted: () => void;
}) {
  const { tr, locale } = useShopTr();
  const [rating, setRating] = useState(0);
  const [hoverStar, setHoverStar] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!reviews) return <div className="space-y-3"><Skeleton className="h-28 w-full rounded-2xl" /><Skeleton className="h-20 w-full rounded-2xl" /></div>;

  async function submit() {
    if (rating < 1) { setError(tr("shReviewPickStars")); return; }
    setBusy(true);
    setError(null);
    try {
      await addReview(productId, rating, comment.trim());
      toast({ title: tr("shReviewThanks"), variant: "success" });
      setRating(0); setComment("");
      onPosted();
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  const max = Math.max(1, ...reviews.breakdown.map((b) => b.count));
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <div className="space-y-4">
        <div className="rounded-2xl bg-[#f1f8f5] p-5 dark:bg-surface-secondary">
          {count > 0 && avg !== undefined ? (
            <>
              <div className="flex items-end gap-3">
                <span className="text-[40px] font-bold leading-none text-[#13304a] dark:text-accent">{avg.toFixed(1)}</span>
                <span className="pb-1"><Stars value={avg} size="md" /><span className="mt-1 block text-[13px] text-accent-subtle">{tr("shReviewsCount").replace("{n}", String(count))}</span></span>
              </div>
              <ul className="mt-4 space-y-1.5">
                {reviews.breakdown.map((b) => (
                  <li key={b.stars} className="flex items-center gap-2 text-[13px] text-accent-subtle">
                    <span className="w-3 tabular-nums">{b.stars}</span>
                    <Star className="h-3.5 w-3.5 text-[#f5a524]" fill="currentColor" strokeWidth={0} />
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-[#dceee6] dark:bg-surface-tertiary"><span className="block h-full rounded-full bg-[#f5a524]" style={{ width: `${(b.count / max) * 100}%` }} /></span>
                    <span className="w-8 text-right tabular-nums">{b.count}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-[15px] font-semibold text-[#13304a] dark:text-accent">{tr("shNoReviews")}</p>
          )}
          <p className="mt-4 flex items-start gap-2 text-xs text-accent-subtle"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" />{count > 0 ? tr("shVerifiedBuyers") : tr("shNoReviewsDesc")}</p>
        </div>

        {reviews.canReview && (
          <div className="rounded-2xl border border-[#e3efea] p-5 dark:border-border">
            <h3 className="text-[15px] font-bold text-[#13304a] dark:text-accent">{tr("shWriteReview")}</h3>
            <p className="mt-3 text-[13px] text-accent-subtle">{tr("shYourRating")}</p>
            <div className="mt-1.5 flex gap-1" role="radiogroup" aria-label={tr("shYourRating")} onMouseLeave={() => setHoverStar(0)}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={rating === n}
                  aria-label={tr("shStarsN").replace("{n}", String(n))}
                  onMouseEnter={() => setHoverStar(n)}
                  onClick={() => { setRating(n); setError(null); }}
                  className="rounded p-0.5"
                >
                  <Star className={cn("h-7 w-7", (hoverStar || rating) >= n ? "text-[#f5a524]" : "text-[#d9dee3] dark:text-border-strong")} fill="currentColor" strokeWidth={0} />
                </button>
              ))}
            </div>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={1000}
              rows={3}
              placeholder={tr("shReviewPh")}
              aria-label={tr("shReviewPh")}
              className="mt-3 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-accent placeholder:text-accent-faint focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            {error ? <p className="mt-1.5 text-xs text-danger-fg">{error}</p> : null}
            <Button className="mt-3 h-10 w-full rounded-full" disabled={busy} onClick={() => void submit()}>{busy && <Loader2 className="animate-spin" />}{tr("shSubmitReview")}</Button>
          </div>
        )}
      </div>

      <div>
        {reviews.reviews.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#d6e8e1] dark:border-border"><EmptyState icon={Star} title={tr("shNoReviews")} description={tr("shNoReviewsDesc")} /></div>
        ) : (
          <ul className="space-y-3">
            {reviews.reviews.map((r) => (
              <li key={r.id} className="rounded-2xl border border-[#e3efea] p-4 dark:border-border">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e6f4ee] text-sm font-bold text-[#156b55] dark:bg-primary/15 dark:text-primary">{(r.mine ? tr("shYou") : r.author || "?").charAt(0)}</span>
                    <span>
                      <span className="block text-[14px] font-semibold text-[#13304a] dark:text-accent">{r.mine ? tr("shYou") : r.author || tr("shOwner")}</span>
                      <span className="flex items-center gap-1 text-xs text-[#156b55] dark:text-success-fg"><CheckCircle2 className="h-3.5 w-3.5" />{tr("shVerifiedPurchase")} · {new Date(r.createdAt).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}</span>
                    </span>
                  </span>
                  <Stars value={r.rating} />
                </div>
                {r.comment ? <p className="mt-3 whitespace-pre-line text-[14px] leading-relaxed text-[#3a5468] dark:text-accent-muted">{r.comment}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Desktop: the photo magnifies under the pointer. Any click / tap opens the full-screen zoom. */
function ZoomableImage({ src, alt, category, onOpen }: { src?: string; alt: string; category: ShopProduct["category"]; onOpen: () => void }) {
  const { tr } = useShopTr();
  const [origin, setOrigin] = useState("50% 50%");
  const [hover, setHover] = useState(false);
  const canHover = typeof window !== "undefined" && window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={!src}
      aria-label={tr("shZoomOpen")}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`);
      }}
      className={cn("group relative block aspect-[438/472] max-h-[480px] w-full overflow-hidden rounded-[22px] bg-[#f4f6f5] dark:bg-surface-secondary", src && "cursor-zoom-in")}
    >
      {src ? (
        <img
          src={src}
          alt={alt}
          draggable={false}
          style={{ transformOrigin: origin, transform: canHover && hover ? "scale(2.2)" : "scale(1)" }}
          className="h-full w-full object-contain p-5 pb-12 transition-transform duration-150 ease-out"
        />
      ) : (
        <ProductImage category={category} alt={alt} className="h-full w-full" />
      )}
      {src && (
        <span className="pointer-events-none absolute bottom-5 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap text-xs text-accent-subtle transition-opacity group-hover:opacity-0">
          <ZoomIn className="h-3.5 w-3.5" />{tr(canHover ? "shClickEnlarge" : "shTapZoom")}
        </span>
      )}
    </button>
  );
}

const ZOOM_STEPS = [1, 1.5, 2, 3, 4];

/** Full-screen photo viewer: zoom in steps (buttons, double-click / double-tap), drag the scroll area to pan, arrows between photos. */
function ZoomViewer({ open, photos, start, name, onClose }: { open: boolean; photos: string[]; start: number; name: string; onClose: (index: number) => void }) {
  const { tr } = useShopTr();
  const [index, setIndex] = useState(start);
  const [step, setStep] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  useEffect(() => { if (open) { setIndex(start); setStep(0); } }, [open, start]);
  useEffect(() => { setStep(0); }, [index]);
  const zoom = ZOOM_STEPS[step];

  // Keep the middle of the view centred when zooming.
  const setZoomStep = (next: number) => {
    const el = scroller.current;
    const s = Math.max(0, Math.min(ZOOM_STEPS.length - 1, next));
    if (!el) { setStep(s); return; }
    const cx = (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth;
    const cy = (el.scrollTop + el.clientHeight / 2) / el.scrollHeight;
    setStep(s);
    requestAnimationFrame(() => {
      el.scrollLeft = cx * el.scrollWidth - el.clientWidth / 2;
      el.scrollTop = cy * el.scrollHeight - el.clientHeight / 2;
    });
  };

  const iconBtn = "flex h-10 w-10 items-center justify-center rounded-full bg-surface/90 text-accent shadow ring-1 ring-border transition hover:bg-surface disabled:opacity-40";
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(index); }}>
      <DialogContent className="flex h-[92dvh] max-w-5xl flex-col gap-0 p-0 sm:p-0">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 pr-14">
          <div className="min-w-0">
            <DialogTitle className="truncate text-base">{name}</DialogTitle>
            <DialogDescription className="text-xs">{photos.length > 1 ? `${index + 1} / ${photos.length} · ` : ""}{Math.round(zoom * 100)}%</DialogDescription>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" className={iconBtn} aria-label={tr("shZoomOut")} disabled={step === 0} onClick={() => setZoomStep(step - 1)}><Minus className="h-4 w-4" /></button>
            <button type="button" className={iconBtn} aria-label={tr("shZoomIn")} disabled={step === ZOOM_STEPS.length - 1} onClick={() => setZoomStep(step + 1)}><Plus className="h-4 w-4" /></button>
            <button type="button" className={iconBtn} aria-label={tr("shZoomReset")} disabled={step === 0} onClick={() => setZoomStep(0)}><RotateCcw className="h-4 w-4" /></button>
          </div>
        </div>
        <div className="relative min-h-0 flex-1 bg-black/90">
          <div
            ref={scroller}
            className={cn("h-full w-full overflow-auto", zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in")}
            onDoubleClick={() => setZoomStep(step === 0 ? 2 : 0)}
            onPointerDown={(e) => {
              if (zoom === 1 || e.pointerType !== "mouse") return;
              const el = scroller.current!;
              drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
            }}
            onPointerMove={(e) => {
              const d = drag.current; const el = scroller.current;
              if (!d || !el) return;
              el.scrollLeft = d.left - (e.clientX - d.x);
              el.scrollTop = d.top - (e.clientY - d.y);
            }}
            onPointerUp={() => { drag.current = null; }}
            onPointerLeave={() => { drag.current = null; }}
          >
            <div className="flex min-h-full min-w-full items-center justify-center" style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}>
              {photos[index] && <img src={photos[index]} alt={name} draggable={false} className="h-full w-full select-none object-contain" />}
            </div>
          </div>
          {photos.length > 1 && zoom === 1 && (
            <>
              <button type="button" className={cn(iconBtn, "absolute left-3 top-1/2 -translate-y-1/2")} aria-label={tr("shPrevPhoto")} onClick={() => setIndex((index - 1 + photos.length) % photos.length)}><ChevronLeft className="h-5 w-5" /></button>
              <button type="button" className={cn(iconBtn, "absolute right-3 top-1/2 -translate-y-1/2")} aria-label={tr("shNextPhoto")} onClick={() => setIndex((index + 1) % photos.length)}><ChevronRight className="h-5 w-5" /></button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
