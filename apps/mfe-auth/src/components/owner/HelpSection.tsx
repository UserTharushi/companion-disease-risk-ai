import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronRight, CircleCheck, Clock, LifeBuoy, Plus, Receipt, Tag } from "lucide-react";
import { cn } from "../../lib/utils";
import { toast } from "../../lib/use-toast";
import { t, useLanguageStore } from "../../lib/language";
import { useIsPhone } from "../../lib/use-phone";
import { listMyTickets, replyToTicket, type Ticket } from "../../lib/admin-api";
import { listOrders, type ShopOrder } from "../../lib/shop-api";
import { useUrlState } from "../../lib/use-url-state";
import { PhoneArtHero } from "../ui/phone-art-hero";
import { PhoneDetailPage, PhonePillTabs } from "../ui/role-phone";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { EmptyState, Skeleton } from "../ui/page";
import { LeafBanner } from "./OwnerDesk";
import { GetHelpDialog } from "../shop/ShopHelp";
import { TicketThread } from "../support/TicketThread";
import messagesHeroArt from "../../assets/images/messages-hero-kk.webp";

type View = "active" | "resolved";

const STATUS_KEY: Record<Ticket["status"], string> = { open: "supSt_open", "in-progress": "supSt_progress", resolved: "supSt_resolved" };
const STATUS_TONE: Record<Ticket["status"], string> = {
  open: "bg-[#e7f0fb] text-[#2563a8] dark:bg-info/15 dark:text-info-fg",
  "in-progress": "bg-[#fdf3dd] text-[#a86a00] dark:bg-warning/15 dark:text-warning-fg",
  resolved: "bg-[#e6f6ec] text-[#1f7a4d] dark:bg-success/15 dark:text-success-fg",
};
const NAVY = "text-[#13304a] dark:text-accent";
const SUB = "text-[#3a5468] dark:text-accent-muted";

function StatusPill({ status, tr }: { status: Ticket["status"]; tr: (k: string) => string }) {
  const Icon = status === "resolved" ? CircleCheck : Clock;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-semibold", STATUS_TONE[status])}>
      <Icon className="h-3.5 w-3.5" />{tr(STATUS_KEY[status])}
    </span>
  );
}

/**
 * Owner "Help & support": every help request the owner has raised, in one place — Active / Resolved, a New request
 * button, and each request as a conversation with the shop team (TicketThread). "Get help" on an order is a shortcut
 * into the same form, prefilled with that order.
 */
export function HelpSection() {
  const language = useLanguageStore((s) => s.language);
  const tr = (key: string) => t(language, key);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const isPhone = useIsPhone();
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useUrlState<View>("hv", "active", ["active", "resolved"]);
  const [openId, setOpenId] = useUrlState<string>("ticket", "");
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  const [asking, setAsking] = useState(false);

  const load = () => {
    setFailed(false);
    listMyTickets().then(setTickets).catch(() => { setFailed(true); setTickets([]); });
  };
  useEffect(load, []);
  // Replies from the shop team arrive while the page is open.
  useEffect(() => { const id = window.setInterval(() => listMyTickets().then(setTickets).catch(() => undefined), 60_000); return () => window.clearInterval(id); }, []);

  const active = useMemo(() => (tickets ?? []).filter((tk) => tk.status !== "resolved"), [tickets]);
  const resolved = useMemo(() => (tickets ?? []).filter((tk) => tk.status === "resolved"), [tickets]);
  const shown = view === "resolved" ? resolved : active;
  const open = (tickets ?? []).find((tk) => tk.id === openId) ?? null;

  const newRequest = () => { listOrders().then(setOrders).catch(() => setOrders([])); setAsking(true); };
  const date = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) : "");
  const lastLine = (tk: Ticket) => {
    const last = tk.replies?.length ? tk.replies[tk.replies.length - 1] : null;
    if (last) return `${last.by === "admin" ? tr("k2ShopTeam") : tr("k2You")}: ${last.text}`;
    return tk.body ?? "";
  };
  const waitingReply = (tk: Ticket) => tk.replies?.length ? tk.replies[tk.replies.length - 1].by === "admin" && tk.status !== "resolved" : false;

  async function reply(tk: Ticket, text: string) {
    try {
      const updated = await replyToTicket(tk.id, text);
      setTickets((prev) => (prev ?? []).map((x) => (x.id === updated.id ? updated : x)));
      return true;
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" });
      return false;
    }
  }

  const addButton = (
    <button type="button" onClick={newRequest}
      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#156b55] px-4 text-[13.5px] font-semibold text-white shadow-[0_6px_14px_rgba(21,107,85,0.22)] hover:bg-[#0f5545] active:scale-[0.98] dark:bg-primary dark:text-primary-fg lg:h-11 lg:px-5 lg:text-[14.5px]">
      <Plus className="h-4 w-4" />{tr("k2NewRequest")}
    </button>
  );

  const card = (tk: Ticket) => (
    <li key={tk.id}>
      <button type="button" onClick={() => setOpenId(tk.id)}
        className="flex h-full w-full items-start gap-3 rounded-[20px] bg-surface p-3.5 text-left shadow-[0_4px_16px_rgba(14,59,67,0.06)] transition hover:shadow-[0_6px_20px_rgba(14,59,67,0.1)] lg:p-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><LifeBuoy className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <span className="text-[13px] font-bold text-[#156b55] dark:text-primary">#{tk.number}</span>
            <StatusPill status={tk.status} tr={tr} />
          </span>
          <span className={cn("mt-1 block text-[15px] font-bold leading-snug [overflow-wrap:anywhere] first-letter:uppercase", NAVY)}>{tk.subject}</span>
          {lastLine(tk) ? <span className={cn("mt-0.5 line-clamp-2 block text-[12.5px]/[1.45] [overflow-wrap:anywhere]", SUB)}>{lastLine(tk)}</span> : null}
          <span className={cn("mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]", SUB)}>
            <span className="inline-flex items-center gap-1"><Tag className="h-3.5 w-3.5" />{tr(`supCat_${tk.category}`)}</span>
            {tk.orderNumber ? <span className="inline-flex items-center gap-1"><Receipt className="h-3.5 w-3.5" />#{tk.orderNumber}</span> : null}
            <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />{date(tk.createdAt)}</span>
          </span>
          {waitingReply(tk) ? <span className="mt-2 inline-flex rounded-full bg-[#156b55] px-2.5 py-0.5 text-[11.5px] font-semibold text-white dark:bg-primary dark:text-primary-fg">{tr("k2NewReply")}</span> : null}
        </span>
        <ChevronRight className="mt-3 h-5 w-5 shrink-0 text-[#13304a] dark:text-accent-faint" />
      </button>
    </li>
  );

  const list = tickets === null ? (
    <div className="space-y-2.5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 rounded-[20px]" />)}</div>
  ) : failed ? (
    <EmptyState tone="error" icon={LifeBuoy} title={tr("k2LoadFailed")} action={<button type="button" onClick={load} className="h-10 rounded-full bg-[#156b55] px-5 text-[14px] font-semibold text-white">{tr("tryAgain")}</button>} />
  ) : shown.length === 0 ? (
    <div className="rounded-[20px] bg-surface shadow-[0_4px_16px_rgba(14,59,67,0.06)]">
      <EmptyState icon={LifeBuoy} title={tr(view === "resolved" ? "k2NoResolved" : "k2NoActive")} description={view === "resolved" ? undefined : tr("k2NoActiveSub")} />
    </div>
  ) : (
    <ul className={cn("grid gap-2.5", !isPhone && "gap-3 xl:grid-cols-2")}>{shown.map(card)}</ul>
  );

  const tabs = [
    { key: "active" as const, label: tr("k2Active"), icon: Clock, count: active.length },
    { key: "resolved" as const, label: tr("supTabResolved"), icon: CircleCheck, count: resolved.length },
  ];

  const detailHead = open ? (
    <div className="flex items-start gap-3">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-surface text-[#156b55] shadow-xs dark:text-primary"><LifeBuoy className="h-6 w-6" /></span>
      <div className="min-w-0 flex-1">
        <p className={cn("text-[17px]/[1.3] font-bold [overflow-wrap:anywhere] first-letter:uppercase", NAVY)}>{open.subject}</p>
        <p className={cn("mt-0.5 text-[13px] font-medium", SUB)}>#{open.number}</p>
        <p className={cn("mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px]", SUB)}>
          <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />{date(open.createdAt)}</span>
          <span className="inline-flex items-center gap-1"><Tag className="h-3.5 w-3.5" />{tr(`supCat_${open.category}`)}</span>
          {open.orderNumber ? <span className="inline-flex items-center gap-1"><Receipt className="h-3.5 w-3.5" />#{open.orderNumber}</span> : null}
        </p>
        <div className="mt-2.5"><StatusPill status={open.status} tr={tr} /></div>
      </div>
    </div>
  ) : null;
  const detailBody = open ? (
    <>
      <TicketThread ticket={open} viewer="owner" onReply={(text) => reply(open, text)} />
      <p className={cn("px-1 text-[12px]/[1.45]", SUB)}>{tr(open.status === "resolved" ? "k2ResolvedNote" : "k2ReplyNote")}</p>
    </>
  ) : null;

  return (
    <div className="animate-in space-y-4">
      {isPhone ? (
        <>
          <PhoneArtHero art={messagesHeroArt} icon={null} height={47.54} clear={50} stroke title={tr("k2HelpTitle")} subtitle={tr("k2HelpSub")} titleClass="text-[min(6vw,24px)]/[1.12]" />
          <PhonePillTabs<View> solid label={tr("k2HelpTitle")} value={view} onChange={setView} tabs={tabs} />
          <div className="flex items-center justify-between gap-3">
            <h3 className={cn("text-[15.5px] font-bold", NAVY)}>{tr("k2YourRequests")}</h3>
            {addButton}
          </div>
          {list}
          <p className={cn("rounded-2xl bg-[#e8f6f0] px-4 py-3 text-[12.5px]/[1.45] dark:bg-surface-secondary", SUB)}>{tr("k2OrderTip")}</p>
        </>
      ) : (
        <>
          <LeafBanner icon={<LifeBuoy className="h-9 w-9" strokeWidth={1.8} />} title={tr("k2HelpTitle")} subtitle={tr("k2HelpSub")} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="tablist" aria-label={tr("k2HelpTitle")} className="inline-flex gap-1 rounded-full border border-[#e3efea] bg-surface p-1 shadow-xs dark:border-border">
              {tabs.map((tb) => {
                const on = view === tb.key;
                return (
                  <button key={tb.key} type="button" role="tab" aria-selected={on} onClick={() => setView(tb.key)}
                    className={cn("inline-flex h-11 items-center gap-2 rounded-full px-5 text-[15px] font-semibold transition-colors", on ? "bg-[#156b55] text-white shadow-sm dark:bg-primary dark:text-primary-fg" : "text-[#13304a] hover:bg-surface-secondary dark:text-accent")}>
                    <tb.icon className="h-[18px] w-[18px]" />{tb.label}
                    <span className={cn("flex h-6 min-w-[1.5rem] items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums", on ? "bg-white/25" : "bg-surface-secondary")}>{tb.count}</span>
                  </button>
                );
              })}
            </div>
            {addButton}
          </div>
          {list}
          <p className={cn("rounded-[20px] bg-[#e8f6f0] px-5 py-3.5 text-[14px] dark:bg-surface-secondary", SUB)}>{tr("k2OrderTip")}</p>
        </>
      )}

      {isPhone ? (
        <PhoneDetailPage open={Boolean(open)} title={open ? `#${open.number}` : ""} backLabel={tr("supClose")} onClose={() => setOpenId("")}>
          {open && (
            <>
              <section className="rounded-2xl bg-gradient-to-r from-[#eef8f4] to-[#e1f2ea] p-3.5 dark:from-surface-secondary dark:to-surface">{detailHead}</section>
              {detailBody}
            </>
          )}
        </PhoneDetailPage>
      ) : (
        <Dialog open={Boolean(open)} onOpenChange={(o) => { if (!o) setOpenId(""); }}>
          <DialogContent className="max-w-xl overflow-hidden rounded-3xl p-0">
            {open && (
              <div className="flex max-h-[inherit] flex-col">
                <DialogHeader className="shrink-0 space-y-0 bg-gradient-to-r from-[#eef8f4] to-[#e1f2ea] px-6 pb-4 pt-5 text-left dark:from-surface-secondary dark:to-surface">
                  <DialogTitle className="sr-only">#{open.number} · {open.subject}</DialogTitle>
                  <DialogDescription className="sr-only">{tr("k2HelpTitle")}</DialogDescription>
                  <div className="pr-8">{detailHead}</div>
                </DialogHeader>
                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 py-4">{detailBody}</div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      )}

      <GetHelpDialog open={asking} orders={orders} onClose={() => setAsking(false)}
        onSent={(tk) => { setAsking(false); setTickets((prev) => [tk, ...(prev ?? [])]); setView("active"); setOpenId(tk.id); }} />
    </div>
  );
}
