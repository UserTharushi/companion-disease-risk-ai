import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Cat, CreditCard, Dog, Landmark, PackageCheck, PawPrint, Search, ShoppingBag, Stethoscope, Wallet } from "lucide-react";
import { cn } from "../../lib/utils";
import { toast } from "../../lib/use-toast";
import { useCart } from "../../lib/cart";
import {
  SHOP_CATEGORIES, cancelOrder, confirmReceived, formatLKR, getShopSettings, listOrders, listProducts, sendPaymentSlip,
  type ShopCategory, type ShopOrder, type ShopProduct, type ShopSettings,
} from "../../lib/shop-api";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { EmptyState, HeroBanner, SegmentedTabs, Skeleton } from "../ui/page";
import { SortMenu } from "../ui/sort-menu";
import { confirmAction, fill } from "../ConfirmHost";
import { CardBrandLogo } from "./CardBrandLogo";
import { ShopRecommendedStrip } from "./Recommendations";
import { BankDetails, CATEGORY_ICONS, FloatingCartButton, OrderProgress, ProductCard, SlipDialog, StatusPill, useShopTr } from "./ShopUI";

type View = "shop" | "orders";
type Species = "all" | "dog" | "cat";

/**
 * Owner's pet shop: everyday care products, a cart, checkout with bank
 * transfer, and the owner's orders. Kept apart from health results on purpose
 * — nothing here is suggested by the AI risk check (see shop.models.ts).
 */
export function ShopSection() {
  const { tr, locale } = useShopTr();
  const [view, setView] = useState<View>("shop");
  const [products, setProducts] = useState<ShopProduct[] | null>(null);
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [orders, setOrders] = useState<ShopOrder[] | null>(null);
  const [category, setCategory] = useState<ShopCategory | "all">("all");
  const [species, setSpecies] = useState<Species>("all");
  const [query, setQuery] = useState("");
  const [paying, setPaying] = useState<ShopOrder | null>(null);
  const [payInfo, setPayInfo] = useState<ShopOrder | null>(null);
  const { lines, reload: reloadCart } = useCart();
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
    if (c && (SHOP_CATEGORIES as readonly string[]).includes(c)) { setView("shop"); setCategory(c as ShopCategory); }
    if (sp === "dog" || sp === "cat") setSpecies(sp);
    const next = new URLSearchParams(params);
    ["view", "category", "species"].forEach((k) => next.delete(k));
    setParams(next, { replace: true });
  }, [params, setParams]);

  const loadProducts = useCallback(() => {
    listProducts().then(setProducts).catch(() => setProducts([]));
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

  const shown = (products ?? []).filter((p) => {
    if (category !== "all" && p.category !== category) return false;
    if (species !== "all" && p.species !== "all" && p.species !== species) return false;
    const q = query.trim().toLowerCase();
    return !q || `${p.name} ${p.nameSi ?? ""} ${p.nameTa ?? ""} ${p.description}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-5 animate-in">
      <HeroBanner icon={ShoppingBag} title={tr("shTitle")} subtitle={tr("shSubtitle")}>
        <SegmentedTabs<View>
          className="mt-3"
          value={view}
          onChange={setView}
          options={[
            { value: "shop", label: tr("shTabShop") },
            { value: "orders", label: tr("shTabOrders"), count: openOrders || undefined },
          ]}
        />
      </HeroBanner>

      {view === "shop" ? (
        <>
          <div className="flex flex-col-reverse gap-3">
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] md:flex-wrap md:overflow-visible md:pb-0">
              {(["all", ...SHOP_CATEGORIES] as const).map((c) => {
                const active = category === c;
                const Icon = c === "all" ? ShoppingBag : CATEGORY_ICONS[c];
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategory(c)}
                    className={cn("inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[13px] font-semibold transition-colors", active ? "border-primary bg-primary text-primary-fg shadow-sm" : "border-border bg-surface text-[#0e3b43] hover:border-primary/40 dark:text-accent")}
                  >
                    <Icon className="h-4 w-4" />{tr(c === "all" ? "shCatAll" : `shCat_${c}`)}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1 md:max-w-md">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-faint" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={tr("shSearchPh")}
                  aria-label={tr("shSearchPh")}
                  className="h-10 w-full rounded-full border border-border bg-surface pl-10 pr-4 text-[13px] text-accent shadow-xs placeholder:text-accent-faint focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <SortMenu<Species>
                label={tr("shFor")}
                value={species}
                onChange={setSpecies}
                className="[&>span]:sr-only"
                options={[
                  { key: "all", icon: PawPrint, label: tr("shAllPets") },
                  { key: "dog", icon: Dog, label: tr("shDogs") },
                  { key: "cat", icon: Cat, label: tr("shCats") },
                ]}
              />
            </div>
          </div>

          <ShopRecommendedStrip />

          <p className="flex items-start gap-2.5 rounded-xl bg-[#eef6f4] px-4 py-3 text-xs leading-relaxed text-[#0e4c5f] dark:bg-surface-tertiary dark:text-accent-muted">
            <Stethoscope className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{tr("shNoMedicines")}
          </p>

          {products === null ? (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-64 rounded-2xl" />)}</div>
          ) : shown.length === 0 ? (
            <section className="rounded-2xl border border-border bg-surface shadow-xs">
              {products.length === 0
                ? <EmptyState icon={ShoppingBag} title={tr("shNoProducts")} description={tr("shNoProductsDesc")} />
                : <EmptyState icon={Search} title={tr("noMatches")} description={tr("noMatchesDesc")} />}
            </section>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
              {shown.map((p) => (
                <ProductCard key={p.id} product={p} inCart={lines.find((l) => l.productId === p.id)?.qty ?? 0} onOpen={() => navigate(`/pets/shop/product/${p.id}`)} />
              ))}
            </ul>
          )}

          <FloatingCartButton count={cartCount} onClick={() => navigate("/pets/shop/checkout")} />
        </>
      ) : (
        <MyOrders
          orders={orders}
          locale={locale}
          onPay={setPaying}
          onShowPayInfo={setPayInfo}
          onChanged={loadOrders}
          onShop={() => setView("shop")}
        />
      )}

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

function MyOrders({ orders, locale, onPay, onShowPayInfo, onChanged, onShop }: {
  orders: ShopOrder[] | null;
  locale: string;
  onPay: (o: ShopOrder) => void;
  onShowPayInfo: (o: ShopOrder) => void;
  onChanged: () => void;
  onShop: () => void;
}) {
  const { tr, language } = useShopTr();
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
              {(o.status === "awaiting_payment" || o.status === "payment_submitted") && (
                <Button size="sm" variant="dangerOutline" onClick={() => void cancel(o)}>{tr("shCancelOrder")}</Button>
              )}
              {o.status === "shipped" && (
                <Button size="sm" variant="success" onClick={() => void received(o)}><PackageCheck />{tr("shConfirmReceived")}</Button>
              )}
              {o.status === "awaiting_payment" && (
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
