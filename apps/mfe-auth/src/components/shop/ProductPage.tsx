import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useIsPhone } from "../../lib/use-phone";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, BicepsFlexed, Bone, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Expand, ClipboardList, Droplet, FileText, Heart, Leaf, Loader2, Minus,
  PackageCheck, PawPrint, Plus, RotateCcw, Settings, ShieldCheck, ShoppingBag, ShoppingCart, Sparkles, Star, Truck, Utensils, Wheat, Zap, ZoomIn, type LucideIcon,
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
import { CategoryBadge, FloatingCartButton, ProductCard, ProductImage, QtyStepper, Stars, useQuickAdd, useShopTr } from "./ShopUI";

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
  const [tab, setTab] = useState<Tab>("details");
  const [zoomOpen, setZoomOpen] = useState(false);
  const [added, setAdded] = useState<number | null>(null);
  const [cartProducts, setCartProducts] = useState<ShopProduct[]>([]);
  const { lines, add, reload } = useCart();
  const quickAdd = useQuickAdd();
  const saved = useWishlist((s) => s.ids.includes(productId));
  const toggleSaved = useWishlist((s) => s.toggle);
  const similarRow = useRef<HTMLUListElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const isPhone = useIsPhone();
  const [openPanel, setOpenPanel] = useState<string | null>(null);
  const [fullText, setFullText] = useState(false);

  const loadReviews = useCallback(() => {
    listReviews(productId).then(setReviews).catch(() => setReviews({ reviews: [], breakdown: [], canReview: false }));
  }, [productId]);

  useEffect(() => {
    reload();
    setProduct(undefined); setSimilar(null); setReviews(null); setPhoto(0); setQty(1); setTab("details");
    window.scrollTo({ top: 0 });
    let active = true;
    getProduct(productId)
      .then((p) => {
        if (!active) return;
        setProduct(p);
        // Same kind of item for the same pet first, then other things for that
        // pet, then the same kind of item for other pets (a cat collar is a poor
        // first suggestion next to a dog bowl).
        listProducts().then((all) => {
          if (!active) return;
          const fits = (x: ShopProduct) => p.species === "all" || x.species === "all" || x.species === p.species;
          const others = all.filter((x) => x.id !== p.id && x.stock > 0);
          const ranked = [
            ...others.filter((x) => x.category === p.category && fits(x)),
            ...others.filter((x) => x.category !== p.category && fits(x)),
            ...others.filter((x) => x.category === p.category && !fits(x)),
          ];
          setSimilar(ranked.slice(0, 10));
          setCartProducts(all);
        }).catch(() => setSimilar([]));
      })
      .catch(() => { if (active) setProduct(null); });
    getShopSettings().then((s) => { if (active) setSettings(s); }).catch(() => undefined);
    loadReviews();
    // "Rate" from My orders lands on the reviews tab.
    if (window.location.hash === "#reviews") setTab("reviews");
    return () => { active = false; };
  }, [productId, reload, loadReviews]);

  const photos = useMemo(() => (product?.photos?.length ? product.photos : product?.thumbnail ? [product.thumbnail] : []), [product]);
  const inCart = lines.find((l) => l.productId === productId)?.qty ?? 0;

  const back = (
    <button type="button" onClick={onBack} className="inline-flex min-h-[40px] items-center gap-2 py-2 pr-3 text-[14px] font-medium text-[#0e3b43] hover:text-primary dark:text-accent">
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
  // Admin-written highlights; without them, the one fact every product has.
  const highlights = product.highlights?.length
    ? product.highlights
    : [{ icon: "paw" as const, title: tr("shSuitableFor"), detail: speciesLabel }];
  const scrollSimilar = (dir: 1 | -1) => similarRow.current?.scrollBy({ left: dir * similarRow.current.clientWidth * 0.8, behavior: "smooth" });
  const openReviews = () => { setTab("reviews"); tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };

  const tabs: Array<{ key: Tab; icon: LucideIcon; label: string }> = [
    { key: "details", icon: ClipboardList, label: tr("shProductDetails") },
    { key: "feeding", icon: Utensils, label: tr("shFeedingGuide") },
    { key: "ingredients", icon: Leaf, label: tr("shIngredients") },
    { key: "reviews", icon: Star, label: tr("shReviews") },
  ];
  const textPanel = (title: string, body: string | undefined, empty: string) => (
    <div className="rounded-2xl bg-[#f1f8f5] p-5 dark:bg-surface-secondary sm:p-6">
      <h3 className="text-[17px] font-bold text-[#0e3b43] dark:text-accent">{title}</h3>
      {body
        ? <p className="mt-3 whitespace-pre-line text-[14px] leading-[1.7] text-[#4b6475] dark:text-accent-muted">{body}</p>
        : <p className="mt-3 text-[14px] text-accent-faint">{empty}</p>}
    </div>
  );

  const addedDialog = (
    <>
      {/* Added: carry on shopping, or go to the cart. */}
      <Dialog open={added !== null} onOpenChange={(o) => { if (!o) setAdded(null); }}>
        <DialogContent className="max-w-md rounded-3xl max-sm:p-5">
          <DialogHeader>
            <div className="mb-1 flex h-11 w-11 items-center justify-center rounded-full bg-success text-white"><CheckCircle2 className="h-6 w-6" /></div>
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
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <Button variant="outline" className="h-auto min-h-12 whitespace-normal rounded-full border-2 border-[#1b6f5e] px-3 py-2 text-center text-[14px] font-semibold leading-tight text-[#1b6f5e] hover:bg-primary/5 dark:border-primary dark:text-primary" onClick={() => { setAdded(null); navigate("/pets?tab=shop"); }}><ShoppingBag />{tr("shContinueShopping")}</Button>
            <Button className="h-auto min-h-12 whitespace-normal rounded-full bg-[#1b6f5e] px-3 py-2 text-center text-[14px] font-semibold leading-tight hover:bg-[#165d4f] dark:bg-primary" onClick={() => { setAdded(null); navigate("/pets/shop/checkout"); }}><ShoppingCart />{tr("shViewCart")}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );

  if (isPhone) {
    const specs = [
      [tr("shBrand"), product.brand],
      [tr("phSize"), product.size],
      [tr("phSuitableFor"), speciesLabel],
      [tr("phCategory"), null],
    ] as const;
    const accordion = (key: string, icon: LucideIcon, title: string, body: ReactNode) => (
      <div className="overflow-hidden rounded-2xl bg-[#f1f8f5] dark:bg-surface-secondary">
        <button type="button" aria-expanded={openPanel === key} onClick={() => setOpenPanel(openPanel === key ? null : key)} className="flex min-h-12 w-full items-center gap-3 px-3.5 text-left">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#dceee6] text-[#1d8a76] dark:bg-primary/15 dark:text-primary">{(() => { const I = icon; return <I className="h-4 w-4" />; })()}</span>
          <span className="flex-1 text-[14px] font-medium text-[#0e3b43] dark:text-accent">{title}</span>
          <ChevronDown className={cn("h-5 w-5 text-accent-subtle transition-transform", openPanel === key && "rotate-180")} />
        </button>
        {openPanel === key && <div className="px-3.5 pb-3.5 text-[13.5px] leading-relaxed text-[#4b6475] dark:text-accent-muted">{body}</div>}
      </div>
    );
    const phoneTabs: Array<{ key: Tab; label: string; icon: LucideIcon }> = [
      { key: "details", label: tr("phDescription"), icon: FileText },
      ...(product.feedingGuide ? [{ key: "feeding" as const, label: tr("shFeedingGuide"), icon: Utensils }] : []),
      { key: "ingredients", label: tr("phSpecifications"), icon: Settings },
      { key: "reviews", label: tr("shReviews"), icon: Star },
    ];
    const perOrder = settings ? (settings.deliveryFee === 0 ? tr("ppFreeDelivery") : tr("ppPerOrder").replace("{fee}", formatLKR(settings.deliveryFee, language))) : null;
    // "SathSuwā Dog Food Product Page.png": photo | thumbnail rail | name, rating, price, highlights; quantity + Add to cart;
    // the delivery / secure-checkout strip; pill tabs over one content card; the "Happy Pets" banner.
    return (
      <div className="animate-in -mx-4 -mt-20 space-y-3 bg-gradient-to-b from-[#f3fcf8] to-transparent bg-[length:100%_320px] bg-no-repeat px-4 pt-20 dark:from-surface">
        {/* One product card in reading order: the photo (stock, heart, zoom), thumbnails, then name, rating,
            price and highlights, and a full-width quantity + Add to cart row. */}
        <section className="overflow-hidden rounded-[22px] border border-[#e8f0ed] bg-surface shadow-[0_4px_16px_rgba(14,59,67,0.06)] dark:border-border">
          <div className="relative bg-white dark:bg-surface-secondary">
            <button type="button" onClick={() => photos.length && setZoomOpen(true)} className="block h-[240px] w-full" aria-label={tr("shZoomOpen")}>
              {photos[photo]
                ? <img src={photos[photo]} alt={name} className="h-full w-full object-contain p-3" />
                : <ProductImage category={product.category} alt={name} className="h-full w-full" />}
            </button>
            <span className={cn("absolute left-3 top-3 inline-flex max-w-[60%] items-center gap-1 rounded-full py-0.5 pl-0.5 pr-2.5 text-xs font-medium text-white", out ? "bg-danger" : product.stock <= 5 ? "bg-warning" : "bg-[#22a35a]")}>
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/25"><Check className="h-3 w-3" strokeWidth={3} /></span><span className="truncate">{stockText}</span>
            </span>
            <button type="button" aria-pressed={saved} aria-label={tr(saved ? "shUnsave" : "shSave")} onClick={() => toggleSaved(product.id)} className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#1b6f5e] shadow-[0_2px_8px_rgba(14,59,67,0.12)] dark:bg-surface dark:text-primary">
              <Heart className={cn("h-5 w-5", saved && "fill-current")} />
            </button>
            {photos.length > 0 && (
              <button type="button" onClick={() => setZoomOpen(true)} aria-label={tr("shZoomOpen")} className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#0e3b43] shadow-sm dark:bg-surface dark:text-accent"><Expand className="h-4 w-4" /></button>
            )}
          </div>
          {photos.length > 1 && (
            <div className="flex gap-2 overflow-x-auto px-3.5 pt-3 [scrollbar-width:none]">
              {photos.map((src, i) => (
                <button key={i} type="button" onClick={() => setPhoto(i)} aria-label={`${tr("shPhoto")} ${i + 1}`} aria-pressed={i === photo} className={cn("h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 bg-white", i === photo ? "border-[#1b6f5e] dark:border-primary" : "border-[#e3ece9] dark:border-border")}>
                  <img src={src} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}

          <div className="p-3.5">
            <h1 className="text-[17px]/[1.3] font-bold text-[#0d2a4a] [overflow-wrap:anywhere] dark:text-accent">{name}</h1>
            {product.brand || product.size ? <p className="mt-0.5 text-[13px] text-[#5a6678] dark:text-accent-subtle">{[product.brand, product.size].filter(Boolean).join(" · ")}</p> : null}
            {product.ratingCount ? (
              <button type="button" onClick={openReviews} className="mt-1 inline-flex min-h-7 items-center gap-1 text-[13px] text-[#2d3b55] dark:text-accent-muted">
                <Star className="h-4 w-4 text-[#f5a524]" fill="currentColor" strokeWidth={0} />
                <span className="font-medium">{product.ratingAvg?.toFixed(1)}</span>
                <span className="text-[#5a6678] dark:text-accent-subtle">{product.ratingCount === 1 ? tr("ppReview1") : tr("ppReviews").replace("{n}", String(product.ratingCount))}</span>
              </button>
            ) : null}
            <p className="mt-1.5 text-[22px] font-bold leading-tight text-[#17806a] dark:text-primary">{formatLKR(product.price, language)}</p>
            <ul className="mt-2.5 flex flex-wrap gap-1.5">
              {highlights.slice(0, 4).map((h) => {
                const Icon = HIGHLIGHT_ICON[h.icon] ?? PawPrint;
                return (
                  <li key={h.title} className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#e6f5ee] py-1 pl-2 pr-2.5 text-xs text-[#1f2f45] dark:bg-primary/10 dark:text-accent">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[#1b7a5c] dark:text-primary" strokeWidth={2.2} />
                    <span className="min-w-0 truncate">{h.title}{h.detail && !product.highlights?.length ? `: ${h.detail}` : ""}</span>
                  </li>
                );
              })}
            </ul>

            <div className="mt-3.5 flex items-center gap-2.5 border-t border-[#eef3f1] pt-3.5 dark:border-border">
              {!out && (
                <span className="inline-flex h-12 shrink-0 items-center rounded-full border border-[#dbe5e1] bg-surface dark:border-border">
                  <button type="button" aria-label={tr("shLess")} disabled={qty <= 1} onClick={() => setQty(qty - 1)} className="flex h-12 w-10 items-center justify-center text-[#1b6f5e] disabled:opacity-40 dark:text-primary"><Minus className="h-4 w-4" /></button>
                  <span className="min-w-[2ch] text-center text-[15px] font-semibold tabular-nums text-[#0e3b43] dark:text-accent" aria-live="polite">{Math.min(qty, Math.max(1, room))}</span>
                  <button type="button" aria-label={tr("shMore")} disabled={qty >= Math.max(1, room)} onClick={() => setQty(qty + 1)} className="flex h-12 w-10 items-center justify-center text-[#1b6f5e] disabled:opacity-40 dark:text-primary"><Plus className="h-4 w-4" /></button>
                </span>
              )}
              <button type="button" disabled={out || room < 1} onClick={addToCart} className="inline-flex min-h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-[#1b6f5e] px-3 py-2 text-center text-[15px] font-semibold leading-tight text-white shadow-[0_6px_14px_rgba(27,111,94,0.25)] disabled:bg-surface-tertiary disabled:text-accent-faint disabled:shadow-none dark:bg-primary">
                <ShoppingCart className="h-5 w-5 shrink-0" /><span>{out ? tr("shOutOfStock") : room < 1 ? tr("shMaxInCart") : tr("shAddToCart")}</span>
              </button>
            </div>
            {inCart > 0 && (
              <button type="button" onClick={() => navigate("/pets/shop/checkout")} className="mt-1.5 flex min-h-8 items-center gap-1.5 text-[13px] font-semibold text-primary">
                <ShoppingCart className="h-4 w-4" />{tr("shInYourCart").replace("{n}", String(inCart))} · {tr("shViewCart")}
              </button>
            )}
          </div>
        </section>

        {/* Delivery | Secure checkout */}
        <section className="grid grid-cols-2 items-center rounded-[22px] bg-[#e6f5ee] px-2.5 py-2.5 dark:bg-surface">
          <div className="flex min-w-0 items-center gap-2 border-r border-[#c9e3d8] pr-2 dark:border-border">
            <Truck className="h-6 w-6 shrink-0 text-[#1b6f5e] dark:text-primary" strokeWidth={1.7} />
            <span className="min-w-0">
              <span className="block text-[13px] font-semibold text-[#14532d] dark:text-accent">{tr("ppDelivery")}</span>
              <span className="block text-xs leading-snug text-[#2d3b55] dark:text-accent-subtle">{perOrder ?? "—"}</span>
            </span>
          </div>
          <div className="flex min-w-0 items-center gap-2 pl-2.5">
            <ShieldCheck className="h-6 w-6 shrink-0 text-[#1b6f5e] dark:text-primary" strokeWidth={1.7} />
            <span className="min-w-0">
              <span className="block text-[13px] font-semibold text-[#14532d] dark:text-accent">{tr("ppSecure")}</span>
              <span className="block text-xs leading-snug text-[#2d3b55] dark:text-accent-subtle">{tr("ppSecureSub")}</span>
            </span>
          </div>
        </section>

        {/* Pill tabs over one content card */}
        <div ref={tabsRef} className="scroll-mt-20 space-y-2">
          <div role="tablist" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none]">
            {phoneTabs.map((t) => {
              const on = tab === t.key;
              const Icon = t.icon;
              return (
                <button key={t.key} type="button" role="tab" aria-selected={on} onClick={() => setTab(t.key)} className={cn("inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[12.5px] font-medium transition-colors", on ? "border-transparent bg-[#1b6f5e] font-semibold text-white shadow-sm dark:bg-primary" : "border-[#e3ece9] bg-surface text-[#1f2f45] dark:border-border dark:text-accent")}>
                  <Icon className={cn("h-[15px] w-[15px] shrink-0", on ? "text-white" : "text-[#1f2f45] dark:text-accent")} />{t.label}
                </button>
              );
            })}
          </div>
          <div className="rounded-[22px] border border-[#e8f0ed] bg-surface p-4 shadow-[0_2px_12px_rgba(14,59,67,0.04)] dark:border-border">
            {tab === "details" && (
              <div className="space-y-2.5">
                <div>
                  <p className={cn("whitespace-pre-line text-[13.5px] leading-[1.6] text-[#1f2f45] dark:text-accent-muted", !fullText && "line-clamp-6")}>{product.description || tr("shNoDescription")}</p>
                  {(product.description?.length ?? 0) > 260 && (
                    <button type="button" onClick={() => setFullText((v) => !v)} className="mt-0.5 inline-flex min-h-8 items-center gap-0.5 text-[13px] font-semibold text-[#1b6f5e] dark:text-primary">{tr(fullText ? "phReadLess" : "phReadMore")}<ChevronDown className={cn("h-4 w-4 transition-transform", fullText && "rotate-180")} /></button>
                  )}
                </div>
                {product.benefits?.length ? accordion("benefits", Sparkles, tr("phKeyBenefits"), (
                  <ul className="space-y-2">
                    {product.benefits.map((b) => { const Icon = HIGHLIGHT_ICON[b.icon] ?? PawPrint; return <li key={b.label} className="flex items-center gap-2.5"><Icon className="h-4 w-4 shrink-0 text-[#1d8a76] dark:text-primary" />{b.label}</li>; })}
                  </ul>
                )) : null}
                {product.ingredients ? accordion("ingredients", Leaf, tr("shIngredients"), <p className="whitespace-pre-line">{product.ingredients}</p>) : null}
              </div>
            )}
            {tab === "feeding" && <p className="whitespace-pre-line text-[14px] leading-[1.6] text-[#1f2f45] dark:text-accent-muted">{product.feedingGuide || tr("shNoFeedingGuide")}</p>}
            {tab === "ingredients" && (
              <dl className="divide-y divide-border overflow-hidden rounded-2xl border border-[#e3efea] text-[13.5px] dark:border-border">
                {specs.map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <dt className="text-accent-subtle">{label}</dt>
                    <dd className="min-w-0 text-right font-medium text-accent">{value ?? <CategoryBadge product={product} className="pr-0" />}</dd>
                  </div>
                )).filter((_, i) => specs[i][1] !== undefined && specs[i][1] !== "")}
                {product.ingredients ? <div className="px-3.5 py-2.5"><dt className="text-accent-subtle">{tr("shIngredients")}</dt><dd className="mt-1 whitespace-pre-line text-accent">{product.ingredients}</dd></div> : null}
              </dl>
            )}
            {tab === "reviews" && <ReviewsPanel productId={product.id} reviews={reviews} avg={product.ratingAvg} count={product.ratingCount ?? 0} onPosted={() => { loadReviews(); getProduct(product.id).then(setProduct).catch(() => undefined); }} />}
          </div>
        </div>

        {similar && similar.length > 0 && (
          <section>
            <div className="mb-2.5 flex items-center justify-between gap-3">
              <h2 className="text-[15px] font-bold text-[#0e3b43] dark:text-accent">{tr("phYouMayLike")}</h2>
              <button type="button" onClick={onBack} className="inline-flex min-h-9 items-center gap-0.5 text-[13.5px] font-medium text-[#1b6f5e] dark:text-primary">{tr("phSeeAll")}<ChevronRight className="h-4 w-4" /></button>
            </div>
            <ul className="-mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&>li]:w-[150px] [&>li]:shrink-0 [&>li]:snap-start">
              {similar.map((p) => <ProductCard key={p.id} compact product={p} onOpen={() => navigate(`/pets/shop/product/${p.id}`)} onAdd={quickAdd(p)} />)}
            </ul>
          </section>
        )}

        <FloatingCartButton count={cartCount} onClick={() => navigate("/pets/shop/checkout")} />
        {addedDialog}
        <ZoomViewer open={zoomOpen} photos={photos} start={photo} name={name} onClose={(i) => { setZoomOpen(false); setPhoto(i); }} />
      </div>
    );
  }

  return (
    <div className="animate-in">
      <div className={frame}>
        {back}
        <div className="mt-3 grid gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.15fr)] lg:gap-10">
          {/* Photos: a rail of thumbnails beside the photo (under it on phones) */}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:gap-4">
            {photos.length > 1 && (
              <div className="flex gap-2.5 overflow-x-auto pb-1 sm:flex-col sm:overflow-visible sm:pb-0">
                {photos.map((src, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setPhoto(i)}
                    aria-label={`${tr("shPhoto")} ${i + 1}`}
                    aria-pressed={i === photo}
                    className={cn("h-[62px] w-[62px] shrink-0 overflow-hidden rounded-xl border-2 bg-surface p-1 transition", i === photo ? "border-[#1d8a76] dark:border-primary" : "border-[#e3efea] hover:border-primary/40 dark:border-border")}
                  >
                    <img src={src} alt="" className="h-full w-full rounded-lg object-contain" />
                  </button>
                ))}
              </div>
            )}
            <div className="relative min-w-0 flex-1">
              <ZoomableImage src={photos[photo]} alt={name} category={product.category} onOpen={() => photos.length && setZoomOpen(true)} />
              {photos.length > 1 && (
                <>
                  <button type="button" aria-label={tr("shPrevPhoto")} onClick={() => setPhoto((photo - 1 + photos.length) % photos.length)} className="absolute left-4 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-surface text-[#0e3b43] shadow-md ring-1 ring-[#e3efea] hover:text-primary dark:text-accent dark:ring-border"><ChevronLeft className="h-5 w-5" /></button>
                  <button type="button" aria-label={tr("shNextPhoto")} onClick={() => setPhoto((photo + 1) % photos.length)} className="absolute right-4 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-surface text-[#0e3b43] shadow-md ring-1 ring-[#e3efea] hover:text-primary dark:text-accent dark:ring-border"><ChevronRight className="h-5 w-5" /></button>
                </>
              )}
            </div>
          </div>

          {/* Buying */}
          <div className="flex min-w-0 flex-col">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <CategoryBadge product={product} className="rounded-full bg-[#e6f4ee] py-1 pl-1 pr-3 dark:bg-primary/10" />
                <h1 className="mt-3 text-[22px] font-bold leading-snug text-[#0e3b43] dark:text-accent sm:text-[24px]">{name}</h1>
                {product.ratingCount ? (
                  <button type="button" onClick={openReviews} className="mt-2 inline-flex items-center gap-1.5 text-[14px] text-[#4b6475] hover:text-primary dark:text-accent-muted">
                    <Star className="h-[18px] w-[18px] text-[#f5a524]" fill="currentColor" strokeWidth={0} />
                    <span className="font-semibold text-[#0e3b43] dark:text-accent">{product.ratingAvg?.toFixed(1)}</span>
                    ({tr("shReviewsCount").replace("{n}", String(product.ratingCount))})
                  </button>
                ) : null}
              </div>
              {product.brand ? (
                <div className="hidden shrink-0 flex-col items-center justify-center rounded-3xl bg-gradient-to-br from-[#eaf6f1] to-[#dcefe7] px-7 py-4 text-center dark:from-surface-secondary dark:to-surface-tertiary sm:flex">
                  <span className="max-w-[160px] truncate font-brand text-[22px] font-bold leading-none text-[#1b5e6b] dark:text-accent">{product.brand}</span>
                  <span className="mt-1.5 text-xs font-medium text-[#1d8a76] dark:text-primary">{tr("shBrand")}</span>
                </div>
              ) : null}
            </div>
            <p className="mt-4 text-[26px] font-bold leading-none text-[#17806a] dark:text-primary">{formatLKR(product.price, language)}</p>
            <p className={cn("mt-3 inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-medium", out ? "bg-danger-light text-danger-fg" : product.stock <= 5 ? "bg-warning-light text-warning-fg" : "bg-[#e3f4ec] text-[#17734f] dark:bg-success/15 dark:text-success-fg")}>
              {out ? <PackageCheck className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4 fill-current text-[#1d8a5a] [&>path]:stroke-white dark:text-success-fg" />}{stockText}
            </p>
            {product.description ? <p className="mt-4 line-clamp-4 text-[14px] leading-[1.7] text-[#4b6475] dark:text-accent-muted">{product.description}</p> : null}

            <ul className="mt-5 grid grid-cols-2 gap-y-4 border-b border-[#e3efea] pb-5 dark:border-border sm:flex sm:flex-wrap sm:divide-x sm:divide-[#e3efea] sm:dark:divide-border">
              {highlights.map((h) => {
                const Icon = HIGHLIGHT_ICON[h.icon] ?? PawPrint;
                return (
                  <li key={h.title} className="flex items-center gap-2.5 sm:flex-1 sm:px-4 sm:first:pl-0 sm:last:pr-0">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#1d8a76] dark:bg-primary/15 dark:text-primary"><Icon className="h-5 w-5" strokeWidth={1.8} /></span>
                    <span className="min-w-0 leading-tight">
                      <span className="block text-[13px] font-semibold text-[#0e3b43] dark:text-accent">{h.title}</span>
                      {h.detail ? <span className="mt-0.5 block text-xs text-accent-subtle">{h.detail}</span> : null}
                    </span>
                  </li>
                );
              })}
            </ul>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              {!out && <QtyStepper value={Math.min(qty, Math.max(1, room))} onChange={setQty} max={Math.max(1, room)} size="lg" />}
              <Button className="h-12 flex-1 rounded-xl bg-[#1b6f5e] text-[15px] font-semibold hover:bg-[#165d4f] dark:bg-primary" disabled={out || room < 1} onClick={addToCart}>
                <ShoppingCart className="h-5 w-5" />{out ? tr("shOutOfStock") : room < 1 ? tr("shMaxInCart") : `${tr("shAddToCart")} · ${formatLKR(product.price * Math.min(qty, Math.max(1, room)), language)}`}
              </Button>
              <button
                type="button"
                aria-pressed={saved}
                onClick={() => toggleSaved(product.id)}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border-[1.5px] border-[#1d8a76] bg-surface px-6 text-[14px] font-semibold text-[#1b6f5e] transition-colors hover:bg-primary/[0.06] dark:border-primary dark:text-primary sm:w-[210px]"
              >
                <Heart className={cn("h-5 w-5", saved && "fill-current")} />{saved ? tr("shInWishlist") : tr("shAddToWishlist")}
              </button>
            </div>
            {inCart > 0 && (
              <button type="button" onClick={() => navigate("/pets/shop/checkout")} className="mt-2 flex w-fit items-center gap-1.5 py-2 text-sm font-semibold text-primary hover:underline">
                <ShoppingCart className="h-4 w-4" />{tr("shInYourCart").replace("{n}", String(inCart))} · {tr("shViewCart")}
              </button>
            )}
            {deliveryText && (
              <p className="mt-3 flex items-center gap-2.5 text-[14px] text-[#4b6475] dark:text-accent-muted">
                <Truck className="h-5 w-5 shrink-0 text-[#1d8a76] dark:text-primary" strokeWidth={1.8} />{deliveryText}
              </p>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div ref={tabsRef} className="mt-8 scroll-mt-4">
          <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-[#e3efea] [scrollbar-width:none] dark:border-border sm:gap-6">
            {tabs.map((t) => {
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t.key)}
                  className={cn(
                    "-mb-px inline-flex shrink-0 items-center gap-2.5 border-b-[3px] px-4 py-3.5 text-[14px] transition-colors sm:px-6",
                    active ? "border-[#1d8a76] font-semibold text-[#1b6f5e] dark:border-primary dark:text-primary" : "border-transparent font-medium text-[#0e3b43] hover:text-primary dark:text-accent-muted",
                  )}
                >
                  <t.icon className="h-5 w-5" strokeWidth={1.8} />{t.label}
                  {t.key === "reviews" && product.ratingCount ? <span className="text-xs font-medium text-accent-faint">({product.ratingCount})</span> : null}
                </button>
              );
            })}
          </div>

          <div className="mt-5">
            {tab === "details" && (
              <div className={cn("grid gap-4", product.benefits?.length ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : "")}>
                {textPanel(tr("shProductDetails"), product.description, tr("shNoDescription"))}
                {product.benefits?.length ? (
                  <ul className="flex flex-col justify-center gap-3 rounded-2xl bg-[#f1f8f5] p-5 dark:bg-surface-secondary sm:px-10">
                    {product.benefits.map((b) => {
                      const Icon = HIGHLIGHT_ICON[b.icon] ?? PawPrint;
                      return (
                        <li key={b.label} className="flex items-center gap-3 text-[14px] text-[#1b6f5e] dark:text-accent">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#dceee6] text-[#1d8a76] dark:bg-primary/15 dark:text-primary"><Icon className="h-[18px] w-[18px]" strokeWidth={1.9} /></span>
                          {b.label}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            )}
            {tab === "feeding" && textPanel(tr("shFeedingGuide"), product.feedingGuide, tr("shNoFeedingGuide"))}
            {tab === "ingredients" && textPanel(tr("shIngredients"), product.ingredients, tr("shNoIngredients"))}
            {tab === "reviews" && <ReviewsPanel productId={product.id} reviews={reviews} avg={product.ratingAvg} count={product.ratingCount ?? 0} onPosted={() => { loadReviews(); getProduct(product.id).then(setProduct).catch(() => undefined); }} />}
          </div>
        </div>

        {/* Similar products */}
        {similar === null ? (
          <div className="mt-8 flex gap-3 overflow-hidden">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-60 w-[190px] shrink-0 rounded-2xl" />)}</div>
        ) : similar.length > 0 ? (
          <section className="mt-8">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2.5 text-[18px] font-bold text-[#1b6f5e] dark:text-primary"><PawPrint className="h-6 w-6 fill-current" />{tr("shSimilarProducts")}</h2>
              <button type="button" onClick={onBack} className="inline-flex items-center gap-1 py-2 text-sm font-medium text-[#0e3b43] hover:text-primary dark:text-accent">{tr("viewAll")}<ArrowRight className="h-4 w-4" /></button>
            </div>
            <div className="relative">
              <ul ref={similarRow} className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 py-1 [scrollbar-width:none] [&>li]:w-[165px] [&>li]:shrink-0 [&>li]:snap-start sm:gap-4 sm:[&>li]:w-[190px]">
                {similar.map((p) => (
                  <ProductCard key={p.id} compact product={p} onOpen={() => navigate(`/pets/shop/product/${p.id}`)} onAdd={quickAdd(p)} />
                ))}
              </ul>
              <button type="button" aria-label={tr("shPrevPhoto")} onClick={() => scrollSimilar(-1)} className="absolute -left-4 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-surface text-[#0e3b43] shadow-md ring-1 ring-[#e3efea] hover:text-primary dark:text-accent dark:ring-border sm:flex"><ChevronLeft className="h-5 w-5" /></button>
              <button type="button" aria-label={tr("shNextPhoto")} onClick={() => scrollSimilar(1)} className="absolute -right-4 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-surface text-[#0e3b43] shadow-md ring-1 ring-[#e3efea] hover:text-primary dark:text-accent dark:ring-border sm:flex"><ChevronRight className="h-5 w-5" /></button>
            </div>
          </section>
        ) : null}
      </div>

      <FloatingCartButton count={cartCount} onClick={() => navigate("/pets/shop/checkout")} />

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
                <span className="text-[40px] font-bold leading-none text-[#0e3b43] dark:text-accent">{avg.toFixed(1)}</span>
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
            <p className="text-[15px] font-semibold text-[#0e3b43] dark:text-accent">{tr("shNoReviews")}</p>
          )}
          <p className="mt-4 flex items-start gap-2 text-xs text-accent-subtle"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#1d8a76] dark:text-primary" />{count > 0 ? tr("shVerifiedBuyers") : tr("shNoReviewsDesc")}</p>
        </div>

        {reviews.canReview && (
          <div className="rounded-2xl border border-[#e3efea] p-5 dark:border-border">
            <h3 className="text-[15px] font-bold text-[#0e3b43] dark:text-accent">{tr("shWriteReview")}</h3>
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
            <Button className="mt-3 h-10 w-full rounded-xl" disabled={busy} onClick={() => void submit()}>{busy && <Loader2 className="animate-spin" />}{tr("shSubmitReview")}</Button>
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
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e6f4ee] text-sm font-bold text-[#1d8a76] dark:bg-primary/15 dark:text-primary">{(r.mine ? tr("shYou") : r.author || "?").charAt(0)}</span>
                    <span>
                      <span className="block text-[14px] font-semibold text-[#0e3b43] dark:text-accent">{r.mine ? tr("shYou") : r.author || tr("shOwner")}</span>
                      <span className="flex items-center gap-1 text-xs text-[#17734f] dark:text-success-fg"><CheckCircle2 className="h-3.5 w-3.5" />{tr("shVerifiedPurchase")} · {new Date(r.createdAt).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}</span>
                    </span>
                  </span>
                  <Stars value={r.rating} />
                </div>
                {r.comment ? <p className="mt-3 whitespace-pre-line text-[14px] leading-relaxed text-[#4b6475] dark:text-accent-muted">{r.comment}</p> : null}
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
      className={cn("group relative block aspect-square max-h-[420px] w-full overflow-hidden rounded-[20px] border border-[#e3efea] bg-surface dark:border-border", src && "cursor-zoom-in")}
    >
      {src ? (
        <img
          src={src}
          alt={alt}
          draggable={false}
          style={{ transformOrigin: origin, transform: canHover && hover ? "scale(2.2)" : "scale(1)" }}
          className="h-full w-full object-contain p-6 pb-9 transition-transform duration-150 ease-out"
        />
      ) : (
        <ProductImage category={category} alt={alt} className="h-full w-full" />
      )}
      {src && (
        <span className="pointer-events-none absolute bottom-2.5 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap text-xs text-accent-subtle transition-opacity group-hover:opacity-0">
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
