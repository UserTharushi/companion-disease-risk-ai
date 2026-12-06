import { useEffect, useMemo, useState } from "react";
import { CalendarDays, CalendarRange, ChevronLeft, ChevronRight, Clock, Coffee, Loader2, Plus, Settings2, Trash2 } from "lucide-react";
import type { Appointment, DoctorSchedule, OpeningHours, Surgeon, VetClinic } from "@companion-ai/shared-types";
import { updateSurgeonSchedule } from "../../lib/clinic-api";
import { defaultOpeningHours, formatTime, hasOpeningHours } from "../../lib/opening-hours";
import { t, useLanguageStore } from "../../lib/language";
import { toast } from "../../lib/use-toast";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { FieldError } from "../ui/field";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { OpeningHoursEditor } from "../OpeningHours";
import { ChoicePill } from "../boarding/StayDialogs";

/**
 * A doctor's availability in the admin Clinics page. Instead of listing every
 * generated slot (hundreds per doctor), admins see a one-line summary, a week
 * calendar of free and booked times, and edit the rules the slots come from:
 * working hours, appointment length, daily breaks and date exceptions.
 */

const LENGTHS = [15, 20, 30, 45, 60];
const DAY_MS = 86_400_000;

function useDsTr() {
  const language = useLanguageStore((s) => s.language);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  return { tr: (k: string) => t(language, k), locale };
}

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

function rulesOf(surgeon: Surgeon): DoctorSchedule {
  return { hours: surgeon.schedule?.hours ?? null, slotMinutes: surgeon.schedule?.slotMinutes ?? 30, breaks: surgeon.schedule?.breaks ?? [], exceptions: surgeon.schedule?.exceptions ?? [] };
}

/** One doctor's summary line, rules line and the two buttons. */
export function DoctorAvailability({ surgeon, clinic, appointments, onSaved }: {
  surgeon: Surgeon;
  clinic: VetClinic;
  appointments: Appointment[];
  onSaved: () => void;
}) {
  const { tr, locale } = useDsTr();
  const [weekOpen, setWeekOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const rules = rulesOf(surgeon);
  const ownHours = hasOpeningHours(rules.hours);
  const hasHours = ownHours || hasOpeningHours(clinic.openingHours);

  const summary = useMemo(() => {
    const now = Date.now();
    const until = now + 7 * DAY_MS;
    const week = (surgeon.availableSlots ?? []).filter((s) => { const at = Date.parse(s.datetime); return at >= now && at < until; });
    const free = week.filter((s) => !s.isBooked).sort((a, b) => Date.parse(a.datetime) - Date.parse(b.datetime));
    return { open: free.length, booked: week.length - free.length, next: free[0] ? new Date(free[0].datetime) : null };
  }, [surgeon.availableSlots]);

  const upcomingExceptions = rules.exceptions.filter((e) => e.date >= dayKey(new Date())).length;
  const ruleBits = [
    tr("dsEvery").replace("{n}", String(rules.slotMinutes)),
    ownHours ? tr("dsOwnHours") : tr("dsClinicHours"),
    ...rules.breaks.map((b) => tr("dsBreak").replace("{range}", `${formatTime(b.start, locale)}–${formatTime(b.end, locale)}`)),
    upcomingExceptions ? (upcomingExceptions === 1 ? tr("dsExceptions1") : tr("dsExceptionsN").replace("{n}", String(upcomingExceptions))) : null,
  ].filter(Boolean);

  return (
    <div className="mt-3 rounded-xl bg-surface-secondary/60 p-3">
      {hasHours ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-accent">
          <span className="font-semibold">{tr("dsNext7")}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#9fd8c3]" />{tr("dsOpenN").replace("{n}", String(summary.open))}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#156b55] dark:bg-primary" />{tr("dsBookedN").replace("{n}", String(summary.booked))}</span>
          <span className="text-accent-subtle">
            {summary.next
              ? tr("dsNextFree").replace("{when}", summary.next.toLocaleString(locale, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }))
              : tr("dsNoFree")}
          </span>
        </p>
      ) : (
        <p className="text-[13px] text-warning-fg">{tr("dsNoHours")}</p>
      )}
      <p className="mt-1 flex items-center gap-1.5 text-xs text-accent-subtle"><Clock className="h-3.5 w-3.5" />{ruleBits.join(" · ")}</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" disabled={!hasHours} onClick={() => setWeekOpen(true)}><CalendarRange />{tr("dsWeekView")}</Button>
        <Button size="sm" onClick={() => setEditing(true)}><Settings2 />{tr("dsSchedule")}</Button>
      </div>

      <WeekCalendarDialog open={weekOpen} onClose={() => setWeekOpen(false)} surgeon={surgeon} appointments={appointments} />
      <ScheduleDialog open={editing} onClose={() => setEditing(false)} surgeon={surgeon} clinic={clinic} onSaved={() => { setEditing(false); onSaved(); }} />
    </div>
  );
}

/** Seven days across, times down; free and booked times for this doctor. */
function WeekCalendarDialog({ open, onClose, surgeon, appointments }: { open: boolean; onClose: () => void; surgeon: Surgeon; appointments: Appointment[] }) {
  const { tr, locale } = useDsTr();
  const [page, setPage] = useState(0); // 0 = these 7 days, 1 = the 7 after (slots run 14 days ahead)
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => { if (open) { setPage(0); setPicked(null); } }, [open]);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(startOfToday().getTime() + (page * 7 + i) * DAY_MS)), [page]);
  const byDay = useMemo(() => {
    const map = new Map<string, Map<string, (typeof surgeon.availableSlots)[number]>>();
    for (const s of surgeon.availableSlots ?? []) {
      const d = new Date(s.datetime);
      const k = dayKey(d);
      if (!map.has(k)) map.set(k, new Map());
      map.get(k)!.set(hhmm(d), s);
    }
    return map;
  }, [surgeon.availableSlots]);
  const times = useMemo(() => {
    const set = new Set<string>();
    for (const d of days) for (const time of byDay.get(dayKey(d))?.keys() ?? []) set.add(time);
    return [...set].sort();
  }, [days, byDay]);
  const apptBySlot = useMemo(() => new Map(appointments.filter((a) => a.status !== "cancelled").map((a) => [a.slotId, a])), [appointments]);
  const pickedAppt = picked ? apptBySlot.get(picked) : undefined;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{tr("dsWeekTitle").replace("{name}", surgeon.name)}</DialogTitle>
          <DialogDescription>
            {days[0].toLocaleDateString(locale, { day: "numeric", month: "short" })} – {days[6].toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 text-xs text-accent-subtle">
            <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-[#e3f4ec] ring-1 ring-[#bfe3d4] dark:bg-primary/15 dark:ring-primary/30" />{tr("dsFree")}</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-[#156b55] dark:bg-primary" />{tr("dsBookedCell")}</span>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage(0)}><ChevronLeft />{tr("dsThisWeek")}</Button>
            <Button size="sm" variant="secondary" disabled={page === 1} onClick={() => setPage(1)}>{tr("dsNextWeek")}<ChevronRight /></Button>
          </div>
        </div>

        {times.length === 0 ? (
          <p className="mt-6 rounded-xl bg-surface-secondary px-4 py-8 text-center text-sm text-accent-subtle">{tr("dsNoTimesWeek")}</p>
        ) : (
          <div className="mt-3 max-h-[55vh] overflow-auto rounded-xl border border-border">
            <table className="w-full min-w-[640px] border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-surface">
                <tr>
                  <th className="w-24 border-b border-border px-2 py-2" />
                  {days.map((d) => (
                    <th key={dayKey(d)} className="border-b border-border px-1 py-2 text-center font-semibold text-accent">
                      <span className="block">{d.toLocaleDateString(locale, { weekday: "short" })}</span>
                      <span className="block font-normal text-accent-subtle">{d.toLocaleDateString(locale, { day: "numeric", month: "short" })}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {times.map((time) => (
                  <tr key={time}>
                    <th className="whitespace-nowrap border-b border-border/60 px-2 py-1 text-right font-medium tabular-nums text-accent-subtle">{formatTime(time, locale)}</th>
                    {days.map((d) => {
                      const slot = byDay.get(dayKey(d))?.get(time);
                      if (!slot) return <td key={dayKey(d)} className="border-b border-border/60 px-1 py-1" />;
                      return (
                        <td key={dayKey(d)} className="border-b border-border/60 px-1 py-1">
                          {slot.isBooked ? (
                            <button type="button" onClick={() => setPicked(slot.id)} className={cn("block h-7 w-full rounded-md bg-[#156b55] text-xs font-semibold text-white dark:bg-primary", picked === slot.id && "ring-2 ring-offset-1 ring-[#156b55]")}>
                              {tr("dsBookedCell")}
                            </button>
                          ) : (
                            <span className="block h-7 w-full rounded-md bg-[#e3f4ec] ring-1 ring-inset ring-[#bfe3d4] dark:bg-primary/15 dark:ring-primary/30" aria-label={tr("dsFree")} />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {picked && (
          <p className="mt-3 rounded-xl bg-surface-secondary px-4 py-3 text-sm text-accent">
            {pickedAppt
              ? <>{tr("dsBookedBy").replace("{owner}", (pickedAppt as Appointment & { ownerName?: string }).ownerName || tr("dsAnOwner"))} · {tr(`apptStatus_${pickedAppt.status}`)}{pickedAppt.notes ? ` · ${pickedAppt.notes}` : ""}</>
              : tr("dsBookedNoDetails")}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The rules: working hours, appointment length, daily breaks, date exceptions. */
function ScheduleDialog({ open, onClose, surgeon, clinic, onSaved }: { open: boolean; onClose: () => void; surgeon: Surgeon; clinic: VetClinic; onSaved: () => void }) {
  const { tr } = useDsTr();
  const [ownHours, setOwnHours] = useState(false);
  const [hours, setHours] = useState<OpeningHours | null>(null);
  const [slotMinutes, setSlotMinutes] = useState(30);
  const [breaks, setBreaks] = useState<DoctorSchedule["breaks"]>([]);
  const [exceptions, setExceptions] = useState<DoctorSchedule["exceptions"]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const clinicHasHours = hasOpeningHours(clinic.openingHours);
  const today = dayKey(new Date());

  useEffect(() => {
    if (!open) return;
    const r = rulesOf(surgeon);
    setOwnHours(hasOpeningHours(r.hours));
    setHours(r.hours ?? clinic.openingHours ?? defaultOpeningHours());
    setSlotMinutes(r.slotMinutes);
    setBreaks(r.breaks);
    setExceptions(r.exceptions.filter((e) => e.date >= today));
    setError(null);
  }, [open, surgeon, clinic.openingHours, today]);

  async function save() {
    setError(null);
    if (!ownHours && !clinicHasHours) return setError(tr("dsNeedHours"));
    if (breaks.some((b) => !b.start || !b.end || b.start >= b.end)) return setError(tr("dsBreakInvalid"));
    if (exceptions.some((e) => !e.date || (e.kind === "hours" && (!e.open || !e.close || e.open >= e.close)) || (e.kind === "away" && (!e.start || !e.end || e.start >= e.end)))) return setError(tr("dsExceptionInvalid"));
    setSaving(true);
    try {
      await updateSurgeonSchedule(surgeon.id, { hours: ownHours ? hours : null, slotMinutes, breaks, exceptions });
      toast({ title: tr("dsSaved"), description: surgeon.name, variant: "success" });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("actionFailed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !saving) onClose(); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{tr("dsScheduleTitle").replace("{name}", surgeon.name)}</DialogTitle>
          <DialogDescription>{tr("dsScheduleDesc")}</DialogDescription>
        </DialogHeader>
        <div className="mt-4 max-h-[62vh] space-y-6 overflow-y-auto pr-1">
          {/* Working hours */}
          <section className="space-y-2.5">
            <Label className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-primary" />{tr("dsHoursLabel")}</Label>
            <div className="flex flex-wrap gap-2">
              <ChoicePill selected={!ownHours} onClick={() => setOwnHours(false)} disabled={!clinicHasHours}>{tr("dsUseClinic")}</ChoicePill>
              <ChoicePill selected={ownHours} onClick={() => setOwnHours(true)}>{tr("dsCustom")}</ChoicePill>
            </div>
            {!clinicHasHours && !ownHours && <p className="text-xs text-warning-fg">{tr("dsNeedHours")}</p>}
            {ownHours && <OpeningHoursEditor value={hours} onChange={setHours} />}
          </section>

          {/* Appointment length */}
          <section className="space-y-2.5">
            <Label className="flex items-center gap-2"><Clock className="h-4 w-4 text-primary" />{tr("dsLength")}</Label>
            <div className="flex flex-wrap gap-2">
              {LENGTHS.map((n) => <ChoicePill key={n} selected={slotMinutes === n} onClick={() => setSlotMinutes(n)}>{tr("dsMinutes").replace("{n}", String(n))}</ChoicePill>)}
            </div>
          </section>

          {/* Daily breaks */}
          <section className="space-y-2.5">
            <Label className="flex items-center gap-2"><Coffee className="h-4 w-4 text-primary" />{tr("dsBreaks")}</Label>
            {breaks.map((b, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <Input type="time" aria-label={tr("dsFrom")} className="w-32" value={b.start} onChange={(e) => setBreaks((list) => list.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} />
                <span className="text-sm text-accent-subtle">–</span>
                <Input type="time" aria-label={tr("dsTo")} className="w-32" value={b.end} onChange={(e) => setBreaks((list) => list.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} />
                <Button size="sm" variant="dangerGhost" aria-label={tr("delete")} onClick={() => setBreaks((list) => list.filter((_, j) => j !== i))}><Trash2 /></Button>
              </div>
            ))}
            {breaks.length < 3 && <Button size="sm" variant="tertiary" onClick={() => setBreaks((list) => [...list, { start: "12:30", end: "13:30" }])}><Plus />{tr("dsAddBreak")}</Button>}
          </section>

          {/* Date exceptions */}
          <section className="space-y-2.5">
            <Label className="flex items-center gap-2"><CalendarRange className="h-4 w-4 text-primary" />{tr("dsExceptions")}</Label>
            <p className="text-xs text-accent-subtle">{tr("dsExceptionsHint")}</p>
            {exceptions.map((e, i) => {
              const set = (patch: Partial<DoctorSchedule["exceptions"][number]>) => setExceptions((list) => list.map((x, j) => (j === i ? { ...x, ...patch } : x)));
              return (
                <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-border p-2.5">
                  <Input type="date" aria-label={tr("dsDate")} min={today} className="w-40" value={e.date} onChange={(ev) => set({ date: ev.target.value })} />
                  <ChoicePill selected={e.kind === "off"} onClick={() => set({ kind: "off", open: undefined, close: undefined, start: undefined, end: undefined })}>{tr("dsOff")}</ChoicePill>
                  <ChoicePill selected={e.kind === "hours"} onClick={() => set({ kind: "hours", open: e.open || "09:00", close: e.close || "13:00", start: undefined, end: undefined })}>{tr("dsDifferentHours")}</ChoicePill>
                  <ChoicePill selected={e.kind === "away"} onClick={() => set({ kind: "away", start: e.start || "11:00", end: e.end || "14:00", open: undefined, close: undefined })}>{tr("dsAway")}</ChoicePill>
                  {e.kind === "away" && (
                    <>
                      <Input type="time" aria-label={tr("toAwayFrom")} className="w-28" value={e.start ?? ""} onChange={(ev) => set({ start: ev.target.value })} />
                      <span className="text-sm text-accent-subtle">–</span>
                      <Input type="time" aria-label={tr("toBackAt")} className="w-28" value={e.end ?? ""} onChange={(ev) => set({ end: ev.target.value })} />
                    </>
                  )}
                  {e.kind === "hours" && (
                    <>
                      <Input type="time" aria-label={tr("dsFrom")} className="w-28" value={e.open ?? ""} onChange={(ev) => set({ open: ev.target.value })} />
                      <span className="text-sm text-accent-subtle">–</span>
                      <Input type="time" aria-label={tr("dsTo")} className="w-28" value={e.close ?? ""} onChange={(ev) => set({ close: ev.target.value })} />
                    </>
                  )}
                  <Input aria-label={tr("dsNotePh")} placeholder={tr("dsNotePh")} maxLength={80} className="min-w-[140px] flex-1" value={e.note ?? ""} onChange={(ev) => set({ note: ev.target.value })} />
                  <Button size="sm" variant="dangerGhost" aria-label={tr("delete")} onClick={() => setExceptions((list) => list.filter((_, j) => j !== i))}><Trash2 /></Button>
                </div>
              );
            })}
            <Button size="sm" variant="tertiary" onClick={() => setExceptions((list) => [...list, { date: today, kind: "off" }])}><Plus />{tr("dsAddException")}</Button>
          </section>
          <FieldError>{error}</FieldError>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={saving}>{tr("cancel")}</Button>
          <Button onClick={() => void save()} disabled={saving}>{saving && <Loader2 className="animate-spin" />}{tr("save")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
