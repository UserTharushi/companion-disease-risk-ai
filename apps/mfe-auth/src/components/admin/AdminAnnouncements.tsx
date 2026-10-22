import { useEffect, useMemo, useRef, useState } from "react";
import {
  Ban, Calendar, ChevronLeft, ChevronRight, CircleAlert, Copy, Heart, Info, Loader2, Megaphone, PawPrint, Plus, RotateCcw, Send, Stethoscope, Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { toast } from "../../lib/use-toast";
import { t, useLanguageStore } from "../../lib/language";
import { createAnnouncement, setAnnouncementActive, type Announcement } from "../../lib/admin-api";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
import { FieldError } from "../ui/field";
import { DateField } from "../ui/date-field";
import { EmptyState, FeatureBanner, Skeleton } from "../ui/page";
import { confirmAction, fill } from "../ConfirmHost";
import { MoreMenu } from "./AdminUI";

type Audience = Announcement["audience"];
type Tab = "all" | "active" | "expired";
const TITLE_MAX = 100;
const BODY_MAX = 500;
const PAGE_SIZE = 5;
const card = "rounded-[20px] border border-[#e3efea] bg-surface shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border";
const field = "w-full rounded-xl border border-[#dfece7] bg-surface px-4 text-[14px] text-accent outline-none transition placeholder:text-accent-faint focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 aria-[invalid=true]:border-danger dark:border-border";

/** Announcements are time-bound: default to two weeks, never open-ended. */
const twoWeeksAhead = () => new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

const AUDIENCES: Array<{ value: Audience; key: string; icon: LucideIcon }> = [
  { value: "all", key: "anEveryone", icon: Users },
  { value: "owner", key: "anOwners", icon: PawPrint },
  { value: "vet", key: "anVets", icon: Stethoscope },
];

/** Icon circle per announcement (design): important = orange, vets = blue, owners = teal, everyone = green. */
function lookOf(a: Announcement): { icon: LucideIcon; cls: string } {
  if (a.severity === "warning") return { icon: CircleAlert, cls: "bg-[#fdeee3] text-[#e0661b] dark:bg-warning/15 dark:text-warning-fg" };
  if (a.audience === "vet") return { icon: Stethoscope, cls: "bg-[#e3eefc] text-[#2f62b8] dark:bg-info/15 dark:text-info-fg" };
  if (a.audience === "owner") return { icon: Heart, cls: "bg-[#e0f4f0] text-[#127c6c] dark:bg-primary/15 dark:text-primary" };
  return { icon: Megaphone, cls: "bg-[#e3f5ec] text-[#1f9254] dark:bg-success/15 dark:text-success-fg" };
}

function useTr() {
  const language = useLanguageStore((s) => s.language);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  return { language, locale, tr: (key: string) => t(language, key) };
}

export function AdminAnnouncements({ announcements, onChanged, onAudit }: {
  announcements: Announcement[] | null;
  onChanged: () => Promise<void> | void;
  onAudit: (action: string, target: string) => void;
}) {
  const { tr, locale } = useTr();
  const [audience, setAudience] = useState<Audience>("all");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [until, setUntil] = useState(twoWeeksAhead);
  const [important, setImportant] = useState(false);
  const [errors, setErrors] = useState<{ title?: string; body?: string; until?: string }>({});
  const [sending, setSending] = useState(false);
  const [tab, setTab] = useState<Tab>("all");
  const [page, setPage] = useState(1);
  const titleRef = useRef<HTMLInputElement>(null);

  const now = new Date().toISOString();
  const isLive = (a: Announcement) => a.active && !(a.expiresAt && a.expiresAt <= now);
  const list = announcements ?? [];
  const counts = { all: list.length, active: list.filter(isLive).length, expired: list.filter((a) => !isLive(a)).length };
  const shown = useMemo(() => list.filter((a) => tab === "all" || (tab === "active" ? isLive(a) : !isLive(a))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [announcements, tab]);
  useEffect(() => { setPage(1); }, [tab]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const fmt = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric" });

  function clear() {
    setAudience("all"); setTitle(""); setBody(""); setUntil(twoWeeksAhead()); setImportant(false); setErrors({});
  }

  function startNew() {
    clear();
    titleRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    titleRef.current?.focus({ preventScroll: true });
  }

  /** Copy an earlier announcement into the form (it is sent as a new one). */
  function reuse(a: Announcement) {
    setAudience(a.audience);
    setTitle(a.title && a.title !== "Announcement" ? a.title : "");
    setBody(a.body);
    setImportant(a.severity === "warning");
    setUntil(twoWeeksAhead());
    setErrors({});
    titleRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function send() {
    const next = {
      title: title.trim() ? undefined : tr("anErrTitle"),
      body: body.trim() ? undefined : tr("anErrMessage"),
      until: until && until >= tomorrow() ? undefined : tr("anErrDate"),
    };
    setErrors(next);
    if (next.title || next.body || next.until) return;
    setSending(true);
    try {
      await createAnnouncement({
        title: title.trim(),
        body: body.trim(),
        audience,
        severity: important ? "warning" : "info",
        // End of the chosen day, so "until 12 Oct" includes 12 Oct.
        expiresAt: new Date(`${until}T23:59:59`).toISOString(),
      });
      onAudit(tr("anAuditNew"), title.trim().slice(0, 60));
      clear();
      await onChanged();
      toast({ title: tr("anSent"), variant: "success" });
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" });
    } finally { setSending(false); }
  }

  async function withdraw(a: Announcement) {
    if (!(await confirmAction({ tone: "danger", title: tr("cfWithdrawTitle"), description: tr("cfWithdrawDesc"), confirmLabel: tr("anWithdraw") }))) return;
    try {
      await setAnnouncementActive(a.id, false);
      onAudit(tr("anAuditRemoved"), (a.title && a.title !== "Announcement" ? a.title : a.body).slice(0, 60));
      await onChanged();
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" });
    }
  }

  const audienceLabel = (a: Audience) => tr(a === "vet" ? "anVets" : a === "owner" ? "anOwners" : "anEveryone");

  return (
    <div className="animate-in space-y-5">
      <FeatureBanner icon={Megaphone} title={tr("anTitle")} subtitle={tr("anSub")} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        {/* Create */}
        <section className={cn(card, "h-fit p-5 sm:p-6")}>
          <div className="flex items-start gap-3.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4aa891] to-[#2a8c77] text-white dark:from-primary/30 dark:to-primary/20 dark:text-primary"><Megaphone className="h-6 w-6" /></span>
            <div>
              <h3 className="text-lg font-semibold text-[#0e3b43] dark:text-accent">{tr("anCreate")}</h3>
              <p className="text-[13px] text-accent-subtle">{tr("anCreateSub")}</p>
            </div>
          </div>

          <div className="mt-5 space-y-5">
            <fieldset>
              <legend className="mb-2.5 text-[14px] font-medium text-[#0e3b43] dark:text-accent">{tr("anWho")}</legend>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3" role="radiogroup">
                {AUDIENCES.map(({ value, key, icon: Icon }) => (
                  <button key={value} type="button" role="radio" aria-checked={audience === value} onClick={() => setAudience(value)}
                    className={cn("flex h-11 items-center justify-center gap-2 rounded-full border text-[14px] font-medium transition-colors",
                      audience === value ? "border-transparent bg-[#1b6f5e] text-white dark:bg-primary" : "border-[#dfece7] bg-surface text-[#0e3b43] hover:bg-surface-secondary dark:border-border dark:text-accent")}>
                    <Icon className="h-[18px] w-[18px]" />{tr(key)}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="space-y-1.5">
              <Label htmlFor="an-title" className="text-[14px] font-medium text-[#0e3b43] dark:text-accent">{tr("anFieldTitle")}<span className="ml-0.5 text-danger" aria-hidden="true">*</span></Label>
              <input ref={titleRef} id="an-title" maxLength={TITLE_MAX} value={title} placeholder={tr("anTitlePh")} aria-invalid={errors.title ? true : undefined}
                onChange={(e) => { setTitle(e.target.value); if (errors.title) setErrors((x) => ({ ...x, title: undefined })); }} className={cn(field, "h-11")} />
              <div className="flex justify-between gap-2">{errors.title ? <FieldError>{errors.title}</FieldError> : <span />}<span className="text-xs tabular-nums text-accent-faint">{title.length}/{TITLE_MAX}</span></div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="an-body" className="text-[14px] font-medium text-[#0e3b43] dark:text-accent">{tr("anMessage")}<span className="ml-0.5 text-danger" aria-hidden="true">*</span></Label>
              <textarea id="an-body" rows={4} maxLength={BODY_MAX} value={body} placeholder={tr("anMessagePh")} aria-invalid={errors.body ? true : undefined}
                onChange={(e) => { setBody(e.target.value); if (errors.body) setErrors((x) => ({ ...x, body: undefined })); }} className={cn(field, "py-3")} />
              <div className="flex justify-between gap-2">{errors.body ? <FieldError>{errors.body}</FieldError> : <span />}<span className="text-xs tabular-nums text-accent-faint">{body.length}/{BODY_MAX}</span></div>
            </div>

            <div className="grid items-start gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="an-until" className="text-[14px] font-medium text-[#0e3b43] dark:text-accent">{tr("anShowUntil")}<span className="ml-0.5 text-danger" aria-hidden="true">*</span></Label>
                <DateField id="an-until" size="lg" value={until} min={tomorrow()} placeholder={tr("anSelectDate")} clearable={false} aria-invalid={errors.until ? true : undefined}
                  onChange={(v) => { setUntil(v); if (errors.until) setErrors((x) => ({ ...x, until: undefined })); }} />
                {errors.until ? <FieldError>{errors.until}</FieldError> : null}
              </div>
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[14px] text-accent-muted sm:mt-7">
                <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--color-primary))]" checked={important} onChange={(e) => setImportant(e.target.checked)} />
                {tr("anImportant")}
                <span title={tr("anImportantHint")} className="text-accent-faint"><Info className="h-4 w-4" aria-label={tr("anImportantHint")} /></span>
              </label>
            </div>
          </div>

          <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" className="h-11 rounded-full px-6" disabled={sending} onClick={clear}><RotateCcw />{tr("anClear")}</Button>
            <Button className="h-11 rounded-full px-6" disabled={sending} onClick={() => void send()}>{sending ? <Loader2 className="animate-spin" /> : <Send />}{tr("anSend")}</Button>
          </div>
        </section>

        {/* Published */}
        <section className={cn(card, "p-5 sm:p-6")}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-xl font-semibold text-[#0e3b43] dark:text-accent">{tr("anPublished")}</h3>
              <p className="text-[13px] text-accent-subtle">{tr("anPublishedSub")}</p>
            </div>
            <Button className="h-11 rounded-full px-5" onClick={startNew}><Plus />{tr("anNew")}</Button>
          </div>

          <div className="mt-4 flex flex-wrap gap-2" role="tablist">
            {(["all", "active", "expired"] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={cn("inline-flex h-10 min-w-[92px] items-center justify-center gap-2 rounded-xl border px-4 text-[14px] font-medium transition-colors",
                  tab === k ? "border-transparent bg-[#1b6f5e] text-white dark:bg-primary" : "border-[#dfece7] bg-surface text-[#0e3b43] hover:bg-surface-secondary dark:border-border dark:text-accent")}>
                {tr(k === "all" ? "anAll" : k === "active" ? "anActive" : "anExpired")}
                {k !== "all" ? <span className={cn("rounded-md px-1.5 text-xs tabular-nums", tab === k ? "bg-white/20" : "bg-surface-secondary")}>{counts[k]}</span> : null}
              </button>
            ))}
          </div>

          {announcements === null ? (
            <div className="mt-4 space-y-2.5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
          ) : rows.length === 0 ? (
            <EmptyState icon={Megaphone} title={list.length ? tr("anNoneInTab") : tr("anEmpty")} description={list.length ? undefined : tr("anEmptyDesc")} />
          ) : (
            <ul className="mt-4 space-y-2.5">
              {rows.map((a) => {
                const live = isLive(a);
                const look = lookOf(a);
                const status = !a.active ? "withdrawn" : live ? "active" : "expired";
                const pill = (cls: string) => (
                  <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium", cls,
                    status === "active" ? "bg-[#e6f6ec] text-[#1f9254] dark:bg-success/15 dark:text-success-fg"
                      : status === "expired" ? "bg-[#f1ecfd] text-[#6c4fd6] dark:bg-primary/15 dark:text-primary"
                        : "bg-surface-secondary text-accent-subtle")}>
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />{tr(status === "active" ? "anActive" : status === "expired" ? "anExpired" : "anWithdrawn")}
                  </span>
                );
                return (
                  <li key={a.id} className="flex items-start gap-3.5 rounded-xl border border-[#e3efea] px-4 py-3.5 dark:border-border">
                    <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full", look.cls)}><look.icon className="h-5 w-5" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold text-[#0e3b43] dark:text-accent">{a.title && a.title !== "Announcement" ? a.title : a.body.slice(0, 60)}</p>
                      <p className="truncate text-[13px] text-accent-muted">{a.body}</p>
                      <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-accent-subtle">
                        <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />{fmt(a.publishedAt)}</span>
                        <span className="rounded-full bg-[#eef4f1] px-2.5 py-0.5 text-[#0e3b43] dark:bg-surface-secondary dark:text-accent-muted">{audienceLabel(a.audience)}</span>
                        {live && a.expiresAt ? <span>{fill(tr("anUntil"), { date: fmt(a.expiresAt) })}</span> : null}
                        {pill("sm:hidden")}
                      </p>
                    </div>
                    {pill("hidden self-center sm:inline-flex")}
                    <span className="self-center">
                      <MoreMenu label={tr("moreActions")} actions={[
                        { icon: Copy, label: tr("anReuse"), onSelect: () => reuse(a) },
                        live ? { icon: Ban, label: tr("anWithdraw"), onSelect: () => void withdraw(a), danger: true } : null,
                      ]} />
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          {announcements && shown.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] text-accent-subtle">{fill(tr("anShowing"), { from: String((current - 1) * PAGE_SIZE + 1), to: String((current - 1) * PAGE_SIZE + rows.length), n: String(shown.length) })}</p>
              {pages > 1 && (
                <nav className="flex items-center gap-1.5" aria-label={tr("anPublished")}>
                  <button type="button" aria-label={tr("shPrevPage")} disabled={current === 1} onClick={() => setPage(current - 1)} className="flex h-10 w-10 items-center justify-center rounded-full border border-border text-accent disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
                  <span className="px-2 text-sm tabular-nums text-accent">{current} / {pages}</span>
                  <button type="button" aria-label={tr("shNextPage")} disabled={current === pages} onClick={() => setPage(current + 1)} className="flex h-10 w-10 items-center justify-center rounded-full border border-border text-accent disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
                </nav>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
