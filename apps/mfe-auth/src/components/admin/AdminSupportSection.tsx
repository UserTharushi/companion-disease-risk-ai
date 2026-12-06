import { useEffect, useMemo, useState, type ReactNode } from "react";
import { LeafBanner } from "../owner/OwnerDesk";
import {
  ArrowDownWideNarrow, Asterisk, BellRing, CalendarDays, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, CircleDot, Clock, Copy, CreditCard, Eye, Headphones, LayoutList, LifeBuoy, Loader2, Mail, MessageCircle,
  Package, Phone, Receipt, RotateCcw, Search, ShoppingCart, Tag, User, type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { toast } from "../../lib/use-toast";
import { t, useLanguageStore } from "../../lib/language";
import { replyToTicket, updateTicketPriority, updateTicketStatus, type Ticket, type TicketCategory } from "../../lib/admin-api";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { EmptyState, Skeleton } from "../ui/page";
import { PhoneDetailPage, PhonePillTabs, PhoneSearch } from "../ui/role-phone";
import { SortMenu } from "../ui/sort-menu";
import { AD_CARD, AD_NAVY, AD_SUB, AdminFilterMenu, AdminHero, AdminNoteCard } from "./AdminPhone";
import { AdminStatCard } from "./AdminOverview";
import admSupportArt from "../../assets/images/adm-support-card-d2.webp";
import supportEmpty from "../../assets/images/adm-support-empty-d2.webp";
import { useIsPhone } from "../../lib/use-phone";
import { TicketThread } from "../support/TicketThread";
import { formatPhone } from "../ui/phone-field";
import { confirmAction, fill } from "../ConfirmHost";
import { DateRangeFilter, FilterSelect, MoreMenu, inDateRange } from "./AdminUI";

type Status = Ticket["status"];
type Priority = Ticket["priority"];
type SortKey = "newest" | "oldest" | "priority";

const PAGE_SIZE = 6;
const STATUSES: Status[] = ["open", "in-progress", "resolved"];
type Tab = "all" | Status;
const TABS: Tab[] = ["all", ...STATUSES];
const PRIORITIES: Priority[] = ["high", "medium", "low"];
const STATUS_KEY: Record<Status, string> = { open: "supSt_open", "in-progress": "supSt_progress", resolved: "supSt_resolved" };
const TAB_KEY: Record<Tab, string> = { all: "filterAll", open: "supTabOpen", "in-progress": "supTabProgress", resolved: "supTabResolved" };
const TAB_ICON: Record<Tab, LucideIcon> = { all: LayoutList, open: LifeBuoy, "in-progress": Clock, resolved: CircleCheck };

/** Category chips (design): tinted with an icon. Older platform categories fall back to grey. */
const CATEGORY_STYLE: Partial<Record<TicketCategory, { icon: LucideIcon; cls: string }>> = {
  order_delivery: { icon: ShoppingCart, cls: "bg-[#e3f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary" },
  product: { icon: Package, cls: "bg-[#e3eefc] text-[#2f62b8] dark:bg-info/15 dark:text-info-fg" },
  payment: { icon: CreditCard, cls: "bg-[#eeeafd] text-[#6c4fd6] dark:bg-primary/15 dark:text-primary" },
};
const GENERAL_STYLE = { icon: MessageCircle, cls: "bg-[#eef1f3] text-[#3a5468] dark:bg-surface-secondary dark:text-accent-muted" };

const PRIORITY_STYLE: Record<Priority, { icon: LucideIcon; cls: string }> = {
  high: { icon: CircleAlert, cls: "bg-[#fdeee3] text-[#e0661b] dark:bg-warning/15 dark:text-warning-fg" },
  medium: { icon: Asterisk, cls: "bg-[#fdf3dd] text-[#c98a06] dark:bg-warning/15 dark:text-warning-fg" },
  low: { icon: CircleDot, cls: "bg-[#e6f6ec] text-[#1f9254] dark:bg-success/15 dark:text-success-fg" },
};
const STATUS_STYLE: Record<Status, { icon: LucideIcon; cls: string }> = {
  open: { icon: BellRing, cls: "bg-[#fdeceb] text-[#d92d20] dark:bg-danger/15 dark:text-danger-fg" },
  "in-progress": { icon: Clock, cls: "bg-[#fdf3dd] text-[#c98a06] dark:bg-warning/15 dark:text-warning-fg" },
  resolved: { icon: CircleCheck, cls: "bg-[#e6f6ec] text-[#1f9254] dark:bg-success/15 dark:text-success-fg" },
};

function useTr() {
  const language = useLanguageStore((s) => s.language);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-US";
  return { language, locale, tr: (key: string) => t(language, key) };
}

function Chip({ icon: Icon, cls, label }: { icon: LucideIcon; cls: string; label: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-medium", cls)}>
      <Icon className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />{label}
    </span>
  );
}
function CategoryChip({ category }: { category: TicketCategory }) {
  const { tr } = useTr();
  const style = CATEGORY_STYLE[category] ?? GENERAL_STYLE;
  return <Chip {...style} label={tr(`supCat_${category}`)} />;
}
const StatusChip = ({ status }: { status: Status }) => { const { tr } = useTr(); return <Chip {...STATUS_STYLE[status]} label={tr(STATUS_KEY[status])} />; };

/**
 * Admin "Support tickets": requests owners raise from the shop's Get help
 * (and older platform tickets). Moving a ticket on notifies the customer.
 */
export function AdminSupportSection({ tickets, onUpdated, onAudit }: {
  tickets: Ticket[] | null;
  onUpdated: (t: Ticket) => void;
  onAudit?: (action: string, target: string) => void;
}) {
  const { tr, locale } = useTr();
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | TicketCategory>("all");
  const [priority, setPriority] = useState<"all" | Priority>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<SortKey>("newest");
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<Ticket | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const categories = useMemo(() => {
    const seen = new Set<TicketCategory>(["order_delivery", "product", "payment", "general"]);
    for (const tk of tickets ?? []) seen.add(tk.category);
    return [...seen];
  }, [tickets]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^#/, "");
    return (tickets ?? [])
      .filter((tk) => tab === "all" || tk.status === tab)
      .filter((tk) => category === "all" || tk.category === category)
      .filter((tk) => priority === "all" || tk.priority === priority)
      .filter((tk) => !tk.createdAt || inDateRange(tk.createdAt, from, to))
      .filter((tk) => !q || [tk.number, tk.raisedBy, tk.subject, tk.contactEmail ?? "", tk.contactPhone ?? "", tk.orderNumber ?? ""].join(" ").toLowerCase().includes(q))
      .sort((a, b) => {
        const newest = (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
        if (sort === "oldest") return -newest;
        if (sort === "priority") return PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority) || newest;
        return newest;
      });
  }, [tickets, tab, query, category, priority, from, to, sort]);
  useEffect(() => { setPage(1); }, [tab, query, category, priority, from, to, sort]);
  useEffect(() => { setViewing((v) => (v ? (tickets ?? []).find((tk) => tk.id === v.id) ?? null : v)); }, [tickets]);

  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const sortMenu = (
    <SortMenu<SortKey>
      label={tr("sortBy")}
      value={sort}
      onChange={setSort}
      options={[
        { key: "newest", icon: CalendarDays, label: tr("k1SortNewest") },
        { key: "oldest", icon: Clock, label: tr("k1SortOldest") },
        { key: "priority", icon: ArrowDownWideNarrow, label: tr("k1SortPriority") },
      ]}
    />
  );
  const filtered = query.trim() !== "" || category !== "all" || priority !== "all" || from !== "" || to !== "";

  const when = (iso?: string) => {
    if (!iso) return { date: "—", time: "" };
    const d = new Date(iso);
    return { date: d.toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric" }), time: d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: true }) };
  };

  async function setStatus(tk: Ticket, status: Status) {
    if (status === "resolved" && !(await confirmAction({
      tone: "success", title: fill(tr("supResolveQ"), { n: `#${tk.number}` }), description: tr("supResolveDesc"), confirmLabel: tr("supResolve"),
    }))) return;
    setBusy(tk.id);
    try {
      const updated = await updateTicketStatus(tk.id, status);
      onUpdated(updated);
      onAudit?.(tr(status === "resolved" ? "supResolve" : status === "open" ? "supReopen" : "supMarkProgress"), `#${tk.number} ${tk.subject}`);
      toast({ title: tr("supUpdated"), description: `#${tk.number} · ${tr(STATUS_KEY[status])}`, variant: "success" });
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" });
    } finally { setBusy(null); }
  }
  async function setPri(tk: Ticket, p: Priority) {
    if (p === tk.priority) return;
    setBusy(tk.id);
    try {
      onUpdated(await updateTicketPriority(tk.id, p));
      toast({ title: tr("supUpdated"), description: `#${tk.number} · ${tr(`supPri_${p}`)}`, variant: "success" });
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" });
    } finally { setBusy(null); }
  }
  async function reply(tk: Ticket, text: string) {
    try {
      onUpdated(await replyToTicket(tk.id, text));
      onAudit?.(tr("k2AuditReplied"), `#${tk.number} ${tk.subject}`);
      return true;
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" });
      return false;
    }
  }
  async function copyId(tk: Ticket) {
    try { await navigator.clipboard.writeText(`#${tk.number}`); toast({ title: tr("supCopied"), description: `#${tk.number}`, variant: "success" }); }
    catch { toast({ title: tr("actionFailed"), variant: "error" }); }
  }
  /** The status moves a ticket can make from where it is. */
  const moves = (tk: Ticket) => [
    tk.status === "open" ? { icon: Clock, label: tr("supMarkProgress"), onSelect: () => void setStatus(tk, "in-progress") } : null,
    tk.status !== "resolved" ? { icon: CircleCheck, label: tr("supResolve"), onSelect: () => void setStatus(tk, "resolved") } : null,
    tk.status === "resolved" ? { icon: RotateCcw, label: tr("supReopen"), onSelect: () => void setStatus(tk, "open") } : null,
  ];

  const isPhone = useIsPhone();

  return (
    <div className="animate-in space-y-5 max-sm:space-y-3">
      {isPhone ? (
        <>
          {/* "Pet Support Tickets Empty State.png": art card, status pills, search + Filter (category, priority). */}
          <AdminHero wide={1} art={admSupportArt} ratio={0.2704} left={0.24} clear={0.59} title={tr("supTitleShort")} subtitle={tr("d2SupportSub")} />
          <PhonePillTabs<Tab>
            solid
            value={tab}
            onChange={setTab}
            label={tr("supColStatus")}
            tabs={TABS.map((st) => ({ key: st, label: tr(TAB_KEY[st]), icon: TAB_ICON[st], tone: st === "all" ? "text-[#156b55]" : st === "open" ? "text-[#2563a8]" : st === "in-progress" ? "text-[#f59e0b]" : "text-[#22a06b]", count: (tickets ?? []).filter((tk) => st === "all" || tk.status === st).length }))}
          />
          <PhoneSearch value={query} onChange={setQuery} placeholder={tr("supSearchPh")}>
            <AdminFilterMenu
              label={tr("d2Filter")}
              active={category !== "all" || priority !== "all"}
              groups={[
                { label: tr("supColCategory"), value: category, onChange: (k) => setCategory(k as "all" | TicketCategory), options: [{ key: "all", label: tr("supAllCategories") }, ...categories.map((c) => ({ key: c, label: tr(`supCat_${c}`) }))] },
                { label: tr("supColPriority"), value: priority, onChange: (k) => setPriority(k as "all" | Priority), options: [{ key: "all", label: tr("supAllPriority") }, ...PRIORITIES.map((pr) => ({ key: pr, label: tr(`supPri_${pr}`) }))] },
              ]}
            />
          </PhoneSearch>
        </>
      ) : (
      <>
      {/* "Pet Care Support Ticket Dashboard.png": banner, then Total / Open / In progress / Resolved */}
      <LeafBanner icon={<LifeBuoy className="h-9 w-9" strokeWidth={1.8} />} title={tr("navSupport")} />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <AdminStatCard tint="mint" icon={LifeBuoy} value={tickets ? tickets.length : "–"} label={tr("d2TotalTickets")} onClick={() => setTab("all")} />
        <AdminStatCard tint="blue" icon={TAB_ICON.open} value={tickets ? tickets.filter((tk) => tk.status === "open").length : "–"} label={tr(TAB_KEY.open)} onClick={() => setTab("open")} />
        <AdminStatCard tint="sun" icon={Clock} value={tickets ? tickets.filter((tk) => tk.status === "in-progress").length : "–"} label={tr(TAB_KEY["in-progress"])} onClick={() => setTab("in-progress")} />
        <AdminStatCard tint="mint" icon={CircleCheck} value={tickets ? tickets.filter((tk) => tk.status === "resolved").length : "–"} label={tr(TAB_KEY.resolved)} onClick={() => setTab("resolved")} />
      </div>

      {/* Status tabs with counts */}
      <div role="tablist" aria-label={tr("supColStatus")} className="flex w-full gap-1 overflow-x-auto rounded-2xl border border-[#e3efea] bg-surface p-1.5 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border sm:inline-flex sm:w-auto max-sm:gap-5 max-sm:rounded-none max-sm:border-0 max-sm:border-b max-sm:bg-transparent max-sm:p-0 max-sm:shadow-none [scrollbar-width:none]">
        {TABS.map((st) => {
          const Icon = TAB_ICON[st];
          const active = tab === st;
          const n = (tickets ?? []).filter((tk) => st === "all" || tk.status === st).length;
          return (
            <button key={st} type="button" role="tab" aria-selected={active} onClick={() => setTab(st)}
              className={cn(
                "flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 text-[14px] font-medium transition-colors sm:flex-none sm:px-6 max-sm:min-h-10 max-sm:flex-none max-sm:rounded-none max-sm:border-b-2 max-sm:border-transparent max-sm:px-0.5 max-sm:text-[14px] max-sm:[&>svg]:hidden",
                active ? "bg-[#156b55] text-white shadow-sm dark:bg-primary max-sm:border-[#156b55] max-sm:bg-transparent max-sm:font-semibold max-sm:text-[#156b55] max-sm:shadow-none max-sm:dark:bg-transparent max-sm:dark:text-primary" : "text-[#13304a] hover:bg-surface-secondary dark:text-accent max-sm:text-accent-subtle",
              )}>
              <Icon className="h-5 w-5" strokeWidth={1.75} />{tr(TAB_KEY[st])}<span className="ml-1 tabular-nums">({n})</span>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2.5 max-sm:gap-2">
        <label className="relative min-w-[240px] flex-[2] max-sm:basis-full">
          <span className="sr-only">{tr("supSearchPh")}</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-faint" aria-hidden="true" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("supSearchPh")}
            className="h-11 w-full rounded-xl border border-[#dfece7] bg-surface pl-11 pr-4 text-[14px] text-accent outline-none placeholder:text-accent-faint focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 dark:border-border" />
        </label>
        <FilterSelect<"all" | TicketCategory> label={tr("supAllCategories")} value={category} onChange={setCategory} className="min-w-[180px] rounded-xl max-sm:min-w-0" options={[
          { value: "all", label: tr("supAllCategories") }, ...categories.map((c) => ({ value: c, label: tr(`supCat_${c}`) })),
        ]} />
        <FilterSelect<"all" | Priority> label={tr("supAllPriority")} value={priority} onChange={setPriority} className="min-w-[180px] rounded-xl max-sm:min-w-0" options={[
          { value: "all", label: tr("supAllPriority") }, ...PRIORITIES.map((p) => ({ value: p, label: tr(`supPri_${p}`) })),
        ]} />
        <DateRangeFilter className="min-w-[220px] flex-1 max-sm:hidden" from={from} to={to} onChange={(f, tt) => { setFrom(f); setTo(tt); }} locale={locale}
          labels={{ placeholder: tr("selectDateRange"), from: tr("dateFrom"), to: tr("dateTo"), clear: tr("clearDates") }} />
        <div className="flex items-center">{sortMenu}</div>
      </div>
      </>
      )}

      <section className={shown.length > 0 && tickets !== null ? undefined : isPhone ? AD_CARD : "rounded-[20px] border border-[#e3efea] bg-surface p-3 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border sm:p-4"}>
        {tickets === null ? (
          <div className="space-y-2.5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
        ) : shown.length === 0 ? (
          isPhone ? (
            <div className="px-3 py-5 text-center">
              <img src={supportEmpty} alt="" aria-hidden="true" className="mx-auto w-[78%] max-w-[300px] select-none dark:opacity-80" />
              <p className={cn("mt-3 text-[17px] font-extrabold", AD_NAVY)}>{filtered ? tr("supNoMatch") : tr("d2NoTickets")}</p>
              {filtered ? null : <p className={cn("mx-auto mt-1 max-w-[290px] text-[13px]/[1.45]", AD_SUB)}>{tr("d2NoTicketsSub")}</p>}
            </div>
          ) : (
            <EmptyState icon={LifeBuoy} title={filtered ? tr("supNoMatch") : tr("supEmpty")} description={filtered ? undefined : tr("supEmptyDesc")} />
          )
        ) : (
          <ul className={cn(isPhone ? "space-y-2.5" : "grid gap-3 lg:grid-cols-2 2xl:grid-cols-3")}>
            {rows.map((tk) => {
              const initial = tk.raisedBy.trim().charAt(0).toUpperCase() || "?";
              // Only what the list needs: ticket number, the owner's name, the status and ⋮. The rest is in the ticket.
              return (
                <li key={tk.id} className={cn(isPhone ? AD_CARD : "rounded-[18px] border border-[#e3efea] bg-surface shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border", "flex items-stretch gap-3 p-3 sm:p-3.5")}>
                  <button type="button" onClick={() => setViewing(tk)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[15px] font-bold text-[#156b55] dark:bg-primary/15 dark:text-primary">{initial}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-bold text-[#156b55] dark:text-primary">#{tk.number}</span>
                      <span className={cn("block text-[15px] font-semibold leading-snug [overflow-wrap:anywhere]", AD_NAVY)}>{tk.raisedBy}</span>
                    </span>
                  </button>
                  {/* Status in the top-right corner, ⋮ in the bottom-right */}
                  <span className="flex shrink-0 flex-col items-end justify-between gap-2">
                    <button type="button" onClick={() => setViewing(tk)} className="[&>span]:px-2.5 [&>span]:py-1 [&>span]:text-[12px] [&_svg]:h-3.5 [&_svg]:w-3.5"><StatusChip status={tk.status} /></button>
                    <span className="-mb-1 -mr-1"><MoreMenu label={tr("moreActions")} actions={[{ icon: Eye, label: tr("supView"), onSelect: () => setViewing(tk) }, { icon: Copy, label: tr("supCopyId"), onSelect: () => void copyId(tk) }, ...moves(tk)]} /></span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {tickets && shown.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 px-1">
            <p className="text-[13px] text-accent-subtle">
              {fill(tr("supShowing"), { from: String((current - 1) * PAGE_SIZE + 1), to: String((current - 1) * PAGE_SIZE + rows.length), n: String(shown.length) })}
            </p>
            <nav className="flex items-center gap-1.5" aria-label={tr("supColId")}>
              <button type="button" aria-label={tr("shPrevPage")} disabled={current === 1} onClick={() => setPage(current - 1)} className="flex h-10 w-10 items-center justify-center rounded-full border border-border text-accent disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
              {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                <button key={n} type="button" aria-label={fill(tr("shPageN"), { n: String(n) })} aria-current={n === current ? "page" : undefined} onClick={() => setPage(n)}
                  className={cn("h-10 w-10 rounded-full text-sm font-semibold", n === current ? "bg-[#156b55] text-white dark:bg-primary" : "text-accent hover:bg-surface-secondary")}>{n}</button>
              ))}
              <button type="button" aria-label={tr("shNextPage")} disabled={current === pages} onClick={() => setPage(current + 1)} className="flex h-10 w-10 items-center justify-center rounded-full border border-border text-accent disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
            </nav>
          </div>
        )}
      </section>
      {isPhone && (
        <AdminNoteCard icon={<span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#156b55] shadow-sm dark:bg-surface dark:text-primary"><Headphones className="h-6 w-6" /></span>} title={tr("d2SupportNote")} sub={tr("d2SupportNoteSub")} />
      )}

      <TicketDetails
        ticket={viewing}
        busy={Boolean(viewing && busy === viewing.id)}
        onClose={() => setViewing(null)}
        onStatus={(st) => viewing && void setStatus(viewing, st)}
        onPriority={(p) => viewing && void setPri(viewing, p)}
        onReply={(text) => (viewing ? reply(viewing, text) : Promise.resolve(false))}
        when={when}
      />
    </div>
  );
}

/**
 * One ticket, laid out like the shop's order details: a tinted header (number, date, status), the customer card,
 * the message, then category and priority; the next step as equal pill buttons. Phones open it as a full page.
 */
function TicketDetails({ ticket, busy, onClose, onStatus, onPriority, onReply, when }: {
  onReply: (text: string) => Promise<boolean>;
  ticket: Ticket | null;
  busy: boolean;
  onClose: () => void;
  onStatus: (status: Status) => void;
  onPriority: (priority: Priority) => void;
  when: (iso?: string) => { date: string; time: string };
}) {
  const { tr } = useTr();
  const isPhone = useIsPhone();
  const btn = "h-auto min-h-11 whitespace-normal px-3 py-2 leading-tight";
  const actions = ticket ? (
    <div className="grid grid-cols-2 gap-2 [&>*:only-child]:col-span-2">
      {!isPhone && <Button variant="secondary" className={btn} onClick={onClose}>{tr("supClose")}</Button>}
      {ticket.status === "open" && <Button variant="secondary" className={btn} disabled={busy} onClick={() => onStatus("in-progress")}><Clock />{tr("supMarkProgress")}</Button>}
      {ticket.status !== "resolved" && <Button variant="success" className={btn} disabled={busy} onClick={() => onStatus("resolved")}>{busy ? <Loader2 className="animate-spin" /> : <CircleCheck />}{tr("supResolve")}</Button>}
      {ticket.status === "resolved" && <Button variant="secondary" className={btn} disabled={busy} onClick={() => onStatus("open")}><RotateCcw />{tr("supReopen")}</Button>}
    </div>
  ) : null;

  const head = ticket ? (
    <div className="flex items-start gap-3">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-surface text-[#156b55] shadow-xs dark:text-primary"><LifeBuoy className="h-6 w-6" /></span>
      <div className="min-w-0 flex-1">
        <p className={cn("text-[17px]/[1.3] font-bold [overflow-wrap:anywhere] first-letter:uppercase", AD_NAVY)}>{ticket.subject}</p>
        <p className={cn("mt-0.5 text-[13px] font-medium", AD_SUB)}>#{ticket.number}</p>
        <p className={cn("mt-0.5 flex items-center gap-1.5 text-[12.5px]", AD_SUB)}><CalendarDays className="h-3.5 w-3.5 shrink-0" />{when(ticket.createdAt).date} · {when(ticket.createdAt).time}</p>
      </div>
    </div>
  ) : null;

  const row = (Icon: LucideIcon, label: string, value: ReactNode) => (
    <div className="flex items-center gap-3 py-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Icon className="h-[18px] w-[18px]" /></span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-[12px]", AD_SUB)}>{label}</span>
        <span className={cn("block text-[14px] font-semibold [overflow-wrap:anywhere]", AD_NAVY)}>{value}</span>
      </span>
    </div>
  );

  const body = ticket ? (
    <div className="space-y-3">
      {/* Customer */}
      <section className="rounded-2xl border border-[#e3efea] bg-surface px-3.5 py-1 dark:border-border">
        <div className="divide-y divide-[#edf3f0] dark:divide-border">
          {row(User, tr("supColCustomer"), ticket.raisedBy)}
          {ticket.contactPhone ? row(Phone, tr("phone"), <a className="text-[#156b55] hover:underline dark:text-primary" href={`tel:${ticket.contactPhone}`}>{formatPhone(ticket.contactPhone)}</a>) : null}
          {ticket.contactEmail ? row(Mail, tr("email"), <a className="text-[#156b55] hover:underline dark:text-primary" href={`mailto:${ticket.contactEmail}?subject=${encodeURIComponent(`#${ticket.number} ${ticket.subject}`)}`}>{ticket.contactEmail}</a>) : null}
          {ticket.orderNumber ? row(Receipt, tr("supOrder"), `#${ticket.orderNumber}`) : null}
        </div>
      </section>

      {/* The conversation: the owner's message and the replies; the admin answers here (the owner is notified). */}
      <TicketThread ticket={ticket} viewer="admin" onReply={onReply} />

      {/* Category and priority */}
      <section className="rounded-2xl border border-[#e3efea] bg-surface p-3.5 dark:border-border">
        <p className={cn("flex items-center gap-2 text-[13px] font-semibold", AD_SUB)}><Tag className="h-4 w-4" />{tr("supColCategory")}</p>
        <div className="mt-2"><CategoryChip category={ticket.category} /></div>
        <p className={cn("mt-3.5 flex items-center gap-2 text-[13px] font-semibold", AD_SUB)}><CircleAlert className="h-4 w-4" />{tr("supColPriority")}</p>
        <div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup" aria-label={tr("supColPriority")}>
          {PRIORITIES.map((p) => {
            const on = ticket.priority === p;
            const { icon: Icon, cls } = PRIORITY_STYLE[p];
            return (
              <button key={p} type="button" role="radio" aria-checked={on} disabled={busy} onClick={() => onPriority(p)}
                className={cn("flex min-h-10 items-center justify-center gap-1.5 rounded-full px-2 text-[13px] font-semibold transition", on ? cn(cls, "ring-2 ring-current") : "bg-[#f3f6f8] text-[#3a5468] hover:bg-[#e9eff2] dark:bg-surface-secondary dark:text-accent-muted")}>
                <Icon className="h-4 w-4 shrink-0" />{tr(`supPri_${p}`)}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  ) : null;

  if (isPhone) {
    return (
      <PhoneDetailPage open={Boolean(ticket)} title={ticket ? `#${ticket.number}` : ""} backLabel={tr("supClose")} onClose={onClose} footer={actions}>
        {ticket && (
          <>
            <section className="rounded-2xl bg-gradient-to-r from-[#eef8f4] to-[#e1f2ea] p-3.5 dark:from-surface-secondary dark:to-surface">
              {head}
              <div className="mt-3"><StatusChip status={ticket.status} /></div>
            </section>
            {body}
          </>
        )}
      </PhoneDetailPage>
    );
  }
  return (
    <Dialog open={Boolean(ticket)} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-xl overflow-hidden rounded-3xl p-0">
        {ticket && (
          <div className="flex max-h-[inherit] flex-col">
            <DialogHeader className="shrink-0 space-y-0 bg-gradient-to-r from-[#eef8f4] to-[#e1f2ea] px-6 pb-4 pt-5 text-left dark:from-surface-secondary dark:to-surface">
              <DialogTitle className="sr-only">#{ticket.number} · {ticket.subject}</DialogTitle>
              <DialogDescription className="sr-only">{tr("supDetails")}</DialogDescription>
              <div className="pr-8">{head}</div>
              <div className="mt-3"><StatusChip status={ticket.status} /></div>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">{body}</div>
            <div className="shrink-0 border-t border-[#e3efea] px-6 py-4 dark:border-border">{actions}</div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
