import { useEffect, useMemo, useState } from "react";
import {
  Asterisk, BellRing, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, CircleDot, Clock, Copy, CreditCard, Eye, Headphones, LifeBuoy, Loader2, Mail, MessageCircle,
  Package, Phone, RotateCcw, Search, ShoppingCart, type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { toast } from "../../lib/use-toast";
import { t, useLanguageStore } from "../../lib/language";
import { updateTicketPriority, updateTicketStatus, type Ticket, type TicketCategory } from "../../lib/admin-api";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { EmptyState, Skeleton } from "../ui/page";
import { PhonePillTabs, PhoneSearch } from "../ui/role-phone";
import { AD_CARD, AD_NAVY, AD_SUB, AdminDeskBanner, AdminFilterMenu, AdminHero, AdminNoteCard } from "./AdminPhone";
import { AdminStatCard } from "./AdminOverview";
import admSupportDesk from "../../assets/images/adm-support-desk-d2.webp";
import admSupportArt from "../../assets/images/adm-support-card-d2.webp";
import supportEmpty from "../../assets/images/adm-support-empty-d2.webp";
import { useIsPhone } from "../../lib/use-phone";
import { confirmAction, fill } from "../ConfirmHost";
import { DateRangeFilter, FilterSelect, MoreMenu, SortHeader, inDateRange, type SortDir } from "./AdminUI";

type Status = Ticket["status"];
type Priority = Ticket["priority"];
type SortKey = "id" | "customer" | "subject" | "category" | "priority" | "created" | "status";

const PAGE_SIZE = 5;
const STATUSES: Status[] = ["open", "in-progress", "resolved"];
const PRIORITIES: Priority[] = ["high", "medium", "low"];
const STATUS_KEY: Record<Status, string> = { open: "supSt_open", "in-progress": "supSt_progress", resolved: "supSt_resolved" };
const TAB_KEY: Record<Status, string> = { open: "supTabOpen", "in-progress": "supTabProgress", resolved: "supTabResolved" };
const TAB_ICON: Record<Status, LucideIcon> = { open: LifeBuoy, "in-progress": Clock, resolved: CircleCheck };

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
const PriorityChip = ({ priority }: { priority: Priority }) => { const { tr } = useTr(); return <Chip {...PRIORITY_STYLE[priority]} label={tr(`supPri_${priority}`)} />; };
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
  const [tab, setTab] = useState<Status>("open");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | TicketCategory>("all");
  const [priority, setPriority] = useState<"all" | Priority>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "created", dir: "desc" });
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
    const value = (tk: Ticket): string | number => {
      switch (sort.key) {
        case "id": return tk.number;
        case "customer": return tk.raisedBy.toLowerCase();
        case "subject": return tk.subject.toLowerCase();
        case "category": return tr(`supCat_${tk.category}`);
        case "priority": return PRIORITIES.indexOf(tk.priority);
        case "status": return STATUSES.indexOf(tk.status);
        default: return tk.createdAt ?? "";
      }
    };
    const dir = sort.dir === "asc" ? 1 : -1;
    return (tickets ?? [])
      .filter((tk) => tk.status === tab)
      .filter((tk) => category === "all" || tk.category === category)
      .filter((tk) => priority === "all" || tk.priority === priority)
      .filter((tk) => !tk.createdAt || inDateRange(tk.createdAt, from, to))
      .filter((tk) => !q || [tk.number, tk.raisedBy, tk.subject, tk.contactEmail ?? "", tk.contactPhone ?? "", tk.orderNumber ?? ""].join(" ").toLowerCase().includes(q))
      .sort((a, b) => {
        const x = value(a), y = value(b);
        return (x < y ? -1 : x > y ? 1 : 0) * dir || (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
      });
  }, [tickets, tab, query, category, priority, from, to, sort, tr]);
  useEffect(() => { setPage(1); }, [tab, query, category, priority, from, to, sort]);
  useEffect(() => { setViewing((v) => (v ? (tickets ?? []).find((tk) => tk.id === v.id) ?? null : v)); }, [tickets]);

  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const onSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "created" ? "desc" : "asc" }));
  const head = (key: SortKey, labelKey: string) => <SortHeader column={key} label={tr(labelKey)} sort={sort} onSort={onSort} ariaLabel={fill(tr("sortByCol"), { col: tr(labelKey) })} />;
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

  const grid = "lg:grid lg:grid-cols-[90px_minmax(0,1.3fr)_minmax(0,1.5fr)_150px_110px_110px_110px_130px] lg:items-center lg:gap-3";
  const isPhone = useIsPhone();

  return (
    <div className="animate-in space-y-5 max-sm:space-y-3">
      {isPhone ? (
        <>
          {/* "Pet Support Tickets Empty State.png": art card, status pills, search + Filter (category, priority). */}
          <AdminHero wide={1} art={admSupportArt} ratio={0.2704} left={0.24} clear={0.59} title={tr("supTitleShort")} subtitle={tr("d2SupportSub")} />
          <PhonePillTabs<Status>
            solid
            value={tab}
            onChange={setTab}
            label={tr("supColStatus")}
            tabs={STATUSES.map((st) => ({ key: st, label: tr(TAB_KEY[st]), icon: TAB_ICON[st], tone: st === "open" ? "text-[#2563a8]" : st === "in-progress" ? "text-[#f59e0b]" : "text-[#22a06b]", count: (tickets ?? []).filter((tk) => tk.status === st).length }))}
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
      <AdminDeskBanner art={admSupportDesk} ratio={0.1433} left={0.11} clear={0.59} title={tr("supTitle")} subtitle={tr("supSubtitle")} />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <AdminStatCard tint="mint" icon={LifeBuoy} value={tickets ? tickets.length : "–"} label={tr("d2TotalTickets")} />
        <AdminStatCard tint="blue" icon={TAB_ICON.open} value={tickets ? tickets.filter((tk) => tk.status === "open").length : "–"} label={tr(TAB_KEY.open)} onClick={() => setTab("open")} />
        <AdminStatCard tint="sun" icon={Clock} value={tickets ? tickets.filter((tk) => tk.status === "in-progress").length : "–"} label={tr(TAB_KEY["in-progress"])} onClick={() => setTab("in-progress")} />
        <AdminStatCard tint="mint" icon={CircleCheck} value={tickets ? tickets.filter((tk) => tk.status === "resolved").length : "–"} label={tr(TAB_KEY.resolved)} onClick={() => setTab("resolved")} />
      </div>

      {/* Status tabs with counts */}
      <div role="tablist" aria-label={tr("supColStatus")} className="flex w-full gap-1 overflow-x-auto rounded-2xl border border-[#e3efea] bg-surface p-1.5 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border sm:inline-flex sm:w-auto max-sm:gap-5 max-sm:rounded-none max-sm:border-0 max-sm:border-b max-sm:bg-transparent max-sm:p-0 max-sm:shadow-none [scrollbar-width:none]">
        {STATUSES.map((st) => {
          const Icon = TAB_ICON[st];
          const active = tab === st;
          const n = (tickets ?? []).filter((tk) => tk.status === st).length;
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
      </div>
      </>
      )}

      <section className={isPhone ? (shown.length > 0 && tickets !== null ? undefined : AD_CARD) : "rounded-[20px] border border-[#e3efea] bg-surface p-3 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border sm:p-4"}>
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
          <>
            <div className={cn("hidden rounded-xl bg-[#f3f9f7] px-4 py-2.5 text-[13px] font-semibold text-[#13304a] dark:bg-surface-secondary dark:text-accent-muted", grid)}>
              {head("id", "supColId")}{head("customer", "supColCustomer")}{head("subject", "supColSubject")}{head("category", "supColCategory")}
              {head("priority", "supColPriority")}{head("created", "supColCreated")}{head("status", "supColStatus")}<span className="font-semibold">{tr("supColActions")}</span>
            </div>
            <ul className="mt-2.5 space-y-2.5 max-sm:mt-0 max-sm:space-y-2">
              {rows.map((tk) => {
                const created = when(tk.createdAt);
                if (isPhone) {
                  // Compact card: number · date and priority; subject; customer and category; tap opens it.
                  return (
                    <li key={tk.id} className={cn(AD_CARD, "flex items-start gap-1 p-3 pr-1")}>
                      <button type="button" onClick={() => setViewing(tk)} className="min-w-0 flex-1 text-left">
                        <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                          <span className="text-[14px] font-bold text-[#156b55] dark:text-primary">#{tk.number}<span className="ml-1.5 text-xs font-normal text-accent-subtle">{created.date}</span></span>
                          <PriorityChip priority={tk.priority} />
                        </span>
                        <span className="mt-1 block truncate text-[15px] font-semibold text-[#13304a] dark:text-accent">{tk.subject}</span>
                        {tk.body ? <span className="block truncate text-[13px] text-accent-subtle">{tk.body}</span> : null}
                        <span className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-accent-subtle">
                          <span className="inline-flex min-w-0 max-w-full items-center gap-1.5"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-xs font-bold text-[#156b55] dark:bg-primary/15 dark:text-primary">{tk.raisedBy.trim().charAt(0).toUpperCase() || "?"}</span><span className="truncate font-medium text-accent">{tk.raisedBy}</span></span>
                          <CategoryChip category={tk.category} />
                        </span>
                      </button>
                      <MoreMenu label={tr("moreActions")} actions={[{ icon: Copy, label: tr("supCopyId"), onSelect: () => void copyId(tk) }, ...moves(tk)]} />
                    </li>
                  );
                }
                return (
                  <li key={tk.id} className={cn("grid grid-cols-2 gap-3 rounded-xl border border-[#e3efea] bg-surface px-4 py-3.5 dark:border-border", grid)}>
                    <p className="col-span-2 text-[14px] font-semibold text-[#13304a] dark:text-accent lg:col-span-1">#{tk.number}</p>
                    {/* Customer */}
                    <div className="col-span-2 flex min-w-0 items-center gap-2.5 lg:col-span-1">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-sm font-bold text-[#156b55] dark:bg-primary/15 dark:text-primary">{tk.raisedBy.trim().charAt(0).toUpperCase() || "?"}</span>
                      <span className="min-w-0 text-xs text-accent-subtle">
                        <span className="block truncate text-[14px] font-medium text-[#13304a] dark:text-accent">{tk.raisedBy}</span>
                        {tk.contactPhone && <span className="flex items-center gap-1"><Phone className="h-3 w-3 shrink-0" /><span className="truncate">{tk.contactPhone}</span></span>}
                        {tk.contactEmail && <span className="flex items-center gap-1"><Mail className="h-3 w-3 shrink-0" /><span className="truncate">{tk.contactEmail}</span></span>}
                      </span>
                    </div>
                    {/* Subject */}
                    <div className="col-span-2 min-w-0 lg:col-span-1">
                      <p className="truncate text-[14px] font-semibold text-[#13304a] dark:text-accent">{tk.subject}</p>
                      {tk.body && <p className="mt-0.5 line-clamp-2 text-xs text-accent-subtle">{tk.body}</p>}
                    </div>
                    <div><CategoryChip category={tk.category} /></div>
                    <div><PriorityChip priority={tk.priority} /></div>
                    <p className="text-xs text-[#3a5468] dark:text-accent-muted">{created.date}<br />{created.time}</p>
                    <div><StatusChip status={tk.status} /></div>
                    <div className="col-span-2 flex items-center justify-end gap-1 lg:col-span-1">
                      <Button size="sm" className="h-9 flex-1 rounded-full px-5 lg:flex-none" onClick={() => setViewing(tk)}><Eye />{tr("supView")}</Button>
                      <MoreMenu label={tr("moreActions")} actions={[
                        { icon: Copy, label: tr("supCopyId"), onSelect: () => void copyId(tk) },
                        ...moves(tk),
                      ]} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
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

      {/* Ticket details */}
      <Dialog open={Boolean(viewing)} onOpenChange={(o) => { if (!o) setViewing(null); }}>
        <DialogContent className="max-w-lg">
          {viewing && (
            <>
              <DialogHeader>
                <DialogTitle>#{viewing.number} · {viewing.subject}</DialogTitle>
                <DialogDescription>{tr("supDetails")}</DialogDescription>
              </DialogHeader>
              <div className="mt-4 space-y-4 text-sm">
                <div className="flex flex-wrap gap-2"><CategoryChip category={viewing.category} /><StatusChip status={viewing.status} /></div>
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5">
                  <dt className="text-accent-subtle">{tr("supColCustomer")}</dt><dd className="font-medium text-accent">{viewing.raisedBy}</dd>
                  {viewing.contactPhone && <><dt className="text-accent-subtle"><Phone className="inline h-3.5 w-3.5" /></dt><dd><a className="text-primary hover:underline" href={`tel:${viewing.contactPhone}`}>{viewing.contactPhone}</a></dd></>}
                  {viewing.contactEmail && <><dt className="text-accent-subtle"><Mail className="inline h-3.5 w-3.5" /></dt><dd className="break-all"><a className="text-primary hover:underline" href={`mailto:${viewing.contactEmail}?subject=${encodeURIComponent(`#${viewing.number} ${viewing.subject}`)}`}>{viewing.contactEmail}</a></dd></>}
                  {viewing.orderNumber && <><dt className="text-accent-subtle">{tr("supOrder")}</dt><dd className="font-medium text-accent">#{viewing.orderNumber}</dd></>}
                  <dt className="text-accent-subtle">{tr("supColCreated")}</dt><dd className="text-accent">{when(viewing.createdAt).date} {when(viewing.createdAt).time}</dd>
                </dl>
                {viewing.body && (
                  <div>
                    <p className="text-xs font-semibold text-accent-subtle">{tr("supMessage")}</p>
                    <p className="mt-1 whitespace-pre-wrap rounded-xl bg-surface-secondary px-3.5 py-3 text-accent">{viewing.body}</p>
                  </div>
                )}
                <div>
                  <p className="text-xs font-semibold text-accent-subtle">{tr("supColPriority")}</p>
                  <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label={tr("supColPriority")}>
                    {PRIORITIES.map((p) => (
                      <button key={p} type="button" role="radio" aria-checked={viewing.priority === p} disabled={busy === viewing.id} onClick={() => void setPri(viewing, p)}
                        className={cn("rounded-full ring-offset-2 ring-offset-surface transition", viewing.priority === p ? "ring-2 ring-primary" : "opacity-60 hover:opacity-100")}>
                        <PriorityChip priority={p} />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="secondary" onClick={() => setViewing(null)}>{tr("supClose")}</Button>
                {viewing.status === "open" && <Button variant="secondary" disabled={busy === viewing.id} onClick={() => void setStatus(viewing, "in-progress")}><Clock />{tr("supMarkProgress")}</Button>}
                {viewing.status !== "resolved" && <Button variant="success" disabled={busy === viewing.id} onClick={() => void setStatus(viewing, "resolved")}>{busy === viewing.id ? <Loader2 className="animate-spin" /> : <CircleCheck />}{tr("supResolve")}</Button>}
                {viewing.status === "resolved" && <Button variant="secondary" disabled={busy === viewing.id} onClick={() => void setStatus(viewing, "open")}><RotateCcw />{tr("supReopen")}</Button>}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
