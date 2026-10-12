import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Cat, CheckCircle2, ChevronLeft, ChevronRight, Dog, Minus, PackageCheck, PawPrint, Plus, RotateCcw, ShoppingBag, ShoppingCart, Truck, ZoomIn } from "lucide-react";
import { cn } from "../../lib/utils";
import { MAX_PER_ITEM, useCart } from "../../lib/cart";
import { formatLKR, getProduct, getShopSettings, listProducts, productName, type ShopProduct, type ShopSettings } from "../../lib/shop-api";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { EmptyState, Skeleton } from "../ui/page";
import { FloatingCartButton, ProductCard, ProductImage, QtyStepper, useShopTr } from "./ShopUI";

/**
 * One product: zoomable photos, name, price, details, quantity and Add to cart,
 * then similar items. Reached by tapping a product in the shop; the cart itself
 * lives on the shop tab (?tab=shop&cart=1 opens it).
 */
export function ProductPage({ productId, onBack }: { productId: string; onBack: () => void }) {
  const { tr, language } = useShopTr();
  const navigate = useNavigate();
  const [product, setProduct] = useState<ShopProduct | null | undefined>(undefined);
  const [similar, setSimilar] = useState<ShopProduct[] | null>(null);
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [photo, setPhoto] = useState(0);
  const [qty, setQty] = useState(1);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [added, setAdded] = useState<number | null>(null);
  const [cartProducts, setCartProducts] = useState<ShopProduct[]>([]);
  const { lines, add, reload } = useCart();

  useEffect(() => {
    reload();
    setProduct(undefined); setSimilar(null); setPhoto(0); setQty(1);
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
          setSimilar(ranked.slice(0, 8));
          setCartProducts(all);
        }).catch(() => setSimilar([]));
      })
      .catch(() => { if (active) setProduct(null); });
    getShopSettings().then((s) => { if (active) setSettings(s); }).catch(() => undefined);
    return () => { active = false; };
  }, [productId, reload]);

  const photos = useMemo(() => (product?.photos?.length ? product.photos : product?.thumbnail ? [product.thumbnail] : []), [product]);
  const inCart = lines.find((l) => l.productId === productId)?.qty ?? 0;

  const back = (
    <button type="button" onClick={onBack} className="mb-3 inline-flex min-h-[40px] items-center gap-1.5 py-2 pr-3 text-sm font-medium text-accent-subtle hover:text-accent">
      <ArrowLeft className="h-4 w-4" />{tr("shBackToShop")}
    </button>
  );

  if (product === undefined) {
    return (
      <div className="animate-in">
        {back}
        <div className="grid gap-6 lg:grid-cols-2"><Skeleton className="aspect-square rounded-2xl" /><div className="space-y-3"><Skeleton className="h-8 w-2/3" /><Skeleton className="h-6 w-1/3" /><Skeleton className="h-40 w-full" /></div></div>
      </div>
    );
  }
  if (product === null) {
    return (
      <div className="animate-in">
        {back}
        <section className="rounded-2xl border border-border bg-surface shadow-xs">
          <EmptyState icon={ShoppingBag} title={tr("shProductNotFound")} description={tr("shProductNotFoundDesc")} action={<Button onClick={onBack}>{tr("shBackToShop")}</Button>} />
        </section>
      </div>
    );
  }

  const name = productName(product, language);
  const out = product.stock < 1;
  const room = Math.max(0, Math.min(MAX_PER_ITEM, product.stock) - inCart);
  const speciesLabel = tr(product.species === "dog" ? "shDogs" : product.species === "cat" ? "shCats" : "shAllPets");
  const SpeciesIcon = product.species === "dog" ? Dog : product.species === "cat" ? Cat : PawPrint;

  const addToCart = () => {
    const n = Math.min(qty, room);
    if (n < 1) return;
    add(product.id, n, product.stock);
    setQty(1);
    setAdded(n);
  };
  const cartCount = lines.reduce((sum, l) => sum + l.qty, 0);
  const cartTotal = lines.reduce((sum, l) => sum + (cartProducts.find((p) => p.id === l.productId)?.price ?? (l.productId === product.id ? product.price : 0)) * l.qty, 0);

  return (
    <div className="animate-in">
      {back}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-10">
        {/* Photos */}
        <div>
          <ZoomableImage
            src={photos[photo]}
            alt={name}
            category={product.category}
            onOpen={() => photos.length && setZoomOpen(true)}
          />
          {photos.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {photos.map((src, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setPhoto(i)}
                  aria-label={`${tr("shPhoto")} ${i + 1}`}
                  aria-pressed={i === photo}
                  className={cn("h-16 w-16 shrink-0 overflow-hidden rounded-xl ring-2 transition sm:h-20 sm:w-20", i === photo ? "ring-primary" : "ring-transparent opacity-80 hover:opacity-100")}
                >
                  <img src={src} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Buying */}
        <div className="flex flex-col">
          <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-primary">
            <span>{tr(`shCat_${product.category}`)}</span>
            <span aria-hidden="true" className="text-accent-faint">•</span>
            <span className="inline-flex items-center gap-1"><SpeciesIcon className="h-3.5 w-3.5" />{speciesLabel}</span>
          </p>
          <h2 className="mt-1.5 text-xl font-bold leading-snug text-[#0e3b43] dark:text-accent sm:text-2xl">{name}</h2>
          <p className="mt-2 text-2xl font-bold text-primary">{formatLKR(product.price, language)}</p>
          <p className={cn("mt-1 inline-flex items-center gap-1.5 text-sm font-medium", out ? "text-danger-fg" : product.stock <= 5 ? "text-[#b45309] dark:text-warning-fg" : "text-[#17734f] dark:text-success-fg")}>
            <PackageCheck className="h-4 w-4" />
            {out ? tr("shOutOfStock") : product.stock <= 5 ? tr("shOnlyLeft").replace("{n}", String(product.stock)) : tr("shInStock")}
          </p>

          <div className="mt-5 rounded-2xl border border-border bg-surface p-4 shadow-xs">
            {!out && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-accent">{tr("shQuantity")}</span>
                <QtyStepper value={Math.min(qty, Math.max(1, room))} onChange={setQty} max={Math.max(1, room)} />
              </div>
            )}
            <Button className="mt-4 h-12 w-full rounded-full text-[15px]" disabled={out || room < 1} onClick={addToCart}>
              <ShoppingCart />{out ? tr("shOutOfStock") : room < 1 ? tr("shMaxInCart") : `${tr("shAddToCart")} · ${formatLKR(product.price * Math.min(qty, Math.max(1, room)), language)}`}
            </Button>
            {inCart > 0 && (
              <button type="button" onClick={() => navigate("/pets/shop/checkout")} className="mt-3 flex w-full items-center justify-center gap-1.5 py-1 text-sm font-semibold text-primary hover:underline">
                <ShoppingCart className="h-4 w-4" />{tr("shInYourCart").replace("{n}", String(inCart))} · {tr("shViewCart")}
              </button>
            )}
            {settings && (
              <p className="mt-3 flex items-start gap-2 border-t border-border pt-3 text-xs text-accent-subtle">
                <Truck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                {settings.deliveryFee === 0
                  ? tr("shDeliveryFreeAll")
                  : settings.freeDeliveryOver > 0
                    ? tr("shDeliveryLine").replace("{fee}", formatLKR(settings.deliveryFee, language)).replace("{amount}", formatLKR(settings.freeDeliveryOver, language))
                    : tr("shDeliveryFlat").replace("{fee}", formatLKR(settings.deliveryFee, language))}
              </p>
            )}
          </div>

          <section className="mt-6">
            <h2 className="text-base font-bold text-[#0e3b43] dark:text-accent">{tr("shDetails")}</h2>
            {product.description
              ? <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-accent-muted">{product.description}</p>
              : <p className="mt-2 text-sm text-accent-faint">{tr("shNoDescription")}</p>}
            <dl className="mt-4 divide-y divide-border rounded-xl border border-border text-sm">
              <div className="flex justify-between gap-3 px-4 py-2.5"><dt className="text-accent-subtle">{tr("shCategory")}</dt><dd className="font-medium text-accent">{tr(`shCat_${product.category}`)}</dd></div>
              <div className="flex justify-between gap-3 px-4 py-2.5"><dt className="text-accent-subtle">{tr("shSuitableFor")}</dt><dd className="font-medium text-accent">{speciesLabel}</dd></div>
            </dl>
          </section>
        </div>
      </div>

      {/* Similar items */}
      {similar === null ? (
        <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-56 rounded-2xl" />)}</div>
      ) : similar.length > 0 ? (
        <section className="mt-10">
          <h2 className="mb-3 text-lg font-bold text-[#0e3b43] dark:text-accent">{tr("shSimilar")}</h2>
          <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
            {similar.map((p) => (
              <ProductCard key={p.id} product={p} inCart={lines.find((l) => l.productId === p.id)?.qty ?? 0} onOpen={() => navigate(`/pets/shop/product/${p.id}`)} />
            ))}
          </ul>
        </section>
      ) : null}

      <FloatingCartButton count={cartCount} onClick={() => navigate("/pets/shop/checkout")} />

      {/* Added: carry on shopping, or go to the cart. */}
      <Dialog open={added !== null} onOpenChange={(o) => { if (!o) setAdded(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-[#dff4ec] text-[#17734f] dark:bg-success/15 dark:text-success-fg"><CheckCircle2 className="h-6 w-6" /></div>
            <DialogTitle>{tr("shAddedTitle")}</DialogTitle>
            <DialogDescription>{tr("shCartNow").replace("{n}", String(cartCount)).replace("{amount}", formatLKR(cartTotal, language))}</DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-border p-3">
            <span className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-surface-secondary"><ProductImage src={product.thumbnail || photos[0]} category={product.category} alt="" className="h-full w-full" /></span>
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-sm font-semibold text-accent">{name}</p>
              <p className="text-xs text-accent-subtle">{added} × {formatLKR(product.price, language)}</p>
            </div>
          </div>
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="secondary" className="h-11 flex-1 rounded-full" onClick={() => { setAdded(null); navigate("/pets?tab=shop"); }}><ShoppingBag />{tr("shContinueShopping")}</Button>
            <Button className="h-11 flex-1 rounded-full" onClick={() => { setAdded(null); navigate("/pets/shop/checkout"); }}><ShoppingCart />{tr("shViewCart")}</Button>
          </div>
        </DialogContent>
      </Dialog>

      <ZoomViewer open={zoomOpen} photos={photos} start={photo} name={name} onClose={(i) => { setZoomOpen(false); setPhoto(i); }} />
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
      className={cn("group relative block aspect-square w-full overflow-hidden rounded-2xl border border-border bg-surface-secondary", src && "cursor-zoom-in")}
    >
      {src ? (
        <img
          src={src}
          alt={alt}
          draggable={false}
          style={{ transformOrigin: origin, transform: canHover && hover ? "scale(2.2)" : "scale(1)" }}
          className="h-full w-full object-cover transition-transform duration-150 ease-out"
        />
      ) : (
        <ProductImage category={category} alt={alt} className="h-full w-full" />
      )}
      {src && (
        <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-surface/90 px-3 py-1.5 text-xs font-semibold text-accent shadow-sm transition-opacity group-hover:opacity-0">
          <ZoomIn className="h-3.5 w-3.5" />{tr(canHover ? "shHoverZoom" : "shTapZoom")}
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
