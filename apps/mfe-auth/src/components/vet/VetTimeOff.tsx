import { useCallback, useEffect, useState } from "react";
import { BellRing, CalendarCheck2, CalendarClock, CalendarOff, CalendarX2, ClipboardList, Info, Plus, Trash2, TriangleAlert, Building2, CircleCheck, ShieldCheck, Clock3, Sun, Sunset } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { DateField } from "../ui/date-field";
import { EmptyState, Skeleton } from "../ui/page";
import { HeroCard } from "../ui/phone-art-hero";
import { PhonePillTabs } from "../ui/role-phone";
import { FormShell } from "../ui/form-shell";
import { LeafBanner } from "../owner/OwnerDesk";
import { confirmAction } from "../ConfirmHost";
import { toast } from "../../lib/use-toast";
import { useIsPhone } from "../../lib/use-phone";
import { cn } from "../../lib/utils";
import { useUrlState } from "../../lib/use-url-state";
import { addTimeOff, cancelTimeOff, checkTimeOff, getDayHours, getTimeOff, type AwayHours, TimeOffError, type TimeOffEntry, type TimeOffState } from "../../lib/timeoff-api";

/**
 * "My time off": a veterinarian marks the days they can't see patients — self-service, not a leave request.
 * SathSuwā isn't the vet's employer, so there is no approval step and no leave quota (that is the clinic's HR);
 * the platform only needs availability. Owners can't book those days, owners already booked are told to choose
 * another time, and every change is recorded for the admin team (who are alerted only for unusual cases).
 * The page lists Upcoming / Past / Cancelled with an Add button; the form opens as its own page on phones and a
 * pop-up on desktop (FormShell). Phones follow the vet follow-ups page (HeroCard, white cards); desktop LeafBanner.
 */
type Tr = (key: string) => string;

const NAVY = "text-[#13304a] dark:text-accent";
const SUB = "text-[#3a5468] dark:text-accent-subtle";
const CARD = "rounded-[22px] bg-surface shadow-[0_6px_20px_rgba(14,59,67,0.07)] dark:border dark:border-border";
const DESK_CARD = "rounded-[22px] bg-gradient-to-br from-[#f1faf5] to-[#dcf3e7] shadow-[0_6px_22px_rgba(14,59,67,0.06)] dark:border dark:border-border dark:from-surface dark:to-surface";

const ERR_KEY: Record<string, string> = {
  time_off_dates: "toErrDates",
  time_off_order: "toErrOrder",
  time_off_past: "toErrPast",
  time_off_far: "toErrFar",
  time_off_too_long: "toErrLong",
  time_off_no_clinic: "toNoClinic",
  time_off_overlap: "toErrOverlap",
  time_off_times: "toErrTimes",
  time_off_outside: "toErrOutside",
  time_off_part_one_day: "toErrPartOneDay",
};

const LOCALE: Record<string, string> = { en: "en-GB", si: "si-LK", ta: "ta-LK" };
const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const dayCount = (from: string, to: string) =>
  from && to && to >= from ? Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1 : 0;

type Tab = "upcoming" | "past" | "cancelled";
const TABS: Tab[] = ["upcoming", "past", "cancelled"];

export function VetTimeOff({ tr, language }: { tr: Tr; language: string }) {
  const isPhone = useIsPhone();
  const locale = LOCALE[language] ?? "en-GB";
  const [state, setState] = useState<TimeOffState | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [tab, setTab] = useUrlState<Tab>("tt", "upcoming", TABS);
  const [formOpen, setFormOpen] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [kind, setKind] = useState<"whole" | "part">("whole");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  /** The vet's hours on the chosen day (part-day form): undefined = loading, null = not working. */
  const [dayHours, setDayHours] = useState<{ open: string; close: string } | null | undefined>(undefined);
  const [affected, setAffected] = useState<number | null>(null);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [cancelling, setCancelling] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoadError(false);
    getTimeOff().then(setState).catch(() => setLoadError(true));
  }, []);
  useEffect(load, [load]);

  const errText = (err: unknown) => {
    const code = err instanceof TimeOffError ? err.code : undefined;
    return code && ERR_KEY[code] ? tr(ERR_KEY[code]) : tr("actionFailed");
  };

  // Live check while the form is open: how many booked owners these days would move (nothing is saved).
  const part = kind === "part";
  const last = part ? from : to || from;
  const away: AwayHours | undefined = part && start && end ? { start, end } : undefined;
  const awayReady = !part || Boolean(away && start < end);
  useEffect(() => {
    setAffected(null);
    setFormError("");
    if (!formOpen || !from || last < from) return;
    if (part && start && end && start >= end) { setFormError(tr("toErrTimes")); return; }
    if (!awayReady) return;
    let live = true;
    const timer = window.setTimeout(() => {
      checkTimeOff(from, last, away).then((r) => live && setAffected(r.affected)).catch((err) => live && setFormError(errText(err)));
    }, 250);
    return () => { live = false; window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, last, formOpen, kind, start, end]);

  // Part of a day: load that day's hours for the Morning / Afternoon shortcuts.
  useEffect(() => {
    setDayHours(undefined);
    if (!formOpen || !part || !from) return;
    let live = true;
    getDayHours(from).then((h) => live && setDayHours(h)).catch(() => live && setDayHours(null));
    return () => { live = false; };
  }, [formOpen, part, from]);

  const days = dayCount(from, last);
  const fmtTime = (hhmm: string) => new Date(`2000-01-01T${hhmm}:00`).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  const fmtDay = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00`).toLocaleDateString(locale, opts);
  const nFill = (key: string, n: number) => tr(key).replace("{n}", String(n));

  function openForm() {
    setFrom(""); setTo(""); setNote(""); setAffected(null); setFormError("");
    setKind("whole"); setStart(""); setEnd("");
    setFormOpen(true);
  }

  async function save() {
    if (!from) { setFormError(tr("toErrDates")); return; }
    if (last < from) { setFormError(tr("toErrOrder")); return; }
    if (part && !(away && start < end)) { setFormError(tr("toErrTimes")); return; }
    if (affected && affected > 0) {
      const ok = await confirmAction({
        title: tr("toConfirmTitle"),
        description: nFill("toConfirmBody", affected),
        confirmLabel: tr("toSave"),
        tone: "primary",
        icon: CalendarOff,
      });
      if (!ok) return;
    }
    setSaving(true);
    try {
      const result = await addTimeOff(from, last, note.trim(), away);
      toast({ title: tr("toSaved"), description: result.affected ? nFill("toSavedOwners", result.affected) : undefined, variant: "success" });
      setFormOpen(false);
      setTab("upcoming");
      load();
    } catch (err) {
      setFormError(errText(err));
    } finally {
      setSaving(false);
    }
  }

  async function cancel(entry: TimeOffEntry) {
    const ok = await confirmAction({
      title: tr("toCancelTitle"),
      description: `${span(entry)}. ${tr("toCancelBody")}`,
      confirmLabel: tr("toCancel"),
      tone: "danger",
      icon: Trash2,
    });
    if (!ok) return;
    setCancelling(entry.id);
    try {
      await cancelTimeOff(entry.id);
      toast({ title: tr("toCancelledToast"), variant: "success" });
      load();
    } catch (err) {
      toast({ title: tr("actionFailed"), description: errText(err), variant: "error" });
    } finally {
      setCancelling(null);
    }
  }

  const span = (e: TimeOffEntry) => e.start && e.end
    ? `${fmtDay(e.from, { weekday: "short", day: "numeric", month: "short", year: "numeric" })} · ${fmtTime(e.start)} – ${fmtTime(e.end)}`
    : e.from === e.to
    ? fmtDay(e.from, { weekday: "short", day: "numeric", month: "short", year: "numeric" })
    : `${fmtDay(e.from, { day: "numeric", month: "short" })} – ${fmtDay(e.to, { day: "numeric", month: "short", year: "numeric" })}`;

  const header = isPhone
    ? <HeroCard title={tr("toTitle")} subtitle={tr("toSub")} />
    : <LeafBanner icon={<CalendarOff className="h-[34px] w-[34px]" strokeWidth={1.8} />} title={tr("toTitle")} subtitle={tr("toSub")} />;

  if (loadError) {
    return (
      <div className="space-y-4 animate-in lg:pt-2">
        {header}
        <EmptyState tone="error" icon={CalendarX2} title={tr("actionFailed")} action={<Button variant="secondary" onClick={load}>{tr("tryAgain")}</Button>} />
      </div>
    );
  }
  if (!state) {
    return (
      <div className="space-y-4 animate-in lg:pt-2">
        {header}
        <Skeleton className="h-11 rounded-full" />
        <Skeleton className="h-[96px] rounded-[22px]" />
        <Skeleton className="h-[96px] rounded-[22px]" />
      </div>
    );
  }
  if (!state.clinics.length) {
    return (
      <div className="space-y-4 animate-in lg:pt-2">
        {header}
        <div className={isPhone ? CARD : DESK_CARD}><EmptyState icon={Building2} title={tr("toNoClinic")} description={tr("toNoClinicSub")} /></div>
      </div>
    );
  }

  const byTab: Record<Tab, TimeOffEntry[]> = {
    upcoming: state.entries.filter((e) => e.status === "upcoming").sort((a, b) => a.from.localeCompare(b.from)),
    past: state.entries.filter((e) => e.status === "past").sort((a, b) => b.from.localeCompare(a.from)),
    cancelled: state.entries.filter((e) => e.status === "cancelled").sort((a, b) => String(b.removedAt ?? "").localeCompare(String(a.removedAt ?? ""))),
  };
  const shown = byTab[tab];
  const tabMeta: Record<Tab, { label: string; icon: typeof CalendarOff; empty: string; emptySub: string }> = {
    upcoming: { label: tr("toTabUpcoming"), icon: CalendarClock, empty: tr("toEmptyUpcoming"), emptySub: tr("toEmptyUpcomingSub") },
    past: { label: tr("toTabPast"), icon: CalendarCheck2, empty: tr("toEmptyPast"), emptySub: tr("toEmptyPastSub") },
    cancelled: { label: tr("toTabCancelled"), icon: CalendarX2, empty: tr("toEmptyCancelled"), emptySub: tr("toEmptyCancelledSub") },
  };

  const addButton = (
    <Button className={cn("shrink-0", isPhone ? "h-10 px-4 text-[13px]" : "h-11 px-6 text-[14px]")} onClick={openForm}>
      <Plus className="mr-1.5 h-[18px] w-[18px]" />{isPhone ? tr("toAddShort") : tr("toAdd")}
    </Button>
  );

  const tabs = isPhone ? (
    <PhonePillTabs solid label={tr("toTitle")} value={tab} onChange={setTab}
      tabs={TABS.map((k) => ({ key: k, label: tabMeta[k].label, icon: tabMeta[k].icon, count: byTab[k].length }))} />
  ) : (
    <div role="tablist" aria-label={tr("toTitle")} className="flex flex-wrap gap-2">
      {TABS.map((k) => {
        const Icon = tabMeta[k].icon;
        const on = tab === k;
        return (
          <button key={k} role="tab" aria-selected={on} onClick={() => setTab(k)}
            className={cn("inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14px] font-semibold transition-colors",
              on ? "bg-[#156b55] text-white shadow-sm" : "bg-surface text-[#3a5468] shadow-[0_4px_14px_rgba(14,59,67,0.06)] hover:bg-[#e6f5ee] hover:text-[#156b55] dark:text-accent-subtle")}>
            <Icon aria-hidden="true" className="h-[18px] w-[18px]" />{tabMeta[k].label}
            <span className={cn("rounded-full px-2 text-[12px] font-bold", on ? "bg-white/20" : "bg-[#e6f5ee] text-[#156b55] dark:bg-primary/15 dark:text-primary")}>{byTab[k].length}</span>
          </button>
        );
      })}
    </div>
  );

  const statusPill = (e: TimeOffEntry) => {
    const tone = e.status === "upcoming" ? "bg-[#e6f5ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"
      : e.status === "past" ? "bg-[#eceff1] text-[#3a5468] dark:bg-surface-tertiary dark:text-accent-subtle"
      : "bg-danger-light text-danger-fg";
    const text = e.status === "upcoming" ? tr("toStatusUpcoming") : e.status === "past" ? tr("toStatusPast") : tr("toStatusCancelled");
    return <span className={cn("inline-flex shrink-0 items-center rounded-full px-2.5 py-[3px] text-[11.5px] font-semibold", tone)}>{text}</span>;
  };

  const card = (e: TimeOffEntry) => {
    const dim = e.status !== "upcoming";
    return (
      <li key={e.id} className={cn(CARD, "p-3.5 lg:p-4")}>
        <div className="flex items-start gap-3">
          {/* Date block (month / day / weekday) of the first day, as on the appointment cards. */}
          <span className={cn("flex w-[58px] shrink-0 flex-col items-center rounded-[16px] py-1.5",
            dim ? "bg-[#eef2f4] text-[#3a5468] dark:bg-surface-tertiary dark:text-accent-subtle" : "bg-[#e6f5ee] text-[#156b55] dark:bg-primary/15 dark:text-primary")}>
            <span className="text-[11px] font-semibold uppercase">{fmtDay(e.from, { month: "short" })}</span>
            <span className="text-[22px]/[1.1] font-extrabold">{fmtDay(e.from, { day: "numeric" })}</span>
            <span className="text-[11px] font-medium">{fmtDay(e.from, { weekday: "short" })}</span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-start justify-between gap-2">
              <span className={cn("min-w-0 text-[14.5px] font-bold [overflow-wrap:anywhere] lg:text-[15.5px]", NAVY)}>{e.note || tr("toNav")}</span>
              {statusPill(e)}
            </span>
            <span className={cn("mt-0.5 block text-[12.5px] lg:text-[13.5px]", SUB)}>
              {span(e)}{e.start ? null : <> · {e.days === 1 ? tr("toDays1") : nFill("toDaysN", e.days)}</>}
            </span>
            <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {e.start ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#f1ecfd] px-2 py-[2px] text-[11.5px] font-semibold text-[#5b45c4] dark:bg-[#6c5ce7]/15 dark:text-[#b7acf5]">
                  <Clock3 aria-hidden="true" className="h-3 w-3" />{tr("toPartDay")}
                </span>
              ) : null}
              {e.byAdmin ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f0fb] px-2 py-[2px] text-[11.5px] font-semibold text-[#2f5f9e] dark:bg-info/15 dark:text-info-fg">
                  <ShieldCheck aria-hidden="true" className="h-3 w-3" />{tr("toByAdmin")}
                </span>
              ) : null}
              {e.status === "upcoming" ? (
                <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-[2px] text-[11.5px] font-semibold",
                  e.booked > 0 ? "bg-[#fdeedd] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg" : "bg-[#eceff1] text-[#3a5468] dark:bg-surface-tertiary dark:text-accent-subtle")}>
                  {e.booked > 0 ? <BellRing aria-hidden="true" className="h-3 w-3" /> : null}
                  {e.booked === 0 ? tr("toNoBooked") : e.booked === 1 ? tr("toBooked1") : nFill("toBookedN", e.booked)}
                </span>
              ) : null}
              {e.status !== "upcoming" && e.affected > 0 ? (
                <span className={cn("text-[12px]", SUB)}>{nFill("toMovedN", e.affected)}</span>
              ) : null}
              {e.status === "cancelled" && e.removedAt ? (
                <span className={cn("text-[12px]", SUB)}>{tr("toCancelledOn").replace("{date}", new Date(e.removedAt).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }))}</span>
              ) : null}
            </span>
          </span>
        </div>
        {e.status === "upcoming" && !e.byAdmin ? (
          <div className="mt-3 flex justify-end border-t border-[#e4ece8] pt-2.5 dark:border-border">
            <Button variant="dangerOutline" size="sm" className="h-9 px-4 text-[13px]" disabled={cancelling === e.id} onClick={() => void cancel(e)}>
              <Trash2 className="mr-1.5 h-4 w-4" />{tr("toCancel")}
            </Button>
          </div>
        ) : null}
      </li>
    );
  };

  const list = shown.length === 0 ? (
    <div className={cn(isPhone ? CARD : "rounded-[22px] bg-surface shadow-[0_6px_22px_rgba(14,59,67,0.06)] dark:border dark:border-border", "px-4 py-8 text-center")}>
      <CalendarOff aria-hidden="true" className="mx-auto h-9 w-9 text-[#156b55] dark:text-primary" />
      <p className={cn("mt-2 text-[14.5px] font-semibold", NAVY)}>{tabMeta[tab].empty}</p>
      <p className={cn("mt-0.5 text-[12.5px]", SUB)}>{tabMeta[tab].emptySub}</p>
      {tab === "upcoming" ? <div className="mt-3.5">{addButton}</div> : null}
    </div>
  ) : (
    <ul className={cn("gap-3", isPhone ? "grid" : "grid xl:grid-cols-2")}>{shown.map(card)}</ul>
  );

  const how = (
    <section className="rounded-[20px] bg-gradient-to-r from-[#e6f7ef] to-[#d9f2e6] px-4 py-3.5 dark:from-surface-secondary dark:to-surface-secondary">
      <p className="flex items-center gap-2 text-[14px] font-bold text-[#156b55] dark:text-primary"><Info aria-hidden="true" className="h-[18px] w-[18px]" />{tr("toHowTitle")}</p>
      <ul className={cn("mt-2 space-y-1.5 text-[12.5px]/[1.4]", SUB)}>
        {[{ icon: CalendarX2, k: "toHow1" }, { icon: BellRing, k: "toHow2" }, { icon: ClipboardList, k: "toHow3" }].map(({ icon: Icon, k }) => (
          <li key={k} className="flex items-start gap-2"><Icon aria-hidden="true" className="mt-px h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" />{tr(k)}</li>
        ))}
      </ul>
      <p className={cn("mt-2.5 flex items-start gap-1.5 border-t border-[#156b55]/10 pt-2 text-[12px]/[1.4]", SUB)}>
        <Building2 aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0" />
        <span>{tr("toClinics")}: {state.clinics.map((c) => c.name).join(", ")}</span>
      </p>
    </section>
  );

  const field = "h-11 rounded-full !border-[#d9e6e1] bg-white px-4 text-[14px] shadow-none dark:!border-border dark:bg-surface";
  const label = cn("mb-1.5 block text-[13px] font-semibold", NAVY);
  const form = (
    <div className={cn(isPhone && cn(CARD, "p-4"))}>
      {/* Whole days, or part of one day (away from … back at …). */}
      <div role="radiogroup" aria-label={tr("toAdd")} className="mb-4 grid grid-cols-2 gap-1 rounded-full bg-[#e6f5ee] p-1 dark:bg-surface-tertiary">
        {(["whole", "part"] as const).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
            className={cn("min-h-10 rounded-full px-3 py-1.5 text-[13px] font-semibold leading-tight transition-colors",
              kind === k ? "bg-[#156b55] text-white shadow-sm" : "text-[#156b55] hover:bg-white/60 dark:text-primary")}>
            {k === "whole" ? tr("toKindWhole") : tr("toKindPart")}
          </button>
        ))}
      </div>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <div className={cn("min-w-0", part && "sm:col-span-2")}>
          <span className={label}>{part ? tr("toDay") : tr("toFrom")}</span>
          <DateField triggerClassName={field} aria-label={part ? tr("toDay") : tr("toFrom")} value={from} min={todayLocal()}
            onChange={(v) => { setFrom(v); if (to && v && to < v) setTo(""); }} />
        </div>
        {part ? (
          <>
            {from ? (
              <div className="min-w-0 sm:col-span-2">
                {dayHours === undefined ? <Skeleton className="h-9 rounded-full" /> : dayHours === null ? (
                  <p className="rounded-[14px] bg-[#fdf3dc] px-3 py-2 text-[12.5px] text-[#8a4b08] dark:bg-warning/15 dark:text-warning-fg">{tr("toNotWorking")}</p>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("mr-1 text-[12.5px]", SUB)}>{tr("toYourHours").replace("{open}", fmtTime(dayHours.open)).replace("{close}", fmtTime(dayHours.close))}</span>
                    <Button type="button" variant="secondary" size="sm" className="h-9 px-3.5 text-[12.5px]" disabled={dayHours.open >= "12:00"}
                      onClick={() => { setStart(dayHours.open); setEnd("12:00"); }}>
                      <Sun className="mr-1.5 h-3.5 w-3.5" />{tr("toMorning")}
                    </Button>
                    <Button type="button" variant="secondary" size="sm" className="h-9 px-3.5 text-[12.5px]" disabled={dayHours.close <= "12:00"}
                      onClick={() => { setStart("12:00"); setEnd(dayHours.close); }}>
                      <Sunset className="mr-1.5 h-3.5 w-3.5" />{tr("toAfternoon")}
                    </Button>
                  </div>
                )}
              </div>
            ) : null}
            <div className="min-w-0">
              <label htmlFor="timeoff-start" className={label}>{tr("toAwayFrom")}</label>
              <Input id="timeoff-start" type="time" className={field} value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div className="min-w-0">
              <label htmlFor="timeoff-end" className={label}>{tr("toBackAt")}</label>
              <Input id="timeoff-end" type="time" className={field} value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>
          </>
        ) : (
          <div className="min-w-0">
            <span className={label}>{tr("toTo")}</span>
            <DateField triggerClassName={field} aria-label={tr("toTo")} value={to} min={from || todayLocal()} onChange={setTo} />
          </div>
        )}
        <div className="min-w-0 sm:col-span-2">
          <label htmlFor="timeoff-note" className={label}>{tr("toNote")} <span className={cn("font-normal", SUB)}>{tr("apOptional")}</span></label>
          <Input id="timeoff-note" className={field} maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr("toNotePh")} />
        </div>
      </div>

      {/* What these days would do to booked owners, checked as the dates change. */}
      {from && days > 0 && awayReady && !formError ? (
        affected === null ? (
          <Skeleton className="mt-4 h-[52px] rounded-[16px]" />
        ) : (
          <p role="status" className={cn("mt-4 flex items-start gap-2.5 rounded-[16px] px-3.5 py-3 text-[13px]/[1.4]",
            affected > 0 ? "bg-[#fdf3dc] text-[#8a4b08] dark:bg-warning/15 dark:text-warning-fg" : "bg-[#e6f5ee] text-[#156b55] dark:bg-primary/15 dark:text-primary")}>
            {affected > 0 ? <TriangleAlert aria-hidden="true" className="mt-px h-[18px] w-[18px] shrink-0" /> : <CircleCheck aria-hidden="true" className="mt-px h-[18px] w-[18px] shrink-0" />}
            <span>{part
              ? (affected === 0 ? tr("toNoClashPart") : affected === 1 ? tr("toClashPart1") : nFill("toClashPartN", affected))
              : <><span className="font-bold">{days === 1 ? tr("toDays1") : nFill("toDaysN", days)}</span> · {affected === 0 ? tr("toNoClash") : affected === 1 ? tr("toClash1") : nFill("toClashN", affected)}</>}</span>
          </p>
        )
      ) : null}
      {formError ? <p role="alert" className="mt-3 text-[13px] font-medium text-danger-fg">{formError}</p> : null}

      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <Button variant="secondary" className="h-11 text-[14px]" onClick={() => setFormOpen(false)}>{tr("cancel")}</Button>
        <Button className="h-11 text-[14px]" disabled={saving || !from || !awayReady || affected === null || Boolean(formError)} onClick={() => void save()}>
          <CalendarOff className="mr-1.5 h-[18px] w-[18px] max-[360px]:hidden" />{tr("toSave")}
        </Button>
      </div>
    </div>
  );

  const formShell = (
    <FormShell open={formOpen} onClose={() => { if (!saving) setFormOpen(false); }} title={tr("toAdd")} subtitle={tr("toFormSub")} className="max-w-xl">
      {form}
    </FormShell>
  );

  if (isPhone) {
    return (
      <div className="space-y-3.5 animate-in">
        {header}
        <div className="flex items-center justify-between gap-3">
          <h2 className={cn("text-[15px] font-bold", NAVY)}>{tr("toTitle")}</h2>
          {addButton}
        </div>
        {tabs}
        {list}
        {how}
        {formShell}
      </div>
    );
  }
  return (
    <div className="space-y-5 animate-in lg:pt-2">
      {header}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {tabs}
        {addButton}
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        {list}
        {how}
      </div>
      {formShell}
    </div>
  );
}
