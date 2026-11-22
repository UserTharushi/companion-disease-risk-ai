import { useEffect, useMemo, useRef, useState } from "react";
import {
  Ban, Calendar, ChevronLeft, ChevronRight, CircleAlert, Copy, Heart, Info, Loader2, Megaphone, PawPrint, Plus, RotateCcw, Send, Stethoscope, Users,
  X, Clock, CircleDot, ImagePlus, LayoutGrid, Trash2, type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { resizeImageFile } from "../../lib/image";
import { useIsPhone } from "../../lib/use-phone";
import { PhoneDetailPage, PhoneListHeading, PhonePillTabs, VetPageCard } from "../ui/role-phone";
import annCardArt from "../../assets/images/ann-card-art.webp";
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
  const { tr, locale, language } = useTr();
  const [audience, setAudience] = useState<Audience>("all");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [until, setUntil] = useState(twoWeeksAhead);
  const [important, setImportant] = useState(false);
  const [photo, setPhoto] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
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
    setAudience("all"); setTitle(""); setBody(""); setUntil(twoWeeksAhead()); setImportant(false); setPhoto(""); setErrors({});
  }

  // Phones keep the form folded until "New announcement" (or "Use as draft") opens it.
  const isPhone = useIsPhone();
  const [formOpen, setFormOpen] = useState(false);
  const toForm = (focus: boolean) => requestAnimationFrame(() => {
    titleRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (focus) titleRef.current?.focus({ preventScroll: true });
  });

  function startNew() {
    clear();
    setFormOpen(true);
    toForm(true);
  }

  /** Copy an earlier announcement into the form (it is sent as a new one). */
  function reuse(a: Announcement) {
    setAudience(a.audience);
    setTitle(a.title && a.title !== "Announcement" ? a.title : "");
    setBody(a.body);
    setImportant(a.severity === "warning");
    setPhoto(a.photo ?? "");
    setUntil(twoWeeksAhead());
    setErrors({});
    setFormOpen(true);
    toForm(false);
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
        photo: photo || undefined,
      });
      onAudit(tr("anAuditNew"), title.trim().slice(0, 60));
      clear();
      setFormOpen(false);
      await onChanged();
      toast({ title: tr("anSent"), variant: "success" });
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" });
    } finally { setSending(false); }
  }

  // A photo is resized in the browser (≤ 800 px JPEG) before it is sent.
  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    setPhotoBusy(true);
    try {
      setPhoto(await resizeImageFile(file, 800, 0.78));
    } catch {
      toast({ title: tr("anPhotoFailed"), variant: "error" });
    } finally {
      setPhotoBusy(false);
      if (photoInput.current) photoInput.current.value = "";
    }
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

  const label = "text-[14px] font-semibold text-[#0e3b43] dark:text-accent";
  const formFields = (
    <div className="mt-5 space-y-4 max-sm:mt-0">
      {/* 1. Who should see it */}
      <fieldset>
        <legend className={cn(label, "mb-2")}>{tr("anWho")}</legend>
        {/* Sinhala / Tamil labels are long: one choice per row there */}
        <div className={cn("grid gap-1 bg-surface-secondary p-1", language === "en" ? "grid-cols-3 rounded-full" : "grid-cols-1 rounded-2xl sm:grid-cols-3")} role="radiogroup">
          {AUDIENCES.map(({ value, key, icon: Icon }) => (
            <button key={value} type="button" role="radio" aria-checked={audience === value} onClick={() => setAudience(value)}
              className={cn("flex min-h-10 min-w-0 items-center gap-1.5 px-1.5 py-1 text-[13px] font-semibold leading-tight transition-colors", language === "en" ? "justify-center rounded-full max-[380px]:[&>svg]:hidden" : "justify-start rounded-xl px-3 sm:justify-center",
                audience === value ? "bg-[#1b6f5e] text-white shadow-sm dark:bg-primary" : "text-[#0e3b43] hover:bg-surface dark:text-accent")}>
              <Icon className="h-4 w-4 shrink-0" />{tr(key)}
            </button>
          ))}
        </div>
      </fieldset>

      {/* 2. Title */}
      <div className="space-y-1.5">
        <Label htmlFor="an-title" className={label}>{tr("anFieldTitle")}<span className="ml-0.5 text-danger" aria-hidden="true">*</span></Label>
        <input ref={titleRef} id="an-title" maxLength={TITLE_MAX} value={title} placeholder={tr("anTitlePh")} aria-invalid={errors.title ? true : undefined}
          onChange={(e) => { setTitle(e.target.value); if (errors.title) setErrors((x) => ({ ...x, title: undefined })); }} className={cn(field, "h-11")} />
        <div className="flex justify-between gap-2">{errors.title ? <FieldError>{errors.title}</FieldError> : <span />}<span className="text-xs tabular-nums text-accent-faint">{title.length}/{TITLE_MAX}</span></div>
      </div>

      {/* 3. Message */}
      <div className="space-y-1.5">
        <Label htmlFor="an-body" className={label}>{tr("anMessage")}<span className="ml-0.5 text-danger" aria-hidden="true">*</span></Label>
        <textarea id="an-body" rows={4} maxLength={BODY_MAX} value={body} placeholder={tr("anMessagePh")} aria-invalid={errors.body ? true : undefined}
          onChange={(e) => { setBody(e.target.value); if (errors.body) setErrors((x) => ({ ...x, body: undefined })); }} className={cn(field, "resize-none py-3")} />
        <div className="flex justify-between gap-2">{errors.body ? <FieldError>{errors.body}</FieldError> : <span />}<span className="text-xs tabular-nums text-accent-faint">{body.length}/{BODY_MAX}</span></div>
      </div>

      {/* 4. Photo (optional) */}
      <div className="space-y-1.5">
        <p className={label}>{tr("anPhoto")} <span className="font-normal text-accent-subtle">({tr("bdOptional")})</span></p>
        <input ref={photoInput} type="file" accept="image/*" className="sr-only" aria-label={tr("anPhotoAdd")} onChange={(e) => void pickPhoto(e.target.files?.[0])} />
        {photo ? (
          <div className="flex items-center gap-3 rounded-2xl border border-[#e3efea] p-2 dark:border-border">
            <img src={photo} alt="" className="h-16 w-20 shrink-0 rounded-xl object-cover" />
            <div className="flex min-w-0 flex-1 flex-wrap gap-2">
              <Button type="button" variant="secondary" size="sm" className="h-9 rounded-full" onClick={() => photoInput.current?.click()}><ImagePlus />{tr("anPhotoChange")}</Button>
              <Button type="button" variant="dangerOutline" size="sm" className="h-9 rounded-full" onClick={() => setPhoto("")}><Trash2 />{tr("anPhotoRemove")}</Button>
            </div>
          </div>
        ) : (
          <button type="button" disabled={photoBusy} onClick={() => photoInput.current?.click()}
            className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-[#bfdcd2] bg-[#f6fbf9] px-3 py-3 text-left transition-colors hover:border-primary disabled:opacity-60 dark:border-border dark:bg-surface-secondary">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#1b6f5e] dark:bg-primary/15 dark:text-primary">{photoBusy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}</span>
            <span className="min-w-0">
              <span className="block text-[14px] font-semibold text-[#0e3b43] dark:text-accent">{tr("anPhotoAdd")}</span>
              <span className="block text-xs text-accent-subtle">{tr("anPhotoHint")}</span>
            </span>
          </button>
        )}
      </div>

      {/* 5. Show until, and 6. Important */}
      <div className="space-y-1.5">
        <Label htmlFor="an-until" className={label}>{tr("anShowUntil")}<span className="ml-0.5 text-danger" aria-hidden="true">*</span></Label>
        <DateField id="an-until" size="lg" value={until} min={tomorrow()} placeholder={tr("anSelectDate")} clearable={false} aria-invalid={errors.until ? true : undefined}
          onChange={(v) => { setUntil(v); if (errors.until) setErrors((x) => ({ ...x, until: undefined })); }} />
        {errors.until ? <FieldError>{errors.until}</FieldError> : null}
      </div>
      <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-[#e3efea] px-3 py-2.5 dark:border-border">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#fdeee3] text-[#e0661b] dark:bg-warning/15 dark:text-warning-fg"><CircleAlert className="h-[18px] w-[18px]" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold text-[#0e3b43] dark:text-accent">{tr("anImportant")}</span>
          <span className="block text-xs text-accent-subtle">{tr("anImportantHint")}</span>
        </span>
        <input type="checkbox" role="switch" className="peer sr-only" checked={important} onChange={(e) => setImportant(e.target.checked)} />
        <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-[#d5e3de] transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-[#1b6f5e] peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-primary dark:bg-border dark:peer-checked:bg-primary" />
      </label>
    </div>
  );

  const audienceLabel = (a: Audience) => tr(a === "vet" ? "anVets" : a === "owner" ? "anOwners" : "anEveryone");

  return (
    <div className="animate-in space-y-5 max-sm:space-y-3">
      {isPhone
        ? <VetPageCard art={annCardArt} clear={0.625} overflow={0.0438} ratio={0.1773} from="#eaf9f3" to="#e5f7f0" icon={Megaphone} iconStyle="tile" title={tr("anTitle")} subtitle={tr("phAnnSub")} />
        : <FeatureBanner icon={Megaphone} title={tr("anTitle")} subtitle={tr("anSub")} />}
      <div className="grid gap-5 max-sm:gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        {/* Create */}
        {!isPhone && (
        <section className={cn(card, "h-fit p-5 sm:p-6")}>
          <div className="flex items-start gap-3.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4aa891] to-[#2a8c77] text-white dark:from-primary/30 dark:to-primary/20 dark:text-primary"><Megaphone className="h-6 w-6" /></span>
            <div>
              <h3 className="text-lg font-semibold text-[#0e3b43] dark:text-accent">{tr("anCreate")}</h3>
              <p className="text-[13px] text-accent-subtle">{tr("anCreateSub")}</p>
            </div>
          </div>

          {formFields}

          <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" className="h-11 rounded-full px-6" disabled={sending} onClick={() => { clear(); if (isPhone) setFormOpen(false); }}>{isPhone ? <X /> : <RotateCcw />}{tr(isPhone ? "cancel" : "anClear")}</Button>
            <Button className="h-11 rounded-full px-6" disabled={sending} onClick={() => void send()}>{sending ? <Loader2 className="animate-spin" /> : <Send />}{tr("anSend")}</Button>
          </div>
        </section>
        )}

        {/* Phones: a new announcement is written on its own page */}
        <PhoneDetailPage
          open={isPhone && formOpen}
          title={tr("anCreate")}
          backLabel={tr("goBack")}
          onClose={() => { clear(); setFormOpen(false); }}
          footer={
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" className="h-12 rounded-full text-[14px] font-semibold" disabled={sending} onClick={() => window.history.back()}><X />{tr("cancel")}</Button>
              <Button className="h-12 rounded-full text-[14px] font-semibold" disabled={sending || photoBusy} onClick={() => void send()}>{sending ? <Loader2 className="animate-spin" /> : <Send />}{tr("anSendShort")}</Button>
            </div>
          }
        >
          <p className="-mt-1 px-1 text-[13px] text-accent-subtle">{tr("anCreateSub")}</p>
          <section className="rounded-2xl border border-[#e3efea] bg-surface p-4 dark:border-border">{formFields}</section>
        </PhoneDetailPage>

        {/* Published (phones: SathSuwā Pet Health Announcements design — pill tabs, then cards) */}
        <section className={isPhone ? "space-y-3" : cn(card, "p-5 sm:p-6")}>
          {isPhone ? (
            <>
              <PhonePillTabs<"all" | "active" | "expired">
                wideIcons
                value={tab}
                onChange={setTab}
                tabs={[
                  { key: "all", label: tr("anAll"), icon: LayoutGrid, count: counts.all },
                  { key: "active", label: tr("anActive"), icon: CircleDot, count: counts.active },
                  { key: "expired", label: tr("anExpired"), icon: Clock, count: counts.expired },
                ]}
              />
              <PhoneListHeading title={tr("anPublished")} action={<Button className="h-9 shrink-0 rounded-full bg-gradient-to-r from-[#17684f] to-[#22a06b] px-3.5 text-[13px] dark:from-primary dark:to-primary" onClick={startNew}><Plus />{tr("addShort")}</Button>} />
            </>
          ) : (
          <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-xl font-semibold text-[#0e3b43] dark:text-accent">{tr("anPublished")}</h3>
              <p className="text-[13px] text-accent-subtle">{tr("anPublishedSub")}</p>
            </div>
            <Button className="h-11 rounded-full px-5" onClick={startNew}><Plus />{tr("anNew")}</Button>
          </div>

          <div className="mt-4 flex flex-wrap gap-2 max-sm:flex-nowrap max-sm:gap-1.5" role="tablist">
            {(["all", "active", "expired"] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={cn("inline-flex h-10 min-w-[92px] items-center justify-center gap-2 rounded-xl border px-4 text-[14px] font-medium transition-colors max-sm:h-8 max-sm:min-w-0 max-sm:flex-1 max-sm:rounded-full max-sm:px-2 max-sm:text-[13px]",
                  tab === k ? "border-transparent bg-[#1b6f5e] text-white dark:bg-primary" : "border-[#dfece7] bg-surface text-[#0e3b43] hover:bg-surface-secondary dark:border-border dark:text-accent")}>
                {tr(k === "all" ? "anAll" : k === "active" ? "anActive" : "anExpired")}
                {k !== "all" ? <span className={cn("rounded-md px-1.5 text-xs tabular-nums", tab === k ? "bg-white/20" : "bg-surface-secondary")}>{counts[k]}</span> : null}
              </button>
            ))}
          </div>
          </>
          )}

          {announcements === null ? (
            <div className="mt-4 space-y-2.5 max-sm:mt-0">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
          ) : rows.length === 0 ? (
            <EmptyState icon={Megaphone} title={list.length ? tr("anNoneInTab") : tr("anEmpty")} description={list.length ? undefined : tr("anEmptyDesc")} />
          ) : (
            <ul className="mt-4 space-y-2.5 max-sm:mt-0 max-sm:space-y-2">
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
                const menu = (
                  <MoreMenu label={tr("moreActions")} actions={[
                    { icon: Copy, label: tr("anReuse"), onSelect: () => reuse(a) },
                    live ? { icon: Ban, label: tr("anWithdraw"), onSelect: () => void withdraw(a), danger: true } : null,
                  ]} />
                );
                if (isPhone) {
                  // Phone card: tinted tile, tag, title, one line of the message, then date · audience · status.
                  return (
                    <li key={a.id} className={cn("flex gap-2.5 rounded-[18px] border border-[#e8f0ed] border-l-4 bg-surface p-2.5 pr-1 shadow-[0_4px_14px_rgba(14,59,67,0.05)] dark:border-border", status === "active" ? "border-l-[#3ccf7f]" : "border-l-[#cfd6de] dark:border-l-border")}>
                      {a.photo
                        ? <img src={a.photo} alt="" className="h-14 w-14 shrink-0 rounded-[14px] object-cover" />
                        : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[14px] bg-[#eaf6f0] text-[#2563a8] dark:bg-surface-secondary dark:text-primary"><look.icon className={cn("h-7 w-7", status === "active" ? "text-[#2563a8]" : "text-[#1b6f5e]")} strokeWidth={1.7} /></span>}
                      <div className="min-w-0 flex-1">
                        <span className="mb-0.5 flex flex-wrap items-center gap-1">{pill("!px-2 !py-0.5")}{a.severity === "warning" ? <span className="inline-flex items-center gap-1 rounded-full bg-[#efe9fd] px-2 py-0.5 text-xs font-semibold text-[#6c4fd6] dark:bg-primary/15 dark:text-primary">{tr("anImportantShort")}</span> : null}</span>
                        <p className="truncate text-[14.5px] font-bold text-[#0d2a4a] dark:text-accent">{a.title && a.title !== "Announcement" ? a.title : a.body.slice(0, 60)}</p>
                        <p className="truncate text-[12.5px] text-[#2d3b55] dark:text-accent-muted">{a.body}</p>
                        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#2d3b55] dark:text-accent-subtle">
                          <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />{fmt(a.publishedAt)}</span>
                          <span aria-hidden="true" className="h-3 w-px bg-border" />
                          <span className="inline-flex min-w-0 items-center gap-1"><Users className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0">{audienceLabel(a.audience)}</span></span>
                        </p>
                      </div>
                      <span className="self-start">{menu}</span>
                    </li>
                  );
                }
                return (
                  <li key={a.id} className="flex items-start gap-3.5 rounded-xl border border-[#e3efea] px-4 py-3.5 dark:border-border">
                    {a.photo
                      ? <img src={a.photo} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" />
                      : <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full", look.cls)}><look.icon className="h-5 w-5" /></span>}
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
                    <span className="self-center">{menu}</span>
                  </li>
                );
              })}
            </ul>
          )}

          {announcements && shown.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 max-sm:mt-0 max-sm:rounded-2xl max-sm:bg-[#e8f4ef] max-sm:px-3 max-sm:py-2.5 max-sm:dark:bg-surface-secondary">
              <p className="flex items-center gap-2 text-[13px] text-accent-subtle"><Info className="h-4 w-4 shrink-0 text-[#1b6f5e] sm:hidden dark:text-primary" />{fill(tr("anShowing"), { from: String((current - 1) * PAGE_SIZE + 1), to: String((current - 1) * PAGE_SIZE + rows.length), n: String(shown.length) })}</p>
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
