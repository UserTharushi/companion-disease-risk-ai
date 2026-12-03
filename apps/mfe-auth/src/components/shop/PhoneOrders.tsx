import { useState } from "react";
import { useUrlState } from "../../lib/use-url-state";
import { useNavigate } from "react-router-dom";
import { CalendarDays, Check, ChevronDown, CircleCheck, Clock, Copy, CreditCard, FileText, Headphones, Landmark, Package, PackageCheck, ShoppingBag, Star, Truck, Wallet, XCircle, type LucideIcon } from "lucide-react";
import { ShopError, cancelOrder, confirmReceived, formatLKR, retryPayhere, type OrderStatus, type ShopOrder } from "../../lib/shop-api";
import { goToPayhere, payhereBases, payhereEmail } from "../../lib/payhere";
import type { Ticket } from "../../lib/admin-api";
import { toast } from "../../lib/use-toast";
import { cn } from "../../lib/utils";
import { PhoneArtHero } from "../ui/phone-art-hero";
import { Skeleton } from "../ui/page";
import { confirmAction, fill } from "../ConfirmHost";
import { CardBrandLogo } from "./CardBrandLogo";
import { HelpRequests } from "./ShopHelp";
import { useShopTr } from "./ShopUI";
import ordersHeroArt from "../../assets/images/tracking-hero-kk.webp";

/**
 * Phone "My Orders" ("SathSuwā Order Tracking Screen mn.png"): hero, All / Ongoing / Delivered / Cancelled pills, one card per
 * order (number with copy, date, first item and total, a tinted status box with the next step and the order's
 * progress, payment line), "Order details" folded underneath, then Get Help / Shop Again. Everything is the
 * order's own data: the design's "Track Live" and delivery time window are left out — the shop has neither.
 */

type Tab = "all" | "ongoing" | "delivered" | "cancelled";

const STEPS: Array<{ key: string; reached: OrderStatus[] }> = [
  { key: "mnOrdPlaced", reached: ["awaiting_payment", "payment_submitted", "paid", "packed", "shipped", "delivered"] },
  { key: "shStepPaid", reached: ["paid", "packed", "shipped", "delivered"] },
  { key: "shStepPacked", reached: ["packed", "shipped", "delivered"] },
  { key: "mnOrdOnWay", reached: ["shipped", "delivered"] },
  { key: "shStepDelivered", reached: ["delivered"] },
];

const STATUS_ICON: Record<OrderStatus, LucideIcon> = {
  awaiting_payment: Wallet,
  payment_submitted: Clock,
  paid: CircleCheck,
  packed: Package,
  shipped: Truck,
  delivered: PackageCheck,
  cancelled: XCircle,
};

export function PhoneOrders({ orders, tickets, locale, onPay, onShowPayInfo, onChanged, onHelp }: {
  orders: ShopOrder[] | null;
  tickets: Ticket[] | null;
  locale: string;
  onPay: (o: ShopOrder) => void;
  onShowPayInfo: (o: ShopOrder) => void;
  onChanged: () => void;
  onShop: () => void;
  onHelp: (o: ShopOrder | null) => void;
}) {
  const { tr, language } = useShopTr();
  const navigate = useNavigate();
  const [tab, setTab] = useUrlState<Tab>("ot", "all", ["all", "ongoing", "delivered", "cancelled"]);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const ongoing = (o: ShopOrder) => o.status !== "delivered" && o.status !== "cancelled";
  const list = (orders ?? []).filter((o) => tab === "all" || (tab === "ongoing" ? ongoing(o) : o.status === tab));
  const count = { all: orders?.length ?? 0, ongoing: (orders ?? []).filter(ongoing).length, delivered: (orders ?? []).filter((o) => o.status === "delivered").length, cancelled: (orders ?? []).filter((o) => o.status === "cancelled").length };
  const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });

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
  async function payNow(o: ShopOrder) {
    try { goToPayhere(await retryPayhere(o.id, { email: await payhereEmail(), ...payhereBases() })); }
    catch (err) { toast({ title: tr("actionFailed"), description: err instanceof ShopError && err.code === "payhere_domain" ? tr("h1PayhereDomain") : err instanceof Error ? err.message : undefined, variant: "error" }); }
  }
  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); toast({ title: tr("mnOrdCopied"), description: text, variant: "success" }); } catch { /* clipboard blocked: nothing to do */ }
  }

  /** The one next step for the status box (in the design's "Track Live" place). */
  const nextStep = (o: ShopOrder): { label: string; icon: LucideIcon; run: () => void } | null => {
    if (o.status === "awaiting_payment") return o.gateway === "payhere"
      ? { label: tr("shPayNow"), icon: CreditCard, run: () => void payNow(o) }
      : { label: o.hasPaymentSlip ? tr("shSendAgain") : tr("shUploadSlip"), icon: FileText, run: () => onPay(o) };
    if (o.status === "shipped") return { label: tr("mnOrdReceived"), icon: PackageCheck, run: () => void received(o) };
    return null;
  };

  const tabs: Array<{ key: Tab; icon: LucideIcon; label: string }> = [
    { key: "all", icon: Package, label: tr("mnOrdAll") },
    { key: "ongoing", icon: Clock, label: tr("mnOrdOngoing") },
    { key: "delivered", icon: CircleCheck, label: tr("shSt_delivered") },
    { key: "cancelled", icon: XCircle, label: tr("shSt_cancelled") },
  ];

  return (
    <div className="space-y-3.5 animate-in">
      <PhoneArtHero art={ordersHeroArt} icon={null} title={tr("kkOrderTracking")} subtitle={tr("kkTrackSub")} height={43.43} clear={52} stroke={false} titleClass="text-[min(5.8vw,24px)]/[1.12]" />

      <div role="tablist" className={cn("-mt-1 gap-1 bg-surface p-1 shadow-[0_6px_20px_rgba(14,59,67,0.08)] dark:border dark:border-border", language === "en" ? "flex rounded-full" : "grid grid-cols-2 rounded-[22px]")}>
        {tabs.map((t) => {
          const on = tab === t.key;
          return (
            <button key={t.key} type="button" role="tab" aria-selected={on} onClick={() => setTab(t.key)} className={cn("flex min-h-9 min-w-0 flex-1 items-center justify-center gap-1 rounded-full px-1 py-1 text-[min(3.1vw,12px)] font-semibold leading-tight transition-colors", on ? "bg-[#156b55] text-white dark:bg-primary dark:text-primary-fg" : "text-[#13304a] dark:text-accent")}>
              <t.icon className={cn("h-3.5 w-3.5 shrink-0 max-[429px]:hidden", on ? "text-white" : "text-[#156b55] dark:text-primary")} />
              <span className="min-w-0 text-center">{t.label}{count[t.key] ? <span className="font-medium opacity-80">&nbsp;({count[t.key]})</span> : null}</span>
            </button>
          );
        })}
      </div>

      {orders === null ? (
        <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-56 rounded-[22px]" />)}</div>
      ) : list.length === 0 ? (
        <section className="flex flex-col items-center rounded-[22px] bg-surface px-5 py-10 text-center shadow-[0_6px_20px_rgba(14,59,67,0.06)] dark:border dark:border-border">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#e3f5ec] text-[#156b55] dark:bg-primary/15 dark:text-primary"><ShoppingBag className="h-8 w-8" /></span>
          <p className="mt-3 text-[14.5px] font-semibold text-[#13304a] dark:text-accent">{tr(orders.length ? "mnOrdNoneHere" : "shNoOrders")}</p>
          {!orders.length && <p className="mt-1 text-[13px] text-accent-subtle">{tr("shNoOrdersDesc")}</p>}
        </section>
      ) : (
        <ul className="space-y-3.5">
          {list.map((o) => {
            const first = o.items[0];
            const more = o.items.length - 1;
            const Icon = STATUS_ICON[o.status];
            const step = nextStep(o);
            const expanded = !!open[o.id];
            const cancelled = o.status === "cancelled";
            return (
              <li key={o.id} className="rounded-[22px] bg-surface shadow-[0_6px_20px_rgba(14,59,67,0.06)] dark:border dark:border-border">
                <div className="px-3.5 pt-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11.5px] text-[#3a5468] dark:text-accent-subtle">{tr("mnOrdId")}</p>
                      <p className="flex items-center gap-1.5 text-[15px] font-bold text-[#13304a] dark:text-accent">
                        {o.orderNumber}
                        <button type="button" onClick={() => void copy(o.orderNumber)} aria-label={tr("mnOrdCopy")} className="-m-1.5 flex h-9 w-9 items-center justify-center rounded-full text-[#156b55] hover:bg-[#eef8f3] dark:text-primary"><Copy className="h-4 w-4" /></button>
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#e3f5ec] px-2.5 py-1 text-[11.5px] font-medium text-[#13304a] dark:bg-primary/15 dark:text-accent"><CalendarDays className="h-3.5 w-3.5 text-[#156b55] dark:text-primary" />{fmtDate(o.createdAt)}</span>
                  </div>
                  <div className="mt-2.5 flex items-center gap-3 border-t border-[#e8f0ed] pt-3 dark:border-border">
                    <span className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#f3f8f6] dark:bg-surface-secondary">{first?.thumbnail ? <img src={first.thumbnail} alt="" className="h-full w-full object-contain p-1" /> : <ShoppingBag className="m-auto mt-4 h-6 w-6 text-[#156b55]/50" />}</span>
                    <p className="min-w-0 flex-1 text-[12.5px]/[1.35] text-[#13304a] dark:text-accent">
                      <span className="line-clamp-2">{first ? `${first.qty} × ${first.name}` : ""}</span>
                      {more > 0 ? <span className="text-[11.5px] text-[#3a5468] dark:text-accent-subtle">{tr("mnOrdMore").replace("{n}", String(more))}</span> : null}
                    </p>
                    <span className="shrink-0 self-start text-[14.5px] font-bold text-[#156b55] dark:text-primary">{formatLKR(o.total, language)}</span>
                  </div>
                </div>

                {/* Status box: what is happening, the next step, and the progress line. */}
                <div className={cn("mx-3 mt-2.5 rounded-[16px] px-3 py-2.5", cancelled ? "bg-danger-light" : "bg-gradient-to-br from-[#eef9f4] to-[#e0f3ea] dark:from-surface-tertiary dark:to-surface-tertiary")}>
                  <div className="flex items-start gap-3">
                    <Icon className={cn("mt-0.5 h-6 w-6 shrink-0", cancelled ? "text-danger-fg" : "text-[#156b55] dark:text-primary")} strokeWidth={1.7} />
                    <div className="min-w-0 flex-1">
                      <p className={cn("text-[14px] font-bold leading-tight", cancelled ? "text-danger-fg" : "text-[#156b55] dark:text-primary")}>{tr(`mnOrdSt_${o.status}`)}</p>
                      <p className="mt-0.5 text-[12px]/[1.35] text-[#13304a] dark:text-accent-muted">{cancelled && o.adminNote ? o.adminNote : tr(`mnOrdStSub_${o.status}`)}</p>
                    </div>
                  </div>
                  {step && (
                    <button type="button" onClick={step.run} className="mt-2.5 inline-flex h-9 w-full items-center justify-center gap-2 rounded-full bg-[#156b55] text-[13px] font-semibold text-white dark:bg-primary dark:text-primary-fg">
                      <step.icon className="h-4 w-4" />{step.label}
                    </button>
                  )}
                  {!cancelled && (
                    <ol className="mt-3 flex items-start">
                      {STEPS.map((s, i) => {
                        const done = s.reached.includes(o.status);
                        const current = done && !STEPS[i + 1]?.reached.includes(o.status);
                        return (
                          <li key={s.key} className="flex min-w-0 flex-1 flex-col items-center text-center">
                            <span className="flex w-full items-center">
                              <span className={cn("h-[3px] flex-1", i === 0 ? "invisible" : done ? "bg-[#156b55] dark:bg-primary" : "bg-[#d5e2dd] dark:bg-border")} />
                              <span className={cn("flex shrink-0 items-center justify-center rounded-full", current && o.status !== "delivered" ? "h-7 w-7 bg-[#156b55] text-white ring-4 ring-[#156b55]/15 dark:bg-primary" : done ? "h-5 w-5 bg-[#156b55] text-white dark:bg-primary" : "h-5 w-5 bg-[#cfd8de] text-white dark:bg-border-strong")}>
                                {current && o.status !== "delivered" ? <Icon className="h-3.5 w-3.5" /> : <Check className="h-3 w-3" strokeWidth={3} />}
                              </span>
                              <span className={cn("h-[3px] flex-1", i === STEPS.length - 1 ? "invisible" : STEPS[i + 1].reached.includes(o.status) ? "bg-[#156b55] dark:bg-primary" : "bg-[#d5e2dd] dark:bg-border")} />
                            </span>
                            <span className={cn("mt-1 px-0.5 text-[10.5px] leading-tight", current ? "font-semibold text-[#156b55] dark:text-primary" : "text-[#3a5468] dark:text-accent-subtle")}>{tr(s.key)}</span>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>

                {/* Payment line (the design's "Expected delivery / Time window" strip: the shop records neither). */}
                <div className="mx-3 mt-2 flex items-center gap-2.5 rounded-[14px] bg-[#f2f5f7] px-3 py-2 dark:bg-surface-secondary">
                  {o.paymentMethod === "card" ? <CreditCard className="h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" /> : <Landmark className="h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" />}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] text-[#3a5468] dark:text-accent-subtle">{tr("mnOrdPayment")}</span>
                    <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#13304a] dark:text-accent">
                      {o.paymentMethod === "card" ? <><CardBrandLogo brand={o.cardBrand} className="h-4 w-7" />•••• {o.cardLast4}</> : tr("shBankTransfer")}
                    </span>
                  </span>
                  <span className="h-8 border-l border-[#d5dee3] dark:border-border" />
                  <span className="shrink-0 text-right">
                    <span className="block text-[11px] text-[#3a5468] dark:text-accent-subtle">{tr("shTotal")}</span>
                    <span className="block text-[12.5px] font-semibold text-[#13304a] dark:text-accent">{formatLKR(o.total, language)}</span>
                  </span>
                </div>

                {/* Order details, folded. */}
                <button type="button" aria-expanded={expanded} onClick={() => setOpen((m) => ({ ...m, [o.id]: !m[o.id] }))} className="mt-0.5 flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left">
                  <FileText className="h-[18px] w-[18px] shrink-0 text-[#156b55] dark:text-primary" />
                  <span className="min-w-0 flex-1 text-[13px] font-semibold text-[#13304a] dark:text-accent">{tr("mnOrdDetails")}</span>
                  <ChevronDown className={cn("h-4 w-4 shrink-0 text-[#13304a] transition-transform dark:text-accent-subtle", expanded && "rotate-180")} />
                </button>
                {expanded && (
                  <div className="space-y-3 border-t border-[#e8f0ed] px-3.5 pb-3.5 pt-3 dark:border-border">
                    <ul className="space-y-2">
                      {o.items.map((item) => (
                        <li key={item.productId} className="flex items-center gap-2.5">
                          <span className="h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-[#f3f8f6] dark:bg-surface-secondary">{item.thumbnail ? <img src={item.thumbnail} alt="" className="h-full w-full object-cover" /> : null}</span>
                          <span className="min-w-0 flex-1 text-[12.5px] text-[#13304a] dark:text-accent"><span className="font-semibold">{item.qty} ×</span> {item.name}</span>
                          {o.status === "delivered" ? (
                            <button type="button" onClick={() => navigate(`/pets/shop/product/${item.productId}#reviews`)} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#fff4dc] px-2.5 text-xs font-semibold text-[#9a6206] dark:bg-warning/15 dark:text-warning-fg">
                              <Star className="h-3 w-3" fill="currentColor" strokeWidth={0} />{tr("shRateItem")}
                            </button>
                          ) : <span className="shrink-0 text-[12px] text-[#3a5468] dark:text-accent-subtle">{formatLKR(item.price * item.qty, language)}</span>}
                        </li>
                      ))}
                    </ul>
                    <dl className="space-y-1 rounded-2xl bg-[#f6faf8] px-3 py-2 text-[12.5px] dark:bg-surface-secondary">
                      <div className="flex justify-between"><dt className="text-[#3a5468] dark:text-accent-subtle">{tr("shSubtotal")}</dt><dd className="text-[#13304a] dark:text-accent">{formatLKR(o.subtotal, language)}</dd></div>
                      <div className="flex justify-between"><dt className="text-[#3a5468] dark:text-accent-subtle">{tr("ctDeliveryFee")}</dt><dd className="text-[#13304a] dark:text-accent">{o.deliveryFee ? formatLKR(o.deliveryFee, language) : tr("shFree")}</dd></div>
                      <div className="flex justify-between border-t border-[#e3ece9] pt-1 font-bold dark:border-border"><dt className="text-[#13304a] dark:text-accent">{tr("shTotal")}</dt><dd className="text-[#156b55] dark:text-primary">{formatLKR(o.total, language)}</dd></div>
                    </dl>
                    <p className="text-[12px]/[1.45] text-[#3a5468] dark:text-accent-subtle"><span className="font-semibold text-[#13304a] dark:text-accent">{tr("mnOrdDeliverTo")}:</span> {[o.delivery.name, o.delivery.address, o.delivery.city].filter(Boolean).join(", ")}</p>
                    {o.adminNote && o.status === "awaiting_payment" ? <p className="rounded-xl bg-warning-light px-3 py-2 text-[13px] text-warning-fg"><span className="font-semibold">{tr("shShopNote")}:</span> {o.adminNote}</p> : null}
                    <div className="flex flex-wrap gap-2">
                      {o.status === "awaiting_payment" && o.gateway !== "payhere" && (
                        <button type="button" onClick={() => onShowPayInfo(o)} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#e3f5ec] px-3.5 text-[12.5px] font-semibold text-[#156b55] dark:bg-primary/15 dark:text-primary"><Wallet className="h-4 w-4" />{tr("shPaymentDetails")}</button>
                      )}
                      {(o.status === "awaiting_payment" || o.status === "payment_submitted") && (
                        <button type="button" onClick={() => void cancel(o)} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-danger-light px-3.5 text-[12.5px] font-semibold text-danger-fg"><XCircle className="h-4 w-4" />{tr("shCancelOrder")}</button>
                      )}
                      <button type="button" onClick={() => onHelp(o)} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#eef3f1] px-3.5 text-[12.5px] font-semibold text-[#13304a] dark:bg-surface-secondary dark:text-accent"><Headphones className="h-4 w-4" />{tr("mnOrdHelpThis")}</button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <HelpRequests tickets={tickets} />

      {/* Need Help? — opens the shop help desk (support ticket) */}
      <div className="flex items-center gap-3 rounded-[22px] bg-[#eef8f3] px-3.5 py-3 dark:bg-surface-secondary">
        <Headphones aria-hidden="true" className="h-7 w-7 shrink-0 text-[#13304a] dark:text-primary" strokeWidth={1.7} />
        <div className="min-w-0 flex-1">
          <p className="text-[min(3.6vw,14px)] font-bold text-[#13304a] dark:text-accent">{tr("kkNeedHelp")}</p>
          <p className="text-[12px]/[1.35] text-[#3a5468] dark:text-accent-muted">{tr("kkSupportHere")}</p>
        </div>
        <button type="button" onClick={() => onHelp(null)} className="inline-flex h-9 shrink-0 items-center rounded-full border-[1.5px] border-[#156b55] bg-surface px-3.5 text-[12.5px] font-semibold text-[#156b55] dark:border-primary dark:text-primary">{tr("kkContactUs")}</button>
      </div>
    </div>
  );
}
