import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { LeafBanner } from "../owner/OwnerDesk";
import { FormShell } from "../ui/form-shell";
import { ShopTiles } from "./PhoneShop";
import { tileMatches, tileOf, SHOP_TILES, type ShopTile } from "./ShopUI";
import { nameCaseOnInput } from "../../lib/name-case";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  ArrowLeft, ArrowUpDown, CalendarDays, Check, ChevronLeft, Download, History, ChevronRight, CircleCheck, CircleX, Clock, Copy, CreditCard, Eye, FileImage, Gift, Heart, ImagePlus, Info, Landmark, LayoutGrid, Loader2, MapPin, Package, Pencil, Phone, Plus, Save,
  Search, Settings, ShoppingBag, ShoppingCart, Trash2, Truck, User, Wallet, X,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { toast } from "../../lib/use-toast";
import { makeThumbnail, resizeImageFile } from "../../lib/image";
import {
  HIGHLIGHT_ICONS, SHOP_CATEGORIES, cancelOrder, createProduct, deleteProduct, formatLKR, getOrderSlip, getProduct, getShopSettings, listOrders, listProducts,
  saveShopSettings, setOrderStatus, updateProduct,
  type HighlightIcon, type OrderStatus, type ShopCategory, type ProductInput, type ShopOrder, type ShopProduct, type ShopSettings,
} from "../../lib/shop-api";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { EmptyState, Skeleton } from "../ui/page";
import { useIsPhone } from "../../lib/use-phone";
import { PhoneDetailPage, PhonePillTabs, PhoneSearch } from "../ui/role-phone";
import { AD_CARD, AD_NAVY, AD_SUB, AdminFilterMenu, AdminHero, AdminNoteCard } from "../admin/AdminPhone";
import { AdminStatCard } from "../admin/AdminOverview";
import admShopStrip from "../../assets/images/adm-shop-strip-d2.webp";
import admShopArt from "../../assets/images/adm-shop-card-d2.webp";
import { SelectField } from "../ui/select-field";
import { DateRangeFilter, FilterSelect, MoreMenu, SortHeader, inDateRange, type SortDir } from "../admin/AdminUI";
import { textareaClass } from "../boarding/StayDialogs";
import { confirmAction, fill } from "../ConfirmHost";
import { CATEGORY_ICONS, ProductImage, useShopTr } from "./ShopUI";
import { CardBrandLogo } from "./CardBrandLogo";
import { HIGHLIGHT_ICON } from "./ProductPage";

type View = "orders" | "products" | "settings";
type OrderFilter = "all" | "attention" | "open" | OrderStatus;
type PayFilter = "all" | "bank_transfer" | "card";
type SortKey = "order" | "customer" | "total" | "payment" | "status" | "date";

// Statuses in the order an order moves through them, for sorting.
const STATUS_ORDER: OrderStatus[] = ["awaiting_payment", "payment_submitted", "paid", "packed", "shipped", "delivered", "cancelled"];

/** Admin table pill (design): tinted, with a circle icon. */
const ADMIN_TONE: Record<OrderStatus, string> = {
  awaiting_payment: "bg-[#fdefdc] text-[#d97706] dark:bg-warning/15 dark:text-warning-fg",
  payment_submitted: "bg-[#e0f2fe] text-[#0369a1] dark:bg-info/15 dark:text-info-fg",
  paid: "bg-[#e3f5ec] text-[#1f9254] dark:bg-success/15 dark:text-success-fg",
  packed: "bg-[#ece8fe] text-[#6c4fd6] dark:bg-primary/15 dark:text-primary",
  shipped: "bg-[#ece8fe] text-[#6c4fd6] dark:bg-primary/15 dark:text-primary",
  delivered: "bg-[#e1ecfb] text-[#2f62b8] dark:bg-info/15 dark:text-info-fg",
  cancelled: "bg-[#fde8e8] text-[#d92d20] dark:bg-danger/15 dark:text-danger-fg",
};
const ADMIN_ICON: Record<OrderStatus, typeof Clock> = {
  awaiting_payment: Clock, payment_submitted: FileImage, paid: CircleCheck, packed: Package, shipped: Truck, delivered: Truck, cancelled: CircleX,
};
function AdminStatus({ status, small, phone }: { status: OrderStatus; small?: boolean; phone?: boolean }) {
  const { tr } = useShopTr();
  // Phone order cards follow "Mint Pet Shop Orders Dashboard.png": a submitted slip reads as a green ✓ pill.
  const greenSlip = phone && status === "payment_submitted";
  const Icon = greenSlip ? CircleCheck : ADMIN_ICON[status];
  return (
    <span className={cn("inline-flex shrink-0 items-center whitespace-nowrap rounded-full font-medium", small ? "gap-1.5 px-2.5 py-1 text-xs font-semibold" : "gap-2 px-4 py-1.5 text-[13px]", greenSlip ? ADMIN_TONE.paid : ADMIN_TONE[status])}>
      <Icon className={small ? "h-3.5 w-3.5" : "h-4 w-4"} strokeWidth={2} aria-hidden="true" />{tr(`shAdmSt_${status}`)}
    </span>
  );
}

const PAGE_SIZE = 5;

/** Badge count for the admin nav: deposit slips waiting to be checked. */
export async function shopAttentionCount(): Promise<number> {
  return listOrders("payment_submitted").then((o) => o.length).catch(() => 0);
}

export function AdminShopSection({ onAttentionChange }: { onAttentionChange?: (n: number) => void }) {
  const { tr } = useShopTr();
  const [view, setView] = useState<View>("orders");
  const [orders, setOrders] = useState<ShopOrder[] | null>(null);
  const [products, setProducts] = useState<ShopProduct[] | null>(null);
  const [settings, setSettings] = useState<ShopSettings | null>(null);

  const loadOrders = useCallback(() => { listOrders().then(setOrders).catch(() => setOrders([])); }, []);
  const loadProducts = useCallback(() => { listProducts({ all: true }).then(setProducts).catch(() => setProducts([])); }, []);
  useEffect(() => {
    loadOrders(); loadProducts();
    getShopSettings().then(setSettings).catch(() => setSettings(null));
  }, [loadOrders, loadProducts]);

  const toCheck = (orders ?? []).filter((o) => o.status === "payment_submitted").length;
  useEffect(() => { if (orders) onAttentionChange?.(toCheck); }, [orders, toCheck, onAttentionChange]);

  const tabs: Array<{ value: View; label: string; icon: typeof ShoppingCart; count?: number }> = [
    { value: "orders", label: tr("shTabOrdersAdmin"), icon: ShoppingCart, count: toCheck || undefined },
    { value: "products", label: tr("shTabProducts"), icon: Package },
    { value: "settings", label: tr("shTabSettings"), icon: Landmark },
  ];

  const isPhone = useIsPhone();
  return (
    <div className="animate-in space-y-5 max-sm:space-y-3">
      {isPhone
        ? (
          /* "SathSuwā Pet Shop Dashboard.png": art card; its button switches between orders, products and settings
             (the design's "Shop Smart"). */
          <AdminHero wide={3}
            art={admShopArt} ratio={0.3424} left={0.22} clear={0.57}
            title={tr(view === "products" ? "shProdBannerTitle" : view === "settings" ? "shTabSettings" : "shAdmTitle")}
            subtitle={tr(view === "products" ? "shProdBannerSub" : view === "settings" ? "d2ShopSettingsSub" : "d2ShopSub")}
          />
        )
        : (
          /* "Pastel Green Pet Shop Dashboard.png": the design's banner, title and line, Add Product. */
          <LeafBanner icon={<ShoppingBag className="h-9 w-9" strokeWidth={1.8} />}
            title={tr(view === "products" ? "shProdBannerTitle" : view === "settings" ? "shTabSettings" : "shAdmTitle")}
            subtitle={tr(view === "products" ? "shProdBannerSub" : view === "settings" ? "d2ShopSettingsSub" : "shAdmBannerSub")}
          />
        )}
      {settings && !settings.bankReady && (
        <p className="rounded-xl bg-warning-light px-4 py-3 text-sm text-warning-fg">{tr("shSetupFirst")}</p>
      )}

      {/* Icon tabs, as in the design (phones: the app's thin underline tabs) */}
      {isPhone ? (
        <PhonePillTabs<View>
          solid
          label={tr("shTitle")}
          value={view}
          onChange={setView}
          tabs={[
            { key: "orders", icon: ShoppingCart, label: tr("shTabOrdersAdmin"), count: toCheck || undefined },
            { key: "products", icon: Package, label: tr("d3Items"), count: products ? products.length : undefined },
            { key: "settings", icon: Settings, label: tr("shTabSettings") },
          ]}
        />
      ) : (
      <div role="tablist" aria-label={tr("shTitle")} className="flex w-full gap-1 overflow-x-auto rounded-2xl border border-[#e3efea] bg-surface p-1.5 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border sm:inline-flex sm:w-auto max-sm:rounded-full max-sm:p-1 [scrollbar-width:none]">
        {tabs.map(({ value, label, icon: Icon, count }) => {
          const active = view === value;
          return (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setView(value)}
              className={cn(
                "flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 text-[14px] font-semibold transition-colors sm:flex-none sm:gap-2 sm:px-5 sm:text-[15px] max-sm:min-h-10 max-sm:min-w-0 max-sm:whitespace-normal max-sm:rounded-full max-sm:px-2 max-sm:text-[13px] max-sm:leading-tight max-[359px]:text-[12px] max-sm:[&>svg]:h-4 max-sm:[&>svg]:w-4 max-[359px]:[&>svg]:hidden",
                active ? "bg-[#156b55] text-white shadow-sm dark:bg-primary" : "text-[#13304a] hover:bg-surface-secondary dark:text-accent",
              )}
            >
              <Icon className="h-5 w-5" strokeWidth={1.75} />{label}
              {count ? <span className={cn("rounded-full px-2 py-0.5 text-xs font-bold", active ? "bg-white/20 text-white" : "bg-primary/10 text-primary")}>{count}</span> : null}
            </button>
          );
        })}
      </div>
      )}

      {view === "orders" && <AdminOrders orders={orders} onChanged={() => { loadOrders(); loadProducts(); }} onProducts={() => setView("products")} />}
      {view === "products" && <AdminProducts products={products} onChanged={loadProducts} />}
      {view === "settings" && <AdminSettings settings={settings} onSaved={setSettings} />}
    </div>
  );
}

// ── Orders ────────────────────────────────────────────────────────────────

/** The one next step for an order, if there is one. */
function nextStep(status: OrderStatus): { to: OrderStatus; labelKey: string; icon: typeof Check } | null {
  if (status === "awaiting_payment") return { to: "paid", labelKey: "shMarkPaid", icon: Wallet };
  if (status === "paid") return { to: "packed", labelKey: "shMarkPacked", icon: Package };
  if (status === "packed") return { to: "shipped", labelKey: "shMarkShipped", icon: Truck };
  if (status === "shipped") return { to: "delivered", labelKey: "shMarkDelivered", icon: Check };
  return null;
}
const CANCELLABLE: OrderStatus[] = ["awaiting_payment", "payment_submitted", "paid", "packed"];

function AdminOrders({ orders, onChanged, onProducts }: { orders: ShopOrder[] | null; onChanged: () => void; onProducts?: () => void }) {
  const { tr, language, locale } = useShopTr();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<OrderFilter>("all");
  const [pay, setPay] = useState<PayFilter>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "date", dir: "desc" });
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<ShopOrder | null>(null);
  const [checking, setChecking] = useState<ShopOrder | null>(null);
  const [noteFor, setNoteFor] = useState<{ order: ShopOrder; kind: "reject" | "cancel" } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const value = (o: ShopOrder): string | number => {
      switch (sort.key) {
        case "order": return o.orderNumber;
        case "customer": return (o.ownerName || o.delivery.name).toLowerCase();
        case "total": return o.total;
        case "payment": return o.paymentMethod;
        case "status": return STATUS_ORDER.indexOf(o.status);
        default: return o.createdAt;
      }
    };
    const dir = sort.dir === "asc" ? 1 : -1;
    return (orders ?? [])
      .filter((o) => match(o, filter))
      .filter((o) => pay === "all" || o.paymentMethod === pay)
      .filter((o) => inDateRange(o.createdAt, from, to))
      .filter((o) => !q || [o.orderNumber, o.ownerName ?? "", o.delivery.name, o.delivery.phone, ...o.items.map((i) => i.name)].join(" ").toLowerCase().includes(q))
      .sort((a, b) => {
        const x = value(a), y = value(b);
        return (x < y ? -1 : x > y ? 1 : 0) * dir || b.createdAt.localeCompare(a.createdAt);
      });
  }, [orders, query, filter, pay, from, to, sort]);
  useEffect(() => { setPage(1); }, [query, filter, pay, from, to, sort]);
  // Keep an open details dialog in step with fresh data after an action.
  useEffect(() => { setViewing((v) => (v ? (orders ?? []).find((o) => o.id === v.id) ?? null : v)); }, [orders]);

  const isPhone = useIsPhone();
  // Phones, "All": orders grouped by what they need (newest first within each group).
  const listed = shown;
  const pages = Math.max(1, Math.ceil(listed.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = listed.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const filtered = query.trim() !== "" || filter !== "all" || pay !== "all" || from !== "" || to !== "";
  const onSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "date" || key === "total" ? "desc" : "asc" }));
  const head = (key: SortKey, labelKey: string) => <SortHeader column={key} label={tr(labelKey)} sort={sort} onSort={onSort} ariaLabel={fill(tr("sortByCol"), { col: tr(labelKey) })} />;

  async function advance(o: ShopOrder, to: OrderStatus) {
    const confirmPay = to === "paid";
    const ok = await confirmAction(confirmPay
      ? { tone: "success", title: fill(tr("cfConfirmPaymentTitle"), { order: o.orderNumber }), description: fill(tr("cfConfirmPaymentDesc"), { amount: formatLKR(o.total, language) }), confirmLabel: tr("shConfirmPayment") }
      : { tone: "primary", title: fill(tr("cfAdvanceTitle"), { order: o.orderNumber, status: tr(`shSt_${to}`) }), description: tr("cfAdvanceDesc"), confirmLabel: tr(to === "packed" ? "shMarkPacked" : to === "shipped" ? "shMarkShipped" : "shMarkDelivered") });
    if (!ok) return false;
    setBusy(o.id);
    try {
      await setOrderStatus(o.id, to);
      toast({ title: tr(`shSt_${to}`), description: o.orderNumber, variant: "success" });
      onChanged();
      return true;
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" });
      return false;
    } finally { setBusy(null); }
  }

  async function copyNumber(o: ShopOrder) {
    try {
      await navigator.clipboard.writeText(o.orderNumber);
      toast({ title: tr("shCopied"), description: o.orderNumber, variant: "success" });
    } catch {
      toast({ title: tr("actionFailed"), variant: "error" });
    }
  }

  const when = (iso: string) => {
    const d = new Date(iso);
    // Design: "12 Oct 2025" and "10:24 AM".
    const timeLocale = language === "en" ? "en-US" : locale;
    return { date: d.toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric" }), time: d.toLocaleTimeString(timeLocale, { hour: "2-digit", minute: "2-digit", hour12: true }) };
  };
  const PayIcon = ({ o }: { o: ShopOrder }) => o.paymentMethod === "card" ? <CreditCard className="h-[18px] w-[18px] shrink-0" strokeWidth={1.6} /> : <Landmark className="h-[18px] w-[18px] shrink-0" strokeWidth={1.6} />;
  const payLabel = (o: ShopOrder) => tr(o.paymentMethod === "card" ? "shAdmPayCard" : "shAdmPayBank");

  // Download: the orders matching the current filters, as a spreadsheet (CSV) for bookkeeping.
  const exportCsv = () => {
    const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [
      [tr("shColOrder"), tr("shColDate"), tr("shColCustomer"), tr("phone"), tr("shColItems"), tr("shColTotal"), tr("shColPayment"), tr("shColStatus")].map(cell).join(","),
      ...shown.map((o) => [
        o.orderNumber, new Date(o.createdAt).toISOString().slice(0, 16).replace("T", " "), o.ownerName || o.delivery.name, o.delivery.phone,
        o.items.map((i) => `${i.qty} x ${i.name}`).join("; "), o.total, payLabel(o), tr(`shAdmSt_${o.status}`),
      ].map(cell).join(",")),
    ];
    const url = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `sathsuwa-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const downloadButton = (
    <button type="button" aria-label={tr("k1DownloadOrders")} title={tr("k1DownloadOrders")} disabled={!shown.length} onClick={exportCsv}
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#dbe7e2] bg-surface text-[#13304a] shadow-[0_2px_8px_rgba(14,59,67,0.05)] outline-none hover:border-[#156b55]/60 hover:text-[#156b55] focus-visible:ring-2 focus-visible:ring-primary disabled:text-accent-faint dark:border-border dark:text-accent">
      <Download className="h-[18px] w-[18px]" />
    </button>
  );
  const grid = "lg:grid lg:grid-cols-[150px_minmax(0,1.25fr)_minmax(0,1.2fr)_110px_minmax(0,1fr)_170px_110px_120px] lg:items-center lg:gap-3";


  return (
    <section className={isPhone ? undefined /* phones: no outer panel — cards sit on the page, as in the design */ : "rounded-[20px] border border-[#e3efea] bg-surface p-3 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border sm:p-4"}>
      {/* Desktop: Total / Pending / Completed, as drawn (they also filter) */}
      {!isPhone && (
        <div className="mb-4 grid grid-cols-3 gap-3">
          <AdminStatCard tint="mint" icon={ShoppingBag} value={orders ? orders.length : "–"} label={tr("d2TotalOrders")} onClick={() => setFilter("all")} />
          <AdminStatCard tint="sun" icon={Clock} value={orders ? orders.filter((o) => match(o, "open")).length : "–"} label={tr("d2PendingOrders")} onClick={() => setFilter("open")} />
          <AdminStatCard tint="blue" icon={CircleCheck} value={orders ? orders.filter((o) => o.status === "delivered").length : "–"} label={tr("d2CompletedOrders")} onClick={() => setFilter("delivered")} />
        </div>
      )}
      {/* Filters */}
      {isPhone ? (
        <div className="space-y-3">
          {/* Four tinted tiles that also filter, then the status pills, search + Filter (payment) + export. */}
          <PhonePillTabs<OrderFilter>
            solid
            label={tr("shAllStatuses")}
            value={filter === "attention" || filter === "awaiting_payment" || filter === "payment_submitted" || filter === "paid" || filter === "packed" || filter === "shipped" ? "open" : filter}
            onChange={setFilter}
            tabs={[
              { key: "all", icon: LayoutGrid, label: tr("filterAll") },
              { key: "open", icon: Clock, tone: "text-[#f59e0b]", label: tr("phPendingShort") },
              { key: "delivered", icon: CircleCheck, tone: "text-[#22a06b]", label: tr("shAdmSt_delivered") },
              { key: "cancelled", icon: CircleX, tone: "text-[#e5484d]", label: tr("shAdmSt_cancelled") },
            ]}
          />
          <PhoneSearch value={query} onChange={setQuery} placeholder={tr("d2SearchOrders")}>
            <AdminFilterMenu
              label={tr("d2Filter")}
              active={pay !== "all" || filter === "attention"}
              groups={[
                { label: tr("shColStatus"), value: filter === "attention" ? "attention" : "any", onChange: (k) => setFilter(k === "attention" ? "attention" : "all"), options: [{ key: "any", label: tr("shAllStatuses") }, { key: "attention", label: tr("shNeedsAction") }] },
                { label: tr("shColPayment"), value: pay, onChange: (k) => setPay(k as PayFilter), options: [{ key: "all", label: tr("shAllPayments") }, { key: "bank_transfer", label: tr("shAdmPayBank") }, { key: "card", label: tr("shAdmPayCard") }] },
              ]}
            />
            {downloadButton}
          </PhoneSearch>
        </div>
      ) : (
      <div className="flex flex-wrap gap-2.5">
        <label className="relative min-w-[240px] flex-[2]">
          <span className="sr-only">{tr("shSearchOrdersPh")}</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-faint" aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr("shSearchOrdersPh")}
            className="h-11 w-full rounded-xl border border-[#dfece7] bg-surface pl-11 pr-4 text-[14px] text-accent outline-none placeholder:text-accent-faint focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 dark:border-border"
          />
        </label>
        <FilterSelect<OrderFilter> label={tr("shAllStatuses")} value={filter} onChange={setFilter} className="rounded-xl" options={[
          { value: "all", label: tr("shAllStatuses") },
          { value: "attention", label: tr("shNeedsAction") },
          ...STATUS_ORDER.map((st) => ({ value: st, label: tr(`shAdmSt_${st}`) })),
        ]} />
        <FilterSelect<PayFilter> label={tr("shAllPayments")} value={pay} onChange={setPay} className="min-w-[200px] rounded-xl" options={[
          { value: "all", label: tr("shAllPayments") },
          { value: "bank_transfer", label: tr("shAdmPayBank") },
          { value: "card", label: tr("shAdmPayCard") },
        ]} />
        <DateRangeFilter
          className="min-w-[220px] flex-1"
          from={from}
          to={to}
          onChange={(f, t) => { setFrom(f); setTo(t); }}
          locale={locale}
          labels={{ placeholder: tr("selectDateRange"), from: tr("dateFrom"), to: tr("dateTo"), clear: tr("clearDates") }}
        />
        {downloadButton}
      </div>
      )}

      {orders === null ? (
        <div className="mt-4 space-y-2.5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
      ) : shown.length === 0 ? (
        <EmptyState
          icon={Package}
          title={orders.length ? (filtered ? tr("shNoOrderMatch") : tr("shNothingToDo")) : tr("shNoOrdersAdmin")}
          description={orders.length ? (filtered ? tr("shNoOrderMatchDesc") : tr("shNothingToDoDesc")) : tr("shNoOrdersAdminDesc")}
        />
      ) : (
        <>
          {/* Column headings (wide screens) */}
          <div className={cn("mt-4 hidden rounded-xl bg-[#f3f9f7] px-4 py-2.5 text-xs font-semibold text-[#13304a] dark:bg-surface-secondary dark:text-accent-muted", grid)}>
            {head("order", "shColOrder")}{head("customer", "shColCustomer")}<span className="font-semibold">{tr("shColItems")}</span>{head("total", "shColTotal")}
            {head("payment", "shColPayment")}{head("status", "shColStatus")}{head("date", "shColDate")}<span className="font-semibold">{tr("shColActions")}</span>
          </div>
          <ul className="mt-2.5 space-y-2.5 max-sm:mt-3 max-sm:space-y-2">
            {rows.map((o) => {
              const placed = when(o.createdAt);
              const name = o.ownerName || o.delivery.name;
              const step = nextStep(o.status);
              if (isPhone) {
                // Order card (design): order number pill + status; first product photo | name, ⋮, qty • price, date,
                // payment; View order details | the next step.
                const first = o.items[0];
                const nextLabel = o.status === "payment_submitted" ? tr("shCheckPayment") : step ? tr(step.labelKey) : null;
                return (
                  <li key={o.id} className={cn(AD_CARD, "p-3")}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-[#e6f5ee] px-2.5 py-1 text-[12.5px] font-bold text-[#156b55] dark:bg-primary/15 dark:text-primary"><ShoppingBag className="h-3.5 w-3.5 shrink-0" />#{o.orderNumber}</span>
                      <AdminStatus status={o.status} small phone />
                    </div>
                    <div className="mt-2.5 flex items-start gap-3">
                      <span className="relative h-[84px] w-[84px] shrink-0 overflow-hidden rounded-[16px] bg-[#eef7f2] p-1.5 dark:bg-surface-secondary">
                        <ProductImage src={first?.thumbnail} category="accessories" alt="" className="h-full w-full object-contain" />
                        {o.items.length > 1 ? <span className="absolute bottom-1 right-1 rounded-full bg-[#156b55] px-1.5 text-[11px] font-bold text-white">+{o.items.length - 1}</span> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start gap-1">
                          <span className={cn("line-clamp-2 min-w-0 flex-1 text-[14.5px] font-bold leading-snug", AD_NAVY)}>{first?.name}</span>
                          <span className="-mr-2 -mt-1 [&_button]:h-8 [&_button]:w-7 [&_button]:border-0 [&_button]:bg-transparent [&_button]:shadow-none">
                            <MoreMenu
                              label={tr("moreActions")}
                              actions={[
                                { icon: Copy, label: tr("shCopyOrder"), onSelect: () => void copyNumber(o) },
                                CANCELLABLE.includes(o.status) ? { icon: X, label: tr("shCancelOrder"), onSelect: () => setNoteFor({ order: o, kind: "cancel" }), danger: true } : null,
                              ]}
                            />
                          </span>
                        </span>
                        {first ? <span className={cn("mt-0.5 block text-[12.5px]", AD_SUB)}>{fill(tr("d2QtyPrice"), { n: String(first.qty), price: formatLKR(o.total, language) })}</span> : null}
                        <span className={cn("mt-1 flex min-w-0 items-center gap-1.5 text-[12px]", AD_SUB)}><CalendarDays className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{placed.date} · {o.ownerName || o.delivery.name}</span></span>
                        <span className={cn("mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px]", AD_SUB)}><PayIcon o={o} /><span className="truncate">{payLabel(o)}</span></span>
                      </span>
                    </div>
                    <div className={cn("mt-2.5 grid gap-2.5", nextLabel ? "grid-cols-2" : "grid-cols-1")}>
                      <button type="button" onClick={() => setViewing(o)} className="inline-flex min-h-10 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-[#bfe3d1] bg-surface px-1.5 py-1 text-center text-[12px] font-semibold leading-tight text-[#156b55] dark:border-border dark:text-primary"><Eye className="h-3.5 w-3.5 shrink-0 max-[379px]:hidden" /><span className="min-w-0 truncate">{tr("shViewOrderDetails")}</span></button>
                      {nextLabel ? (
                        <button type="button" disabled={busy === o.id} onClick={() => (o.status === "payment_submitted" ? setChecking(o) : step && void advance(o, step.to))} className="inline-flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-full bg-[#156b55] px-2 py-1 text-center text-[12.5px] font-semibold leading-tight text-white shadow-[0_4px_10px_rgba(21,107,85,0.25)] disabled:opacity-60 dark:bg-primary">
                          {o.status === "payment_submitted" ? <Check className="h-4 w-4 shrink-0" /> : step ? <step.icon className="h-4 w-4 shrink-0" /> : null}<span className="min-w-0">{nextLabel}</span>
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              }
              return (
                <li key={o.id} className={cn("grid grid-cols-2 gap-3 rounded-xl border border-[#e3efea] bg-surface px-4 py-3.5 dark:border-border", grid)}>
                  {/* Order */}
                  <div className="col-span-2 min-w-0 lg:col-span-1">
                    <p className="flex items-center gap-1.5 text-[14px] font-semibold text-[#13304a] dark:text-accent">
                      #{o.orderNumber}
                      <button type="button" onClick={() => void copyNumber(o)} aria-label={tr("shCopyOrder")} className="rounded p-1 text-accent-faint hover:bg-surface-secondary hover:text-accent"><Copy className="h-3.5 w-3.5" /></button>
                    </p>
                    <p className="text-xs text-accent-subtle">{placed.date}, {placed.time}</p>
                  </div>
                  {/* Customer */}
                  <div className="col-span-2 flex min-w-0 items-center gap-2.5 lg:col-span-1">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-sm font-bold text-[#156b55] dark:bg-primary/15 dark:text-primary">{name.trim().charAt(0).toUpperCase() || "?"}</span>
                    <span className="min-w-0">
                      <span className="block text-[14px] font-medium leading-snug text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">{name}</span>
                      <span className="flex items-center gap-1 text-xs text-accent-subtle"><Phone className="h-3 w-3 shrink-0" /><span className="truncate">{o.delivery.phone}</span></span>
                    </span>
                  </div>
                  {/* Items */}
                  <div className="col-span-2 flex items-center gap-2 lg:col-span-1">
                    <span className="inline-flex shrink-0 gap-1 rounded-lg border border-[#e3efea] bg-surface p-1 shadow-xs dark:border-border">
                    {o.items.slice(0, 3).map((item) => (
                      <span key={item.productId} title={`${item.qty} × ${item.name}`} className="h-10 w-9 shrink-0 overflow-hidden rounded-md bg-surface-secondary">
                        <ProductImage src={item.thumbnail} category="accessories" alt={item.name} className="h-full w-full" />
                      </span>
                    ))}
                    </span>
                    {o.items.length > 3 && <span className="rounded-full bg-surface-secondary px-2 py-1 text-xs text-accent-muted">{fill(tr("shMoreItems"), { n: String(o.items.length - 3) })}</span>}
                  </div>
                  {/* Total */}
                  <p className="text-[14px] font-bold tabular-nums text-[#13304a] dark:text-accent">{formatLKR(o.total, language)}</p>
                  {/* Payment */}
                  <p className="flex min-w-0 items-center gap-2 text-[12px] text-[#3a5468] dark:text-accent-muted">
                    <PayIcon o={o} />
                    <span className="truncate">{payLabel(o)}</span>
                  </p>
                  {/* Status */}
                  <div><AdminStatus status={o.status} /></div>
                  {/* Date */}
                  <p className="hidden text-xs text-[#3a5468] dark:text-accent-muted lg:block">{placed.date}<br />{placed.time}</p>
                  {/* Actions */}
                  <div className="col-span-2 flex items-center justify-end gap-1 lg:col-span-1">
                    <Button size="sm" className="h-9 flex-1 rounded-full px-6 lg:flex-none" onClick={() => setViewing(o)}>{tr("shView")}</Button>
                    <MoreMenu
                      label={tr("moreActions")}
                      actions={[
                        { icon: Copy, label: tr("shCopyOrder"), onSelect: () => void copyNumber(o) },
                        o.status === "payment_submitted" ? { icon: Eye, label: tr("shCheckPayment"), onSelect: () => setChecking(o) } : null,
                        step ? { icon: step.icon, label: tr(step.labelKey), onSelect: () => void advance(o, step.to) } : null,
                        CANCELLABLE.includes(o.status) ? { icon: X, label: tr("shCancelOrder"), onSelect: () => setNoteFor({ order: o, kind: "cancel" }), danger: true } : null,
                      ]}
                    />
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Footer: count and pages */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 px-1">
            <p className="text-[13px] text-accent-subtle">
              {fill(tr("shShowingOrders"), { from: String((current - 1) * PAGE_SIZE + 1), to: String((current - 1) * PAGE_SIZE + rows.length), n: String(shown.length) })}
            </p>
            {pages > 1 && (
              <nav className="flex items-center gap-1.5" aria-label={tr("shColOrder")}>
                <button type="button" aria-label={tr("shPrevPage")} disabled={current === 1} onClick={() => setPage(current - 1)} className="flex h-10 w-10 items-center justify-center rounded-full border border-border text-accent disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
                {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                  <button key={n} type="button" aria-label={fill(tr("shPageN"), { n: String(n) })} aria-current={n === current ? "page" : undefined} onClick={() => setPage(n)}
                    className={cn("h-10 w-10 rounded-full text-sm font-semibold", n === current ? "bg-[#156b55] text-white dark:bg-primary" : "bg-surface-secondary text-accent hover:bg-surface-tertiary")}>{n}</button>
                ))}
                <button type="button" aria-label={tr("shNextPage")} disabled={current === pages} onClick={() => setPage(current + 1)} className="flex h-10 w-10 items-center justify-center rounded-full border border-border text-accent disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
              </nav>
            )}
          </div>
        </>
      )}

      {!isPhone && onProducts && (
        /* "Happy Shopping!" strip at the foot of the design */
        <div className="relative isolate mt-4 grid overflow-hidden rounded-[20px] bg-[#eaf7f1] dark:bg-surface-tertiary">
          <img src={admShopStrip} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 -z-10 h-full w-auto max-w-none select-none dark:opacity-50" />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 pr-[34%]">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#156b55] shadow-sm dark:bg-surface dark:text-primary"><ShoppingBag className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1 basis-48">
              <p className={cn("text-[16px] font-bold", AD_NAVY)}>{tr("d2HappyShop")}</p>
              <p className={cn("text-[13px]", AD_SUB)}>{tr("d2HappyShopSub")}</p>
            </div>
            <Button className="h-10 shrink-0 rounded-full px-5" onClick={onProducts}>{tr("shTabProducts")}<ChevronRight /></Button>
          </div>
        </div>
      )}
      {isPhone && onProducts && (
        <div className="mt-3">
          <AdminNoteCard icon={<span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#156b55] shadow-sm dark:bg-surface dark:text-primary"><ShoppingBag className="h-6 w-6" /></span>} title={tr("d2ShopNote")} sub={tr("d2ShopNoteSub")} action={tr("shTabProducts")} onClick={onProducts} />
        </div>
      )}
      <OrderDetailsDialog
        order={viewing}
        busy={busy === viewing?.id}
        onClose={() => setViewing(null)}
        onCheck={() => { if (viewing) setChecking(viewing); }}
        onAdvance={(to) => { if (viewing) void advance(viewing, to); }}
        onCancel={() => { if (viewing) setNoteFor({ order: viewing, kind: "cancel" }); }}
      />
      <CheckPaymentDialog
        order={checking}
        onClose={() => setChecking(null)}
        onConfirm={async () => { if (checking && await advance(checking, "paid")) setChecking(null); }}
        onReject={() => { if (checking) { setNoteFor({ order: checking, kind: "reject" }); setChecking(null); } }}
      />
      <NoteDialog
        target={noteFor}
        onClose={() => setNoteFor(null)}
        onSubmit={async (note) => {
          if (!noteFor) return;
          if (noteFor.kind === "reject") await setOrderStatus(noteFor.order.id, "awaiting_payment", note);
          else await cancelOrder(noteFor.order.id, note);
          toast({ title: tr(noteFor.kind === "reject" ? "shSlipReturned" : "shOrderCancelled"), description: noteFor.order.orderNumber, variant: "success" });
          setNoteFor(null);
          onChanged();
        }}
      />
    </section>
  );
}

function match(o: ShopOrder, f: OrderFilter) {
  if (f === "all") return true;
  if (f === "attention") return ["payment_submitted", "paid", "packed"].includes(o.status);
  if (f === "open") return o.status !== "delivered" && o.status !== "cancelled";
  return o.status === f;
}

/** Everything about one order, and its next step. */
function OrderDetailsDialog({ order, busy, onClose, onCheck, onAdvance, onCancel }: {
  order: ShopOrder | null;
  busy: boolean;
  onClose: () => void;
  onCheck: () => void;
  onAdvance: (to: OrderStatus) => void;
  onCancel: () => void;
}) {
  const { tr, language, locale } = useShopTr();
  const step = order ? nextStep(order.status) : null;
  const isPhone = useIsPhone();
  if (isPhone) {
    // Phones: the order as its own page (back arrow, details, the next step fixed at the bottom).
    const hasStep = order && (step || order.status === "payment_submitted" || CANCELLABLE.includes(order.status));
    return (
      <PhoneDetailPage
        open={Boolean(order)}
        title={order ? `#${order.orderNumber}` : ""}
        backLabel={tr("close")}
        onClose={onClose}
        footer={order && hasStep ? (
                <div className="grid grid-cols-2 gap-2 [&>*:only-child]:col-span-2">
                  {CANCELLABLE.includes(order.status) && <Button variant="dangerOutline" className="h-auto min-h-11 whitespace-normal rounded-full px-3 py-2 leading-tight" disabled={busy} onClick={onCancel}><X />{tr("shCancelOrder")}</Button>}
                  {order.status === "payment_submitted" && <Button variant="success" className="h-auto min-h-11 whitespace-normal rounded-full px-3 py-2 leading-tight" disabled={busy} onClick={onCheck}><Eye />{tr("shCheckPayment")}</Button>}
                  {step && <Button variant={step.to === "delivered" || step.to === "paid" ? "success" : "default"} className="h-auto min-h-11 whitespace-normal rounded-full px-3 py-2 leading-tight" disabled={busy} onClick={() => onAdvance(step.to)}>{busy ? <Loader2 className="animate-spin" /> : <step.icon />}{tr(step.labelKey)}</Button>}
                </div>
        ) : null}
      >
        {order && (
          <>
            <section className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-[#eef8f4] to-[#e1f2ea] p-3.5 dark:from-surface-secondary dark:to-surface">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface text-[#156b55] shadow-xs dark:text-primary"><ShoppingCart className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold text-[#13304a] dark:text-accent">{tr("shOrderDetails")}</p>
                <p className="flex items-center gap-1.5 text-xs text-[#3a5468] dark:text-accent-muted"><CalendarDays className="h-3.5 w-3.5 shrink-0" />{new Date(order.createdAt).toLocaleString(locale, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}</p>
              </div>
              <AdminStatus status={order.status} small />
            </section>
              {/* Items */}
              <ul className="space-y-2">
                {order.items.map((item) => (
                  <li key={item.productId} className="flex items-center gap-3 rounded-2xl border border-[#e3efea] bg-surface p-2.5 dark:border-border">
                    <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-surface-secondary">
                      <ProductImage src={item.thumbnail} category="accessories" alt={item.name} className="h-full w-full" />
                      <span className="absolute left-1 top-1 rounded-md bg-white/95 px-1 text-xs font-bold text-[#13304a] shadow-xs">{item.qty}×</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-[#13304a] dark:text-accent">{item.name}</span>
                      <span className="block text-xs text-accent-subtle">{item.qty} × {formatLKR(item.price, language)}</span>
                    </span>
                    <span className="shrink-0 text-[14px] font-bold tabular-nums text-[#156b55] dark:text-primary">{formatLKR(item.price * item.qty, language)}</span>
                  </li>
                ))}
              </ul>

              {/* Totals */}
              <dl className="rounded-2xl bg-[#f1f8f5] px-3.5 py-3 text-[14px] dark:bg-surface-secondary">
                <div className="flex items-center justify-between gap-3 py-0.5"><dt className="flex items-center gap-2 text-[#3a5468] dark:text-accent-muted"><ShoppingCart className="h-4 w-4 text-[#156b55] dark:text-primary" />{tr("shSubtotal")}</dt><dd className="tabular-nums text-accent">{formatLKR(order.subtotal, language)}</dd></div>
                <div className="flex items-center justify-between gap-3 py-0.5"><dt className="flex items-center gap-2 text-[#3a5468] dark:text-accent-muted"><Truck className="h-4 w-4 text-[#156b55] dark:text-primary" />{tr("shDelivery")}</dt><dd className="tabular-nums text-accent">{formatLKR(order.deliveryFee, language)}</dd></div>
                <div className="mt-2 flex items-center justify-between gap-3 border-t border-[#dcebe5] pt-2 dark:border-border">
                  <dt className="text-[15px] font-bold text-[#13304a] dark:text-accent">{tr("shTotal")}</dt>
                  <dd className="rounded-full bg-[#d5efe4] px-3 py-1 text-[16px] font-bold tabular-nums text-[#156b55] dark:bg-primary/15 dark:text-primary">{formatLKR(order.total, language)}</dd>
                </div>
              </dl>

              {/* Delivery and payment */}
              <div className="grid gap-2.5 min-[420px]:grid-cols-2">
                <div className="flex gap-2.5 rounded-2xl border border-[#e3efea] p-3 text-[13px] dark:border-border">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Truck className="h-[18px] w-[18px]" /></span>
                  <div className="min-w-0">
                    <p className="font-bold text-[#13304a] dark:text-accent">{tr("shDeliveryDetails")}</p>
                    <p className="mt-0.5 text-accent">{order.delivery.name}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-accent-muted"><Phone className="h-3.5 w-3.5 shrink-0" />{order.delivery.phone}</p>
                    <p className="mt-0.5 flex items-start gap-1.5 text-accent-muted"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span>{order.delivery.address}, {order.delivery.city}</span></p>
                    {order.delivery.notes ? <p className="mt-1 italic text-accent-subtle">“{order.delivery.notes}”</p> : null}
                  </div>
                </div>
                <div className="flex gap-2.5 rounded-2xl border border-[#e3efea] p-3 text-[13px] dark:border-border">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary">{order.paymentMethod === "card" ? <CreditCard className="h-[18px] w-[18px]" /> : <Landmark className="h-[18px] w-[18px]" />}</span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-bold text-[#13304a] dark:text-accent">
                      {tr("shPayment")}
                      {order.paymentMethod === "card" ? <span className="rounded-full bg-info-light px-2 py-0.5 text-xs font-semibold text-info-fg">{tr("shTestModeShort")}</span> : null}
                    </p>
                    <p className="mt-0.5 flex items-center gap-2 text-accent">
                      {order.paymentMethod === "card"
                        ? <><CardBrandLogo brand={order.cardBrand} className="h-4 w-7" /> •••• {order.cardLast4}</>
                        : tr("shBankTransfer")}
                    </p>
                    {order.paymentReference ? <p className="mt-0.5 text-accent-muted">{tr("shPaymentRef")}: {order.paymentReference}</p> : null}
                    {order.adminNote ? <p className="mt-1 text-warning-fg">{order.adminNote}</p> : null}
                  </div>
                </div>
              </div>

              {/* History as a timeline */}
              {order.history.length > 0 && (
                <div className="rounded-2xl border border-[#e3efea] p-3 dark:border-border">
                  <p className="flex items-center gap-2 text-[14px] font-bold text-[#13304a] dark:text-accent"><History className="h-[18px] w-[18px] text-[#156b55] dark:text-primary" />{tr("shOrderHistory")}</p>
                  <ol className="mt-2.5">
                    {order.history.map((h, i) => (
                      <li key={i} className="relative flex gap-3 pb-3 last:pb-0">
                        {i < order.history.length - 1 && <span aria-hidden="true" className="absolute left-[9px] top-5 h-[calc(100%-12px)] border-l-2 border-dashed border-[#cfe3dc] dark:border-border" />}
                        <span className={cn("relative mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white", h.status === "cancelled" ? "bg-[#d92d20]" : "bg-[#22a06b]")}>{h.status === "cancelled" ? <X className="h-3 w-3" strokeWidth={3} /> : <Check className="h-3 w-3" strokeWidth={3} />}</span>
                        <span className="min-w-0 text-[13px]">
                          <span className="block font-semibold text-[#13304a] dark:text-accent">{tr(`shSt_${h.status}`)}</span>
                          <span className="block text-xs text-accent-subtle">{new Date(h.at).toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · {tr(h.by === "owner" ? "shByOwner" : h.by === "admin" ? "shByAdmin" : "shBySystem")}</span>
                          {h.note ? <span className="mt-0.5 block text-xs text-accent-muted">{h.note}</span> : null}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
          </>
        )}
      </PhoneDetailPage>
    );
  }
  return (
    <Dialog open={Boolean(order)} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-2xl overflow-hidden rounded-3xl p-0 max-sm:max-h-[calc(100dvh-1.5rem)] max-sm:w-[calc(100%-1.5rem)]">
        {order && (
          <div className="flex max-h-[inherit] flex-col">
            {/* Header: icon, title, order number and date, status */}
            <DialogHeader className="relative shrink-0 space-y-0 overflow-hidden bg-gradient-to-r from-[#eef8f4] to-[#e1f2ea] px-4 pb-4 pt-5 text-left dark:from-surface-secondary dark:to-surface sm:px-6">
              <div className="flex items-start gap-3 pr-8">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-surface text-[#156b55] shadow-xs dark:text-primary"><ShoppingCart className="h-6 w-6" /></span>
                <div className="min-w-0 flex-1">
                  <DialogTitle className="text-[18px]/[1.25]">{tr("shOrderDetails")}</DialogTitle>
                  <DialogDescription className="mt-0.5 text-[13px] text-[#3a5468] dark:text-accent-muted">
                    <span className="block font-medium">{fill(tr("shOrderNo"), { order: `#${order.orderNumber}` })}</span>
                    <span className="mt-0.5 flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 shrink-0" />{new Date(order.createdAt).toLocaleString(locale, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}</span>
                  </DialogDescription>
                </div>
              </div>
              <div className="mt-3"><AdminStatus status={order.status} small /></div>
            </DialogHeader>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-6">
              {/* Items */}
              <ul className="space-y-2">
                {order.items.map((item) => (
                  <li key={item.productId} className="flex items-center gap-3 rounded-2xl border border-[#e3efea] bg-surface p-2.5 dark:border-border">
                    <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-surface-secondary">
                      <ProductImage src={item.thumbnail} category="accessories" alt={item.name} className="h-full w-full" />
                      <span className="absolute left-1 top-1 rounded-md bg-white/95 px-1 text-xs font-bold text-[#13304a] shadow-xs">{item.qty}×</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-[#13304a] dark:text-accent">{item.name}</span>
                      <span className="block text-xs text-accent-subtle">{item.qty} × {formatLKR(item.price, language)}</span>
                    </span>
                    <span className="shrink-0 text-[14px] font-bold tabular-nums text-[#156b55] dark:text-primary">{formatLKR(item.price * item.qty, language)}</span>
                  </li>
                ))}
              </ul>

              {/* Totals */}
              <dl className="rounded-2xl bg-[#f1f8f5] px-3.5 py-3 text-[14px] dark:bg-surface-secondary">
                <div className="flex items-center justify-between gap-3 py-0.5"><dt className="flex items-center gap-2 text-[#3a5468] dark:text-accent-muted"><ShoppingCart className="h-4 w-4 text-[#156b55] dark:text-primary" />{tr("shSubtotal")}</dt><dd className="tabular-nums text-accent">{formatLKR(order.subtotal, language)}</dd></div>
                <div className="flex items-center justify-between gap-3 py-0.5"><dt className="flex items-center gap-2 text-[#3a5468] dark:text-accent-muted"><Truck className="h-4 w-4 text-[#156b55] dark:text-primary" />{tr("shDelivery")}</dt><dd className="tabular-nums text-accent">{formatLKR(order.deliveryFee, language)}</dd></div>
                <div className="mt-2 flex items-center justify-between gap-3 border-t border-[#dcebe5] pt-2 dark:border-border">
                  <dt className="text-[15px] font-bold text-[#13304a] dark:text-accent">{tr("shTotal")}</dt>
                  <dd className="rounded-full bg-[#d5efe4] px-3 py-1 text-[16px] font-bold tabular-nums text-[#156b55] dark:bg-primary/15 dark:text-primary">{formatLKR(order.total, language)}</dd>
                </div>
              </dl>

              {/* Delivery and payment */}
              <div className="grid gap-2.5 min-[420px]:grid-cols-2">
                <div className="flex gap-2.5 rounded-2xl border border-[#e3efea] p-3 text-[13px] dark:border-border">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Truck className="h-[18px] w-[18px]" /></span>
                  <div className="min-w-0">
                    <p className="font-bold text-[#13304a] dark:text-accent">{tr("shDeliveryDetails")}</p>
                    <p className="mt-0.5 text-accent">{order.delivery.name}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-accent-muted"><Phone className="h-3.5 w-3.5 shrink-0" />{order.delivery.phone}</p>
                    <p className="mt-0.5 flex items-start gap-1.5 text-accent-muted"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span>{order.delivery.address}, {order.delivery.city}</span></p>
                    {order.delivery.notes ? <p className="mt-1 italic text-accent-subtle">“{order.delivery.notes}”</p> : null}
                  </div>
                </div>
                <div className="flex gap-2.5 rounded-2xl border border-[#e3efea] p-3 text-[13px] dark:border-border">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary">{order.paymentMethod === "card" ? <CreditCard className="h-[18px] w-[18px]" /> : <Landmark className="h-[18px] w-[18px]" />}</span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-bold text-[#13304a] dark:text-accent">
                      {tr("shPayment")}
                      {order.paymentMethod === "card" ? <span className="rounded-full bg-info-light px-2 py-0.5 text-xs font-semibold text-info-fg">{tr("shTestModeShort")}</span> : null}
                    </p>
                    <p className="mt-0.5 flex items-center gap-2 text-accent">
                      {order.paymentMethod === "card"
                        ? <><CardBrandLogo brand={order.cardBrand} className="h-4 w-7" /> •••• {order.cardLast4}</>
                        : tr("shBankTransfer")}
                    </p>
                    {order.paymentReference ? <p className="mt-0.5 text-accent-muted">{tr("shPaymentRef")}: {order.paymentReference}</p> : null}
                    {order.adminNote ? <p className="mt-1 text-warning-fg">{order.adminNote}</p> : null}
                  </div>
                </div>
              </div>

              {/* History as a timeline */}
              {order.history.length > 0 && (
                <div className="rounded-2xl border border-[#e3efea] p-3 dark:border-border">
                  <p className="flex items-center gap-2 text-[14px] font-bold text-[#13304a] dark:text-accent"><History className="h-[18px] w-[18px] text-[#156b55] dark:text-primary" />{tr("shOrderHistory")}</p>
                  <ol className="mt-2.5">
                    {order.history.map((h, i) => (
                      <li key={i} className="relative flex gap-3 pb-3 last:pb-0">
                        {i < order.history.length - 1 && <span aria-hidden="true" className="absolute left-[9px] top-5 h-[calc(100%-12px)] border-l-2 border-dashed border-[#cfe3dc] dark:border-border" />}
                        <span className={cn("relative mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white", h.status === "cancelled" ? "bg-[#d92d20]" : "bg-[#22a06b]")}>{h.status === "cancelled" ? <X className="h-3 w-3" strokeWidth={3} /> : <Check className="h-3 w-3" strokeWidth={3} />}</span>
                        <span className="min-w-0 text-[13px]">
                          <span className="block font-semibold text-[#13304a] dark:text-accent">{tr(`shSt_${h.status}`)}</span>
                          <span className="block text-xs text-accent-subtle">{new Date(h.at).toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · {tr(h.by === "owner" ? "shByOwner" : h.by === "admin" ? "shByAdmin" : "shBySystem")}</span>
                          {h.note ? <span className="mt-0.5 block text-xs text-accent-muted">{h.note}</span> : null}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>

            {/* The next step (if any), then Close */}
            <div className="shrink-0 space-y-2 border-t border-[#eef3f1] px-4 py-3 dark:border-border sm:px-6">
              {(step || order.status === "payment_submitted" || CANCELLABLE.includes(order.status)) && (
                <div className="grid grid-cols-2 gap-2 [&>*:only-child]:col-span-2">
                  {CANCELLABLE.includes(order.status) && <Button variant="dangerOutline" className="h-auto min-h-11 whitespace-normal rounded-full px-3 py-2 leading-tight" disabled={busy} onClick={onCancel}><X />{tr("shCancelOrder")}</Button>}
                  {order.status === "payment_submitted" && <Button variant="success" className="h-auto min-h-11 whitespace-normal rounded-full px-3 py-2 leading-tight" disabled={busy} onClick={onCheck}><Eye />{tr("shCheckPayment")}</Button>}
                  {step && <Button variant={step.to === "delivered" || step.to === "paid" ? "success" : "default"} className="h-auto min-h-11 whitespace-normal rounded-full px-3 py-2 leading-tight" disabled={busy} onClick={() => onAdvance(step.to)}>{busy ? <Loader2 className="animate-spin" /> : <step.icon />}{tr(step.labelKey)}</Button>}
                </div>
              )}
              <Button variant="secondary" className="h-11 w-full rounded-full" onClick={onClose}><ArrowLeft />{tr("close")}</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function CheckPaymentDialog({ order, onClose, onConfirm, onReject }: { order: ShopOrder | null; onClose: () => void; onConfirm: () => void; onReject: () => void }) {
  const { tr, language, locale } = useShopTr();
  const [slip, setSlip] = useState<string | null>(null);
  useEffect(() => {
    setSlip(null);
    if (order?.hasPaymentSlip) getOrderSlip(order.id).then(setSlip).catch(() => setSlip(""));
  }, [order]);
  return (
    <Dialog open={Boolean(order)} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-2xl">
        {order && (
          <>
            <DialogHeader>
              <DialogTitle>{tr("shCheckPayment")} · {order.orderNumber}</DialogTitle>
              <DialogDescription>{tr("shCheckPaymentDesc")}</DialogDescription>
            </DialogHeader>
            <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
              <div className="min-h-48 overflow-hidden rounded-xl border border-border bg-surface-secondary">
                {slip === null ? <Skeleton className="h-64 w-full" /> : slip ? <img src={slip} alt={tr("shSlipPhoto")} className="max-h-[60vh] w-full object-contain" /> : <p className="p-4 text-sm text-accent-subtle">{tr("vcslCertLoadFailed")}</p>}
              </div>
              <dl className="space-y-3 text-sm">
                <div><dt className="text-xs text-accent-subtle">{tr("shAmountDue")}</dt><dd className="text-xl font-bold text-accent">{formatLKR(order.total, language)}</dd></div>
                <div><dt className="text-xs text-accent-subtle">{tr("shPaymentRef")}</dt><dd className="font-medium text-accent">{order.paymentReference || "-"}</dd></div>
                <div><dt className="text-xs text-accent-subtle">{tr("shSlipSentOn")}</dt><dd className="text-accent">{order.paymentSubmittedAt ? new Date(order.paymentSubmittedAt).toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "-"}</dd></div>
                <div><dt className="text-xs text-accent-subtle">{tr("owner")}</dt><dd className="text-accent">{order.ownerName || order.delivery.name}</dd></div>
                <p className="rounded-lg bg-primary/[0.07] px-3 py-2 text-xs text-[#0e4c5f] dark:text-accent">{tr("shCheckBankFirst")}</p>
              </dl>
            </div>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="dangerOutline" className="h-11 flex-1 rounded-full" onClick={onReject}><X />{tr("shRejectSlip")}</Button>
              <Button variant="success" className="h-11 flex-1 rounded-full" onClick={onConfirm}><Check />{tr("shConfirmPayment")}</Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Reason to the owner: required when a slip is not accepted, optional on cancel. */
function NoteDialog({ target, onClose, onSubmit }: { target: { order: ShopOrder; kind: "reject" | "cancel" } | null; onClose: () => void; onSubmit: (note: string) => Promise<void> }) {
  const { tr } = useShopTr();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { setNote(""); }, [target]);
  const reject = target?.kind === "reject";
  const paid = target && ["paid", "packed"].includes(target.order.status);
  return (
    <Dialog open={Boolean(target)} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-md">
        {target && (
          <>
            <DialogHeader>
              <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-danger-light text-danger-fg"><X className="h-6 w-6" /></div>
              <DialogTitle>{reject ? tr("shRejectTitle") : fill(tr("cfCancelOrderTitle"), { order: target.order.orderNumber })}</DialogTitle>
              <DialogDescription>{reject ? tr("shRejectDesc") : paid ? tr("shAdminCancelPaidDesc") : tr("shAdminCancelDesc")}</DialogDescription>
            </DialogHeader>
            <div className="mt-4 space-y-1.5">
              <Label htmlFor="shop-note">{tr("messageToOwner")}{reject ? "" : ` (${tr("bdOptional")})`}</Label>
              <textarea id="shop-note" rows={3} maxLength={300} className={textareaClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder={reject ? tr("shRejectNotePh") : undefined} />
            </div>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="secondary" className="h-11 flex-1 rounded-full" disabled={busy} onClick={onClose}>{tr("goBack")}</Button>
              <Button
                variant="danger"
                className="h-11 flex-1 rounded-full"
                disabled={busy || (reject && note.trim().length < 5)}
                onClick={async () => {
                  setBusy(true);
                  try { await onSubmit(note.trim()); } catch (err) { toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" }); } finally { setBusy(false); }
                }}
              >
                {busy && <Loader2 className="animate-spin" />}{reject ? tr("shRejectSlip") : tr("shCancelOrder")}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Products ──────────────────────────────────────────────────────────────
type StockFilter = "all" | "active" | "hidden" | "low" | "out";
type ProductSort = "recent" | "priceLow" | "priceHigh" | "name" | "stock";
const PRODUCT_PAGE = 8;
const LOW_STOCK = 5;

function stockLevel(p: ShopProduct): "in" | "low" | "out" {
  return p.stock < 1 ? "out" : p.stock <= LOW_STOCK ? "low" : "in";
}
const STOCK_BADGE = {
  in: { key: "shInStock", cls: "border-[#bfe5cf] bg-[#e9f7ef] text-[#1f9254] dark:border-success/30 dark:bg-success/15 dark:text-success-fg" },
  low: { key: "shLowStock", cls: "border-[#f6d9a8] bg-[#fdf3e2] text-[#c46f09] dark:border-warning/30 dark:bg-warning/15 dark:text-warning-fg" },
  out: { key: "shOutStock", cls: "border-[#f5c2c0] bg-[#fdecec] text-[#d92d20] dark:border-danger/30 dark:bg-danger/15 dark:text-danger-fg" },
} as const;

function AdminProducts({ products, onChanged }: { products: ShopProduct[] | null; onChanged: () => void }) {
  const { tr, language } = useShopTr();
  const [editing, setEditing] = useState<ShopProduct | "new" | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | ShopCategory>("all");
  const [status, setStatus] = useState<StockFilter>("all");
  const [sort, setSort] = useState<ProductSort>("recent");
  const [page, setPage] = useState(1);
  const [hearting, setHearting] = useState<string | null>(null);
  const [tile, setTile] = useState<ShopTile>("all");

  const isPhoneNow = useIsPhone();
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: products?.length ?? 0 };
    for (const p of products ?? []) c[p.category] = (c[p.category] ?? 0) + 1;
    return c;
  }, [products]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (products ?? [])
      .filter((p) => (isPhoneNow ? tileMatches(tile, p) : category === "all" || p.category === category))
      .filter((p) => status === "all" || (status === "active" ? p.active : status === "hidden" ? !p.active : stockLevel(p) === status))
      .filter((p) => !q || [p.name, p.nameSi ?? "", p.nameTa ?? "", p.brand ?? "", tr(`shCat_${p.category}`)].join(" ").toLowerCase().includes(q));
    const by: Record<ProductSort, (a: ShopProduct, b: ShopProduct) => number> = {
      recent: (a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
      priceLow: (a, b) => a.price - b.price,
      priceHigh: (a, b) => b.price - a.price,
      name: (a, b) => a.name.localeCompare(b.name),
      stock: (a, b) => a.stock - b.stock,
    };
    return list.sort(by[sort]);
  }, [products, query, category, status, sort, tr, tile, isPhoneNow]);
  useEffect(() => { setPage(1); }, [query, category, status, sort, tile]);

  const isPhone = isPhoneNow;
  const stockCounts = {
    all: products?.length ?? 0,
    active: (products ?? []).filter((p) => p.active).length,
    low: (products ?? []).filter((p) => stockLevel(p) === "low").length,
    out: (products ?? []).filter((p) => stockLevel(p) === "out").length,
  };
  const tileCounts = Object.fromEntries(SHOP_TILES.map((t) => [t.key, (products ?? []).filter((p) => tileMatches(t.key, p)).length])) as Record<ShopTile, number>;
  // Phones, all categories: products grouped by category, in the shop's category order.
  const listed = isPhone && tile === "all" ? [...shown].sort((a, b) => SHOP_CATEGORIES.indexOf(a.category) - SHOP_CATEGORIES.indexOf(b.category)) : shown;
  const pages = Math.max(1, Math.ceil(listed.length / PRODUCT_PAGE));
  const current = Math.min(page, pages);
  const rows = listed.slice((current - 1) * PRODUCT_PAGE, current * PRODUCT_PAGE);
  const species = (p: ShopProduct) => tr(p.species === "dog" ? "shSpDogs" : p.species === "cat" ? "shSpCats" : "shSpBoth");

  async function remove(p: ShopProduct) {
    const ok = await confirmAction({ tone: "danger", title: fill(tr("cfDeleteProductTitle"), { name: p.name }), description: tr("cfDeleteProductDesc"), confirmLabel: tr("delete") });
    if (!ok) return;
    try { await deleteProduct(p.id); toast({ title: tr("shProductDeleted"), variant: "success" }); onChanged(); } catch (err) { toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" }); }
  }

  // The heart is the "Featured products" flag owners see at the top of the shop.
  async function toggleFeatured(p: ShopProduct) {
    setHearting(p.id);
    try {
      await updateProduct(p.id, { featured: !p.featured });
      toast({ title: tr(p.featured ? "shUnfeaturedNow" : "shFeaturedNow"), description: p.name, variant: "success" });
      onChanged();
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" });
    } finally { setHearting(null); }
  }

  const catItems: Array<{ value: "all" | ShopCategory; label: string; icon: typeof Package }> = [
    { value: "all", label: tr("shAdmAllProducts"), icon: LayoutGrid },
    ...SHOP_CATEGORIES.map((c) => ({ value: c, label: tr(`shCat_${c}`), icon: CATEGORY_ICONS[c] })),
  ];
  const showingText = fill(tr("shShowingProducts"), { from: String(shown.length ? (current - 1) * PRODUCT_PAGE + 1 : 0), to: String((current - 1) * PRODUCT_PAGE + rows.length), n: String(shown.length) });

  return (
    <>
      {/* Toolbar (phones: search + sort + add, then status chips) */}
      {isPhone ? (
        <div className="space-y-2.5">
          <PhoneSearch value={query} onChange={setQuery} placeholder={tr("shProdSearchPh")}>
            <Button aria-label={tr("shAddProductBtn")} title={tr("shAddProductBtn")} className="h-10 w-10 shrink-0 rounded-full px-0" onClick={() => setEditing("new")}><Plus /></Button>
          </PhoneSearch>
          {/* Stock filter: four equal cells (label over its count) in one row. */}
          <div role="radiogroup" aria-label={tr("shAllStatuses")} className="grid grid-cols-4 gap-1.5">
            {([
              { key: "all", label: tr("filterAll"), n: stockCounts.all, tone: "text-[#156b55]" },
              { key: "active", label: tr("f1Active"), n: stockCounts.active, tone: "text-[#1f9254]" },
              { key: "low", label: tr("shLowStock"), n: stockCounts.low, tone: "text-[#c46f09]" },
              { key: "out", label: tr("shOutStock"), n: stockCounts.out, tone: "text-[#d92d20]" },
            ] as const).map((o) => {
              const on = status === o.key;
              return (
                <button key={o.key} type="button" role="radio" aria-checked={on} onClick={() => setStatus(o.key)}
                  className={cn("flex min-w-0 flex-col items-center justify-center rounded-2xl px-1 py-1.5 text-center leading-tight transition-colors",
                    on ? "bg-[#156b55] text-white shadow-[0_4px_10px_rgba(21,107,85,0.25)] dark:bg-primary" : "bg-surface text-[#13304a] shadow-[0_2px_8px_rgba(14,59,67,0.06)] dark:border dark:border-border dark:text-accent")}>
                  <span className={cn("text-[16px] font-bold tabular-nums", on ? "text-white" : o.tone)}>{o.n}</span>
                  <span className="line-clamp-2 text-[11.5px] font-medium">{o.label}</span>
                </button>
              );
            })}
          </div>
          <ShopTiles value={tile} onChange={setTile} counts={tileCounts} />
        </div>
      ) : (
      <div className="flex flex-wrap gap-2.5">
        <label className="relative min-w-[240px] flex-[2]">
          <span className="sr-only">{tr("shProdSearchPh")}</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-faint" aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr("shProdSearchPh")}
            className="h-11 w-full rounded-xl border border-[#dfece7] bg-surface pl-11 pr-4 text-[14px] text-accent outline-none placeholder:text-accent-faint focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 dark:border-border"
          />
        </label>
        <FilterSelect<"all" | ShopCategory> label={tr("shAdmAllCategories")} value={category} onChange={setCategory} className="rounded-xl" options={[
          { value: "all", label: tr("shAdmAllCategories") },
          ...SHOP_CATEGORIES.map((c) => ({ value: c, label: tr(`shCat_${c}`) })),
        ]} />
        <FilterSelect<StockFilter> label={tr("shAllStatuses")} value={status} onChange={setStatus} className="rounded-xl" options={[
          { value: "all", label: tr("shAllStatuses") },
          { value: "active", label: tr("shPStActive") },
          { value: "hidden", label: tr("shPStHidden") },
          { value: "low", label: tr("shLowStock") },
          { value: "out", label: tr("shOutStock") },
        ]} />
        <FilterSelect<ProductSort> label={tr("shSortRecent")} icon={ArrowUpDown} value={sort} onChange={setSort} className="min-w-[210px] rounded-xl" options={[
          { value: "recent", label: tr("shSortRecent") },
          { value: "priceLow", label: tr("shSortPriceLow") },
          { value: "priceHigh", label: tr("shSortPriceHigh") },
          { value: "name", label: tr("shSortName") },
          { value: "stock", label: tr("shSortStock") },
        ]} />
        <Button className="h-11 rounded-full px-6" onClick={() => setEditing("new")}><Plus />{tr("shAddProductBtn")}</Button>
      </div>
      )}

      {products === null ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <Skeleton key={i} className="h-60 rounded-2xl" />)}</div>
      ) : products.length === 0 ? (
        <section className="mt-5 rounded-2xl border border-border bg-surface shadow-xs">
          <EmptyState icon={ShoppingBag} title={tr("shNoProductsAdmin")} description={tr("shNoProductsAdminDesc")} action={<Button onClick={() => setEditing("new")}><Plus />{tr("shAddProductBtn")}</Button>} />
        </section>
      ) : (
        <div className="mt-5 grid gap-4 lg:grid-cols-[230px_minmax(0,1fr)] max-sm:mt-2.5 max-sm:gap-2.5">
          {/* Category panel (phones: a swipe row of small chips) */}
          <aside className="flex flex-col rounded-2xl border border-[#e3efea] bg-surface p-2.5 max-lg:!hidden shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border max-sm:-mx-4 max-sm:rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:px-4 max-sm:py-0 max-sm:shadow-none">
            <nav aria-label={tr("shAdmAllCategories")} className="flex gap-1 overflow-x-auto lg:flex-col">
              {catItems.map(({ value, label, icon: Icon }) => {
                const active = category === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategory(value)}
                    className={cn(
                      "flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-left text-[13px] transition-colors max-sm:min-h-8 max-sm:gap-1.5 max-sm:rounded-full max-sm:border max-sm:border-[#dfece7] max-sm:px-3 max-sm:text-[13px] max-sm:dark:border-border",
                      active ? "bg-[#e6f4ee] font-semibold text-[#13304a] dark:bg-primary/15 dark:text-accent" : "text-[#13304a] hover:bg-surface-secondary dark:text-accent-muted",
                    )}
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0 text-[#3a5468] dark:text-accent-muted" strokeWidth={1.6} />
                    <span className="flex-1 whitespace-nowrap">{label}</span>
                    <span className="text-xs tabular-nums text-accent-subtle">{counts[value] ?? 0}</span>
                  </button>
                );
              })}
            </nav>
            <p className="mt-auto hidden border-t border-[#e3efea] px-3 pt-4 text-xs text-accent-subtle dark:border-border lg:block">{showingText}</p>
          </aside>

          <div className="min-w-0">
            {shown.length === 0 ? (
              <section className="rounded-2xl border border-border bg-surface shadow-xs">
                <EmptyState icon={Search} title={tr("shNoProductMatch")} description={tr("shNoOrderMatchDesc")} />
              </section>
            ) : (
              <ul className="grid gap-4 max-sm:gap-2 sm:grid-cols-2 xl:grid-cols-4">
                {rows.map((p, pi) => {
                  const level = stockLevel(p);
                  const badge = STOCK_BADGE[level];
                  if (isPhone) {
                    // Card: photo on a soft square, two-line name, the category as its tinted tile chip · pets, price and
                    // the stock as a coloured pill with the count; the featured heart and ⋮ on the right.
                    const groupStart = tile === "all" && (pi === 0 || rows[pi - 1].category !== p.category);
                    const t = SHOP_TILES.find((x) => x.key === tileOf(p))!;
                    const stockText = level === "out" ? tr("shOutStock") : level === "low" ? `${tr("shLowStock")} · ${p.stock}` : fill(tr("shNInStock"), { n: String(p.stock) });
                    return (
                      <Fragment key={p.id}>
                      {groupStart && (
                        <li className={cn("flex items-center gap-2 px-1 text-[14px] font-bold text-[#13304a] dark:text-accent", pi > 0 && "pt-2")}>
                          <span className={cn("flex h-6 w-6 items-center justify-center rounded-full dark:bg-primary/15 dark:text-primary", t.circle || "bg-[#e3f4ec]", t.ink || "text-[#156b55]")}><t.icon className="h-3.5 w-3.5" /></span>
                          {tr(`shCat_${p.category}`)}
                          <span className="rounded-full bg-[#e8f3ee] px-2 text-[11.5px] font-semibold tabular-nums text-[#156b55] dark:bg-primary/15 dark:text-primary">{listed.filter((x) => x.category === p.category).length}</span>
                        </li>
                      )}
                      <li className="flex items-center gap-3 rounded-[18px] bg-surface p-2.5 pr-1.5 shadow-[0_4px_14px_rgba(14,59,67,0.06)] dark:border dark:border-border">
                        <button type="button" onClick={() => setEditing(p)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                          <span className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-2xl bg-[#f4f9f7] p-1.5 dark:bg-surface-secondary"><ProductImage src={p.thumbnail} category={p.category} alt="" className="h-full w-full object-contain" /></span>
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-[#13304a] dark:text-accent">{p.name}</span>
                            <span className="mt-1 flex min-w-0 items-center gap-1.5 text-[11.5px] text-[#3a5468] dark:text-accent-subtle">
                              <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-px font-medium dark:bg-primary/15 dark:text-primary", t.circle || "bg-[#e3f4ec]", t.ink || "text-[#156b55]")}><t.icon className="h-3 w-3" />{tr(`shCat_${p.category}`)}</span>
                              <span className="truncate">{species(p)}</span>
                            </span>
                            <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="whitespace-nowrap text-[15px] font-bold text-[#156b55] dark:text-primary">{formatLKR(p.price, language)}</span>
                              <span className={cn("whitespace-nowrap rounded-full border px-2 py-px text-[11px] font-semibold", badge.cls)}>{stockText}</span>
                            </span>
                          </span>
                        </button>
                        <span className="flex shrink-0 flex-col items-center">
                          <button type="button" aria-pressed={!!p.featured} aria-label={tr(p.featured ? "shFeatureOff" : "shFeatureOn")} disabled={hearting === p.id} onClick={() => void toggleFeatured(p)} className="flex h-9 w-9 items-center justify-center rounded-full text-[#3a5468] disabled:opacity-50 dark:text-accent-muted">
                            <Heart className={cn("h-[18px] w-[18px]", p.featured && "fill-danger text-danger")} strokeWidth={1.8} />
                          </button>
                          <MoreMenu
                            label={tr("moreActions")}
                            actions={[
                              { icon: Pencil, label: tr("edit"), onSelect: () => setEditing(p) },
                              { icon: Trash2, label: tr("delete"), onSelect: () => void remove(p), danger: true },
                            ]}
                          />
                        </span>
                      </li>
                      </Fragment>
                    );
                  }
                  return (
                    <li key={p.id} className="flex flex-col rounded-2xl border border-[#e3efea] bg-surface p-3.5 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border">
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex flex-wrap gap-1">
                          <span className={cn("rounded-full border px-2 py-0.5 text-xs font-semibold", badge.cls)}>{tr(badge.key)}</span>
                          {!p.active && <span className="rounded-full border border-border bg-surface-secondary px-2 py-0.5 text-xs font-semibold text-accent-subtle">{tr("shPStHidden")}</span>}
                        </span>
                        <button
                          type="button"
                          aria-pressed={!!p.featured}
                          aria-label={tr(p.featured ? "shFeatureOff" : "shFeatureOn")}
                          title={tr(p.featured ? "shFeatureOff" : "shFeatureOn")}
                          disabled={hearting === p.id}
                          onClick={() => void toggleFeatured(p)}
                          className="-mr-1.5 -mt-1.5 flex h-9 w-9 items-center justify-center rounded-full text-[#3a5468] transition-colors hover:bg-surface-secondary disabled:opacity-50 dark:text-accent-muted"
                        >
                          <Heart className={cn("h-[18px] w-[18px]", p.featured && "fill-danger text-danger")} strokeWidth={1.8} />
                        </button>
                      </div>
                      <div className="mx-auto mt-1 flex h-24 w-full items-center justify-center">
                        <ProductImage src={p.thumbnail} category={p.category} alt="" className={cn("h-24 w-24 rounded-xl", p.thumbnail && "object-contain")} />
                      </div>
                      <p className="mt-3 line-clamp-2 text-[14px] font-semibold text-[#13304a] dark:text-accent">{p.name}</p>
                      <p className="mt-0.5 text-xs text-accent-subtle">{tr(`shCat_${p.category}`)}<span className="mx-1.5" aria-hidden="true">•</span>{species(p)}</p>
                      <p className="mt-2.5 text-[16px] font-bold text-[#156b55] dark:text-primary">{formatLKR(p.price, language)}</p>
                      <div className="mt-auto flex items-center justify-between gap-2 pt-1.5">
                        <span className="flex items-center gap-1.5 text-xs text-[#3a5468] dark:text-accent-muted"><Package className="h-3.5 w-3.5" strokeWidth={1.6} />{fill(tr("shNInStock"), { n: String(p.stock) })}</span>
                        <span className="flex items-center">
                          <Button size="sm" variant="ghost" className="h-9 w-9 p-0 text-[#156b55] dark:text-primary" aria-label={tr("edit")} onClick={() => setEditing(p)}><Pencil /></Button>
                          <Button size="sm" variant="dangerGhost" className="h-9 w-9 p-0" aria-label={tr("delete")} onClick={() => void remove(p)}><Trash2 /></Button>
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 px-1">
              <p className="text-[13px] text-accent-subtle lg:invisible">{showingText}</p>
              {pages > 1 && (
                <nav className="flex items-center gap-1.5" aria-label={tr("shAdmAllProducts")}>
                  <button type="button" aria-label={tr("shPrevPage")} disabled={current === 1} onClick={() => setPage(current - 1)} className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-accent disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
                  {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                    <button key={n} type="button" aria-label={fill(tr("shPageN"), { n: String(n) })} aria-current={n === current ? "page" : undefined} onClick={() => setPage(n)}
                      className={cn("h-10 w-10 rounded-full text-sm font-semibold", n === current ? "bg-[#156b55] text-white dark:bg-primary" : "text-accent hover:bg-surface-secondary")}>{n}</button>
                  ))}
                  <button type="button" aria-label={tr("shNextPage")} disabled={current === pages} onClick={() => setPage(current + 1)} className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-accent disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
                </nav>
              )}
            </div>
          </div>
        </div>
      )}
      <ProductForm target={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); onChanged(); }} />
    </>
  );
}

const EMPTY: ProductInput = { name: "", nameSi: "", nameTa: "", description: "", category: "food", species: "all", price: 0, stock: 0, active: true, featured: false, photos: [], brand: "", size: "", highlights: [], benefits: [], feedingGuide: "", ingredients: "" };

function ProductForm({ target, onClose, onSaved }: { target: ShopProduct | "new" | null; onClose: () => void; onSaved: () => void }) {
  const { tr } = useShopTr();
  const [form, setForm] = useState<ProductInput>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setError(null);
    if (target === "new") setForm(EMPTY);
    else if (target) {
      setForm({ ...EMPTY, ...target, photos: [] });
      // Lists carry no gallery or long details; the single product has them.
      getProduct(target.id).then((p) => setForm((f) => ({ ...f, photos: p.photos ?? [], highlights: p.highlights ?? [], benefits: p.benefits ?? [], feedingGuide: p.feedingGuide ?? "", ingredients: p.ingredients ?? "" }))).catch(() => undefined);
    }
  }, [target]);
  const set = <K extends keyof ProductInput>(k: K, v: ProductInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  const photos = form.photos ?? [];
  const valid = form.name.trim().length >= 2 && form.price >= 1 && form.stock >= 0;

  async function save() {
    setBusy(true); setError(null);
    try {
      const thumbnail = photos[0] ? await makeThumbnail(photos[0]) : undefined;
      const body: ProductInput = {
        ...form,
        name: form.name.trim(),
        thumbnail,
        highlights: (form.highlights ?? []).filter((h) => h.title.trim()),
        benefits: (form.benefits ?? []).filter((b) => b.label.trim()),
      };
      if (target === "new") await createProduct(body); else if (target) await updateProduct(target.id, body);
      toast({ title: tr("shProductSaved"), variant: "success" });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("actionFailed"));
    } finally { setBusy(false); }
  }

  return (
    <FormShell admin open={Boolean(target)} onClose={() => { if (!busy) onClose(); }} title={target === "new" ? tr("shAddProduct") : tr("f1EditItem")} subtitle={target === "new" ? tr("f1AddItemSub") : tr("shProductFormDesc")} className="max-w-2xl">
        <div className="mt-4 space-y-4 max-lg:mt-0 lg:max-h-[60vh] lg:overflow-y-auto lg:pr-1">
          <div className="space-y-1.5"><Label htmlFor="pf-name">{tr("shProductName")} *</Label><Input id="pf-name" value={form.name} maxLength={120} onChange={(e) => set("name", e.target.value)} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="pf-si">{tr("shNameSi")}</Label><Input id="pf-si" value={form.nameSi ?? ""} maxLength={120} onChange={(e) => set("nameSi", e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="pf-ta">{tr("shNameTa")}</Label><Input id="pf-ta" value={form.nameTa ?? ""} maxLength={120} onChange={(e) => set("nameTa", e.target.value)} /></div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="pf-desc">{tr("shDescription")}</Label><textarea id="pf-desc" rows={3} maxLength={1500} className={textareaClass} value={form.description} onChange={(e) => set("description", e.target.value)} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pf-cat">{tr("shCategory")}</Label>
              <SelectField id="pf-cat" value={form.category} onValueChange={(v) => set("category", v as ProductInput["category"])} options={SHOP_CATEGORIES.map((c) => ({ value: c, label: tr(`shCat_${c}`) }))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-species">{tr("shFor")}</Label>
              <SelectField id="pf-species" value={form.species} onValueChange={(v) => set("species", v as ProductInput["species"])} options={[{ value: "all", label: tr("shAllPets") }, { value: "dog", label: tr("shDogs") }, { value: "cat", label: tr("shCats") }]} />
            </div>
            <div className="space-y-1.5"><Label htmlFor="pf-price">{tr("shPrice")} *</Label><Input id="pf-price" type="number" min={1} inputMode="numeric" value={form.price || ""} onChange={(e) => set("price", Math.max(0, Math.round(Number(e.target.value) || 0)))} /></div>
            <div className="space-y-1.5"><Label htmlFor="pf-stock">{tr("shStock")} *</Label><Input id="pf-stock" type="number" min={0} inputMode="numeric" value={Number.isFinite(form.stock) ? form.stock : ""} onChange={(e) => set("stock", Math.max(0, Math.round(Number(e.target.value) || 0)))} /></div>
          </div>
          <div className="space-y-1.5">
            <Label>{tr("shPhotos")}</Label>
            <div className="flex flex-wrap gap-2">
              {photos.map((src, i) => (
                <span key={i} className="relative h-20 w-20 overflow-hidden rounded-xl border border-border">
                  <img src={src} alt="" className="h-full w-full object-cover" />
                  {i === 0 && <span className="absolute bottom-0 inset-x-0 bg-black/50 text-center text-xs font-semibold text-white">{tr("shCover")}</span>}
                  <button type="button" aria-label={tr("removeImage")} onClick={() => set("photos", photos.filter((_, j) => j !== i))} className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-surface/90 text-danger-fg shadow"><X className="h-3.5 w-3.5" /></button>
                </span>
              ))}
              {photos.length < 4 && (
                <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border-strong text-xs text-accent-subtle hover:border-primary hover:text-primary">
                  <ImagePlus className="h-5 w-5" />{tr("addPhoto")}
                  <input type="file" accept="image/*" className="sr-only" onChange={async (e) => {
                    const file = e.target.files?.[0]; e.target.value = "";
                    if (!file) return;
                    try { const img = await resizeImageFile(file, 1200, 0.82); set("photos", [...photos, img].slice(0, 4)); } catch { setError(tr("vcslCertUnreadable")); }
                  }} />
                </label>
              )}
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-accent">
            <input type="checkbox" checked={form.active} onChange={(e) => set("active", e.target.checked)} className="h-4 w-4 accent-[rgb(var(--color-primary))]" />
            {tr("shOnSale")}
          </label>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-accent">
            <input type="checkbox" checked={Boolean(form.featured)} onChange={(e) => set("featured", e.target.checked)} className="h-4 w-4 accent-[rgb(var(--color-primary))]" />
            {tr("shFeaturedToggle")}
          </label>

          {/* Optional details for the product page; each part shows only when filled in. */}
          <div className="space-y-4 rounded-xl border border-border p-4">
            <p className="text-sm font-semibold text-accent">{tr("shMoreDetails")}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="pf-brand">{tr("shBrandLabel")}</Label><Input id="pf-brand" value={form.brand ?? ""} maxLength={60} onChange={(e) => set("brand", e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="pf-size">{tr("shSizeLabel")}</Label><Input id="pf-size" value={form.size ?? ""} maxLength={40} placeholder={tr("shSizePh")} onChange={(e) => set("size", e.target.value)} /></div>
            </div>
            <div className="space-y-2">
              <Label>{tr("shHighlights")}</Label>
              <p className="text-xs text-accent-subtle">{tr("shHighlightsHint")}</p>
              {(form.highlights ?? []).map((h, i) => (
                <div key={i} className="flex items-center gap-2">
                  <IconPicker value={h.icon} onChange={(icon) => set("highlights", (form.highlights ?? []).map((x, j) => (j === i ? { ...x, icon } : x)))} />
                  <Input aria-label={tr("shHighlightTitle")} placeholder={tr("shHighlightTitle")} value={h.title} maxLength={40} onChange={(e) => set("highlights", (form.highlights ?? []).map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                  <Input aria-label={tr("shHighlightDetail")} placeholder={tr("shHighlightDetail")} value={h.detail ?? ""} maxLength={60} onChange={(e) => set("highlights", (form.highlights ?? []).map((x, j) => (j === i ? { ...x, detail: e.target.value } : x)))} />
                  <Button variant="dangerGhost" size="sm" className="shrink-0" aria-label={tr("delete")} onClick={() => set("highlights", (form.highlights ?? []).filter((_, j) => j !== i))}><Trash2 /></Button>
                </div>
              ))}
              {(form.highlights ?? []).length < 4 && (
                <Button variant="tertiary" size="sm" onClick={() => set("highlights", [...(form.highlights ?? []), { icon: "paw", title: "", detail: "" }])}><Plus />{tr("shAddRow")}</Button>
              )}
            </div>
            <div className="space-y-2">
              <Label>{tr("shBenefits")}</Label>
              {(form.benefits ?? []).map((b, i) => (
                <div key={i} className="flex items-center gap-2">
                  <IconPicker value={b.icon} onChange={(icon) => set("benefits", (form.benefits ?? []).map((x, j) => (j === i ? { ...x, icon } : x)))} />
                  <Input aria-label={tr("shBenefitLabel")} placeholder={tr("shBenefitLabel")} value={b.label} maxLength={60} onChange={(e) => set("benefits", (form.benefits ?? []).map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                  <Button variant="dangerGhost" size="sm" className="shrink-0" aria-label={tr("delete")} onClick={() => set("benefits", (form.benefits ?? []).filter((_, j) => j !== i))}><Trash2 /></Button>
                </div>
              ))}
              {(form.benefits ?? []).length < 6 && (
                <Button variant="tertiary" size="sm" onClick={() => set("benefits", [...(form.benefits ?? []), { icon: "heart", label: "" }])}><Plus />{tr("shAddRow")}</Button>
              )}
            </div>
            <div className="space-y-1.5"><Label htmlFor="pf-feed">{tr("shFeedingGuideLabel")}</Label><textarea id="pf-feed" rows={3} maxLength={2000} className={textareaClass} value={form.feedingGuide ?? ""} onChange={(e) => set("feedingGuide", e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="pf-ingr">{tr("shIngredientsLabel")}</Label><textarea id="pf-ingr" rows={3} maxLength={2000} className={textareaClass} value={form.ingredients ?? ""} onChange={(e) => set("ingredients", e.target.value)} /></div>
          </div>
          {error ? <p role="alert" className="rounded-lg bg-danger-light px-3 py-2 text-sm text-danger-fg">{error}</p> : null}
        </div>
        <div className="mt-5 flex flex-col-reverse gap-2 max-lg:grid max-lg:grid-cols-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" className="max-lg:h-11 max-lg:rounded-full" disabled={busy} onClick={onClose}>{tr("cancel")}</Button>
          <Button className="max-lg:h-11 max-lg:rounded-full" disabled={!valid || busy} onClick={() => void save()}>{busy ? <Loader2 className="animate-spin" /> : <Save />}{tr("save")}</Button>
        </div>
    </FormShell>
  );
}

// ── Settings ──────────────────────────────────────────────────────────────
// Licensed commercial banks in Sri Lanka (names are proper nouns, not translated).
const SL_BANKS = [
  "Bank of Ceylon", "People's Bank", "Commercial Bank of Ceylon", "Hatton National Bank", "Sampath Bank", "Seylan Bank", "Nations Trust Bank",
  "DFCC Bank", "National Development Bank", "Pan Asia Bank", "Union Bank of Colombo", "Amana Bank", "Cargills Bank", "National Savings Bank",
  "HSBC", "Standard Chartered Bank",
];
const OTHER_BANK = "__other";
type SettingsForm = Omit<ShopSettings, "bankReady">;
const BLANK_SETTINGS: SettingsForm = { bankName: "", accountName: "", accountNumber: "", branch: "", deliveryFee: 350, freeDeliveryOver: 0, paymentDays: 3 };

/** Labelled input with a leading icon, as in the settings design. */
function IconField({ id, label, icon: Icon, hint, children }: { id: string; label: string; icon: typeof Landmark; hint?: string; children: React.ReactElement }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-[13px] font-semibold text-[#13304a] dark:text-accent">{label} <span className="text-danger" aria-hidden="true">*</span></Label>
      <div className="relative">
        <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#3a5468] dark:text-accent-muted" strokeWidth={1.6} aria-hidden="true" />
        {children}
      </div>
      {hint && <p className="text-xs text-accent-subtle">{hint}</p>}
    </div>
  );
}
const FIELD = "h-11 w-full rounded-xl border border-[#dfece7] bg-surface pl-11 pr-4 text-[14px] text-accent outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 dark:border-border";

function CardHead({ icon: Icon, title, desc, size = "md" }: { icon: typeof Landmark; title: string; desc: string; size?: "md" | "lg" }) {
  return (
    <div className="flex items-start gap-4 max-sm:gap-3">
      <span className={cn("flex shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary max-sm:h-10 max-sm:w-10", size === "lg" ? "h-14 w-14" : "h-11 w-11")}>
        <Icon className={size === "lg" ? "h-6 w-6" : "h-5 w-5"} strokeWidth={1.7} />
      </span>
      <div className="min-w-0 pt-0.5">
        <h3 className={cn("font-semibold text-[#13304a] dark:text-accent max-sm:text-[15px] max-sm:font-bold", size === "lg" ? "text-lg sm:text-xl" : "text-[15px]")}>{title}</h3>
        <p className="mt-0.5 text-[13px] text-accent-subtle">{desc}</p>
      </div>
    </div>
  );
}

function AdminSettings({ settings, onSaved }: { settings: ShopSettings | null; onSaved: (s: ShopSettings) => void }) {
  const { tr } = useShopTr();
  const [form, setForm] = useState<SettingsForm>(BLANK_SETTINGS);
  const [otherBank, setOtherBank] = useState(false);
  const [busy, setBusy] = useState(false);
  const reset = useCallback(() => {
    if (!settings) return;
    const { bankReady: _ignored, ...rest } = settings;
    setForm(rest);
    setOtherBank(!!rest.bankName && !SL_BANKS.includes(rest.bankName));
  }, [settings]);
  useEffect(() => { reset(); }, [reset]);
  if (!settings) return <Skeleton className="h-96 rounded-2xl" />;

  const num = (k: "deliveryFee" | "freeDeliveryOver" | "paymentDays") => ({
    type: "number" as const, min: 0, inputMode: "numeric" as const, value: form[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: Math.max(0, Math.round(Number(e.target.value) || 0)) }),
  });
  const bankSelect = otherBank ? OTHER_BANK : form.bankName;
  const card = "rounded-2xl border border-[#e3efea] bg-surface p-4 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border sm:p-5";
  const preview: Array<[string, string]> = [
    ["shPreviewBankL", form.bankName], ["shPreviewBranchL", form.branch], ["shPreviewAccNameL", form.accountName], ["shPreviewAccNoL", form.accountNumber],
  ];

  async function save() {
    if (![form.bankName, form.branch, form.accountName, form.accountNumber].every((v) => v.trim())) {
      toast({ title: tr("shRequiredFields"), variant: "error" });
      return;
    }
    setBusy(true);
    try { onSaved(await saveShopSettings(form)); toast({ title: tr("shSettingsSaved"), variant: "success" }); }
    catch (err) { toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" }); }
    finally { setBusy(false); }
  }

  return (
    <section className="space-y-4 rounded-[20px] border border-[#e3efea] bg-surface p-3 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border sm:p-4 max-sm:space-y-3 max-sm:border-0 max-sm:bg-transparent max-sm:p-0 max-sm:shadow-none">
      <div className="px-1 pt-1 max-sm:hidden"><CardHead size="lg" icon={Settings} title={tr("shSetTitle")} desc={tr("shSetDesc")} /></div>
      <p className="px-1 text-[13px] text-accent-subtle sm:hidden">{tr("shSetDesc")}</p>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Bank account */}
        <div className={card}>
          <CardHead icon={Landmark} title={tr("shBankCardTitle")} desc={tr("shBankCardDesc")} />
          <div className="mt-5 grid gap-x-7 gap-y-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ss-bank" className="text-[13px] font-semibold text-[#13304a] dark:text-accent">{tr("shSetBank")} <span className="text-danger" aria-hidden="true">*</span></Label>
              <SelectField
                id="ss-bank"
                size="lg"
                value={bankSelect}
                placeholder={tr("shBankPh")}
                triggerClassName="h-11 border-[#dfece7] dark:border-border"
                options={[...SL_BANKS.map((b) => ({ value: b, label: b, icon: Landmark })), { value: OTHER_BANK, label: tr("shOtherBank"), icon: Landmark }]}
                onValueChange={(v) => {
                  if (v === OTHER_BANK) { setOtherBank(true); setForm({ ...form, bankName: "" }); }
                  else { setOtherBank(false); setForm({ ...form, bankName: v }); }
                }}
              />
            </div>
            <IconField id="ss-branch" label={tr("shSetBranch")} icon={MapPin}>
              <input id="ss-branch" className={FIELD} value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })} />
            </IconField>
            {otherBank && (
              <IconField id="ss-bank-other" label={tr("shOtherBankPh")} icon={Landmark}>
                <input id="ss-bank-other" className={FIELD} value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} />
              </IconField>
            )}
            <IconField id="ss-name" label={tr("shSetAccName")} icon={User}>
              <input id="ss-name" onInput={nameCaseOnInput} className={FIELD} value={form.accountName} onChange={(e) => setForm({ ...form, accountName: e.target.value })} />
            </IconField>
            <IconField id="ss-number" label={tr("shSetAccNo")} icon={CreditCard}>
              <input id="ss-number" inputMode="numeric" className={FIELD} value={form.accountNumber} onChange={(e) => setForm({ ...form, accountNumber: e.target.value })} />
            </IconField>
          </div>
        </div>

        {/* What owners will see */}
        <aside className={cn(card, "bg-[#f6fbf9] dark:bg-surface-secondary")} aria-live="polite">
          <p className="flex items-center gap-3 text-[14px] font-semibold text-[#13304a] dark:text-accent">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Eye className="h-5 w-5" strokeWidth={1.7} /></span>
            {tr("shPreviewTitle")}
          </p>
          <div className="mt-3 rounded-xl border border-[#e3efea] bg-surface p-4 dark:border-border max-sm:p-3">
            <div className="flex gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Landmark className="h-4 w-4" strokeWidth={1.8} /></span>
              <div className="min-w-0 text-[13px]">
                <p className="font-semibold text-[#13304a] dark:text-accent">{tr("shPreviewBank")}</p>
                <p className="mt-0.5 text-xs text-accent-subtle">{tr("shPreviewIntro")}</p>
                <dl className="mt-1.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 gap-y-1">
                  {preview.map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="font-medium text-[#156b55] dark:text-primary">{tr(k)}</dt>
                      <dd className="break-words text-[#13304a] dark:text-accent">{v.trim() || "—"}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
            <p className="mt-3 flex gap-2 border-t border-[#e3efea] pt-3 text-xs text-accent-subtle dark:border-border">
              <Info className="mt-px h-3.5 w-3.5 shrink-0" />{tr("shPreviewNote")}
            </p>
          </div>
        </aside>
      </div>

      {/* Delivery */}
      <div className={card}>
        <CardHead icon={Truck} title={tr("shDelTitle")} desc={tr("shDelDesc")} />
        <div className="mt-5 grid gap-x-7 gap-y-4 md:grid-cols-3">
          <IconField id="ss-fee" label={tr("shDelFee")} icon={Truck}><input id="ss-fee" className={FIELD} {...num("deliveryFee")} /></IconField>
          <IconField id="ss-free" label={tr("shFreeThreshold")} icon={Gift} hint={tr("shZeroNever")}><input id="ss-free" className={FIELD} {...num("freeDeliveryOver")} /></IconField>
          <IconField id="ss-days" label={tr("shPayDeadline")} icon={Clock}><input id="ss-days" className={FIELD} {...num("paymentDays")} max={14} /></IconField>
        </div>
      </div>

      <div className="flex justify-end gap-3 px-1 pb-1 max-sm:grid max-sm:grid-cols-2 max-sm:gap-2 max-sm:px-0">
        <Button variant="secondary" className="h-11 rounded-full px-8 max-sm:px-3" disabled={busy} onClick={reset}>{tr("cancel")}</Button>
        <Button className="h-11 rounded-full px-6 max-sm:h-auto max-sm:min-h-11 max-sm:whitespace-normal max-sm:px-3 max-sm:py-1.5 max-sm:leading-tight" disabled={busy} onClick={() => void save()}>
          {busy ? <Loader2 className="animate-spin" /> : <Save />}{tr("shSaveChanges")}
        </Button>
      </div>
    </section>
  );
}

/** Pick one of the highlight icons (shown on the product page). */
function IconPicker({ value, onChange }: { value: HighlightIcon; onChange: (icon: HighlightIcon) => void }) {
  const { tr } = useShopTr();
  const Current = HIGHLIGHT_ICON[value] ?? HIGHLIGHT_ICON.paw;
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger aria-label={tr("shIconLabel")} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary outline-none hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-primary">
        <Current className="h-5 w-5" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={6} className="z-[60] grid grid-cols-5 gap-1 rounded-xl border border-border bg-surface p-2 shadow-lg">
          {HIGHLIGHT_ICONS.map((key) => {
            const Icon = HIGHLIGHT_ICON[key];
            return (
              <DropdownMenu.Item key={key} onSelect={() => onChange(key)} className={cn("flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-primary outline-none data-[highlighted]:bg-surface-secondary", value === key && "bg-primary/10")}>
                <Icon className="h-5 w-5" />
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
