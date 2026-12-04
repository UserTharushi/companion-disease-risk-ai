import { useEffect, useMemo, useRef, useState } from "react";
import { LeafBanner } from "../owner/OwnerDesk";
import {
  ArrowLeft, Ban, Calendar, Camera, ChevronLeft, ChevronRight, CircleAlert, Copy, Info, Loader2, Megaphone, MessageSquareText, PawPrint, Plus, RotateCcw, Send, Stethoscope, Tag, Users,
  X, Clock, CircleDot, ImagePlus, LayoutGrid, Trash2, type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { resizeImageFile } from "../../lib/image";
import { useIsPhone } from "../../lib/use-phone";
import { PhoneDetailPage, PhonePillTabs, PhoneSearch } from "../ui/role-phone";
import { AD_CARD, AD_NAVY, AD_SUB, AdminFilterMenu, AdminHero, AdminNoteCard } from "./AdminPhone";
import { AdminStatCard } from "./AdminOverview";
import admAnnArt from "../../assets/images/adm-ann-card-d2.webp";
import annCreateArt from "../../assets/images/ann-create-card-d2.webp";
import annFootD2 from "../../assets/images/ann-foot-d2.webp";
import annFootPlainD2 from "../../assets/images/ann-foot-plain-d2.webp";
import { PhoneArtFooter } from "../PhoneAuthFooter";
import { BrandMark, BrandName } from "../AppShell";
import { LanguageMenu } from "../AuthControls";
import annPic1 from "../../assets/images/adm-ann-pic1-d2.webp";
import annPic2 from "../../assets/images/adm-ann-pic2-d2.webp";
import annPic3 from "../../assets/images/adm-ann-pic3-d2.webp";

/** Pictures for announcements sent without a photo (the design's three), picked by the announcement's id. */
const ANN_PICS = [annPic1, annPic2, annPic3];
const annPic = (id: string) => ANN_PICS[[...id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % ANN_PICS.length];
import { toast } from "../../lib/use-toast";
import { t, useLanguageStore } from "../../lib/language";
import { createAnnouncement, deleteAnnouncement, setAnnouncementActive, type Announcement } from "../../lib/admin-api";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
import { FieldError } from "../ui/field";
import { DateField } from "../ui/date-field";
import { EmptyState, Skeleton } from "../ui/page";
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


function useTr() {
  const language = useLanguageStore((s) => s.language);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  return { language, locale, tr: (key: string) => t(language, key) };
}

/** The bold line of a card: the announcement's own title, or its message when it has none. */
const annHeading = (a: { title?: string; body: string }) => (a.title && a.title !== "Announcement" ? a.title : a.body);
/** The message would only repeat the bold line (no title of its own, or a title that is the message). */
const annRepeats = (a: { title?: string; body: string }) => {
  const norm = (v: string) => v.trim().replace(/\s+/g, " ").replace(/[.!…]+$/, "").toLowerCase();
  const head = norm(annHeading(a)), body = norm(a.body);
  return !body || head === body || body.startsWith(head) && body.length - head.length < 3;
};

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
  const [query, setQuery] = useState("");
  const [aud, setAud] = useState<"any" | Audience>("any");
  const [page, setPage] = useState(1);
  const titleRef = useRef<HTMLInputElement>(null);

  const now = new Date().toISOString();
  const isLive = (a: Announcement) => a.active && !(a.expiresAt && a.expiresAt <= now);
  const list = announcements ?? [];
  const counts = { all: list.length, active: list.filter(isLive).length, expired: list.filter((a) => !isLive(a)).length };
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list
      .filter((a) => tab === "all" || (tab === "active" ? isLive(a) : !isLive(a)))
      .filter((a) => aud === "any" || a.audience === aud)
      .filter((a) => !q || `${a.title} ${a.body}`.toLowerCase().includes(q));
  },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [announcements, tab, query, aud]);
  useEffect(() => { setPage(1); }, [tab, query, aud]);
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

  async function remove(a: Announcement) {
    if (!(await confirmAction({ tone: "danger", title: tr("d4AnnDeleteTitle"), description: tr("d4AnnDeleteDesc"), confirmLabel: tr("delete") }))) return;
    try {
      await deleteAnnouncement(a.id);
      onAudit(tr("d4AnnAuditDeleted"), (a.title && a.title !== "Announcement" ? a.title : a.body).slice(0, 60));
      toast({ title: tr("d4AnnDeleted"), variant: "success" });
      await onChanged();
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" });
    }
  }

  const label = "text-[14px] font-semibold text-[#13304a] dark:text-accent";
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
                audience === value ? "bg-[#156b55] text-white shadow-sm dark:bg-primary" : "text-[#13304a] hover:bg-surface dark:text-accent")}>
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
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary">{photoBusy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}</span>
            <span className="min-w-0">
              <span className="block text-[14px] font-semibold text-[#13304a] dark:text-accent">{tr("anPhotoAdd")}</span>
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
          <span className="block text-[14px] font-semibold text-[#13304a] dark:text-accent">{tr("anImportant")}</span>
          <span className="block text-xs text-accent-subtle">{tr("anImportantHint")}</span>
        </span>
        <input type="checkbox" role="switch" className="peer sr-only" checked={important} onChange={(e) => setImportant(e.target.checked)} />
        <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-[#d5e3de] transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-[#156b55] peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-primary dark:bg-border dark:peer-checked:bg-primary" />
      </label>
    </div>
  );

  // Phones ("SathSuwā Pet Announcement Screen.png"): a page of its own — logo header, the design's card, "Who should
  // see this?" card, one card of icon-led fields, Cancel / Send Announcement and the design's footer. "Mark as
  // important" isn't drawn but is a real setting, so it stays as the last row of the fields card.
  const en = language === "en";
  const pLabel = "flex items-center gap-1 text-[14.5px] font-semibold text-[#13304a] dark:text-accent";
  const pIcon = "mt-0.5 h-[22px] w-[22px] shrink-0 text-[#156b55] dark:text-primary";
  const pField = "w-full rounded-[14px] border border-[#d9e0ea] bg-[#f6f8fb] px-3.5 text-[14px] text-[#13304a] outline-none placeholder:text-[#8a94a6] focus:border-[#156b55] focus:ring-2 focus:ring-[#156b55]/15 dark:border-border dark:bg-surface-secondary dark:text-accent";
  const req = <span className="text-danger" aria-hidden="true">*</span>;
  const phoneForm = (
    <div className="flex min-h-full flex-col">
      <header className="flex shrink-0 items-center gap-2 px-4 pb-2 pt-[calc(env(safe-area-inset-top)+0.6rem)]">
        <button type="button" onClick={() => window.history.back()} aria-label={tr("goBack")} className="-ml-1.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#13304a] dark:text-accent"><ArrowLeft className="h-6 w-6" /></button>
        <BrandMark className="h-11 w-11 shrink-0" />
        <span className="min-w-0 flex-1">
          <BrandName className="block text-[19px] leading-none" />
          <span className="mt-1 block truncate text-[11.5px] font-semibold leading-none text-[#13304a] dark:text-accent-subtle">{tr("brandTaglineShort")}</span>
        </span>
        <LanguageMenu short className="h-9 shrink-0 gap-1.5 !border-transparent !bg-white pl-3 pr-2.5 text-[13px] shadow-[0_4px_14px_rgba(14,59,67,0.08)] dark:!bg-surface" />
      </header>

      <div className="space-y-3 px-4 pb-4 pt-1">
        <AdminHero card art={annCreateArt} ratio={0.299} left={0.245} clear={0.585} titleClass="text-[min(3.95vw,16.5px)]/[1.15] break-normal" subClass="text-[min(2.85vw,11.5px)]/[1.3]" title={tr("d2CreateAnn")} subtitle={tr("d2CreateAnnSub")} />

        <fieldset className="rounded-[22px] bg-white p-3.5 shadow-[0_4px_18px_rgba(14,59,67,0.06)] dark:bg-surface">
          <legend className="sr-only">{tr("anWho")}</legend>
          <p aria-hidden="true" className="flex items-center gap-2.5 text-[15px] font-bold text-[#13304a] dark:text-accent"><Users className="h-[22px] w-[22px] text-[#156b55] dark:text-primary" />{tr("anWho")}</p>
          <div className={cn("mt-3 gap-2", en ? "grid grid-cols-3" : "flex flex-wrap")} role="radiogroup">
            {AUDIENCES.map(({ value, key, icon: Icon }) => (
              <button key={value} type="button" role="radio" aria-checked={audience === value} onClick={() => setAudience(value)}
                className={cn("flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-full px-2 py-1.5 text-[12.5px] font-semibold leading-tight transition-colors", !en && "flex-auto px-3.5",
                  audience === value ? "bg-[#156b55] text-white shadow-[0_4px_10px_rgba(21,107,85,0.25)] dark:bg-primary dark:text-[#04211c]" : "bg-[#e7f5ee] text-[#13304a] dark:bg-primary/10 dark:text-accent")}>
                <Icon className="h-[18px] w-[18px] shrink-0 max-[369px]:hidden" /><span className="min-w-0">{tr(key)}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <section className="space-y-4 rounded-[22px] bg-white p-3.5 shadow-[0_4px_18px_rgba(14,59,67,0.06)] dark:bg-surface">
          <div className="flex gap-3">
            <Tag className={pIcon} />
            <div className="min-w-0 flex-1 space-y-1.5">
              <label htmlFor="an-title-p" className={pLabel}>{tr("anFieldTitle")}{req}</label>
              <input ref={titleRef} id="an-title-p" maxLength={TITLE_MAX} value={title} placeholder={tr("anTitlePh")} aria-invalid={errors.title ? true : undefined}
                onChange={(e) => { setTitle(e.target.value); if (errors.title) setErrors((x) => ({ ...x, title: undefined })); }} className={cn(pField, "h-11")} />
              <div className="flex justify-between gap-2">{errors.title ? <FieldError>{errors.title}</FieldError> : <span />}<span className="text-[12px] tabular-nums text-[#3a5468] dark:text-accent-faint">{title.length}/{TITLE_MAX}</span></div>
            </div>
          </div>
          <div className="flex gap-3">
            <MessageSquareText className={pIcon} />
            <div className="min-w-0 flex-1 space-y-1.5">
              <label htmlFor="an-body-p" className={pLabel}>{tr("anMessage")}{req}</label>
              <textarea id="an-body-p" rows={4} maxLength={BODY_MAX} value={body} placeholder={tr("anMessagePh")} aria-invalid={errors.body ? true : undefined}
                onChange={(e) => { setBody(e.target.value); if (errors.body) setErrors((x) => ({ ...x, body: undefined })); }} className={cn(pField, "resize-none py-3")} />
              <div className="flex justify-between gap-2">{errors.body ? <FieldError>{errors.body}</FieldError> : <span />}<span className="text-[12px] tabular-nums text-[#3a5468] dark:text-accent-faint">{body.length}/{BODY_MAX}</span></div>
            </div>
          </div>
          <div className="space-y-2">
            <p className="flex items-center gap-3"><Camera className={cn(pIcon, "mt-0")} /><span className={pLabel}>{tr("anPhoto")} <span className="font-normal text-[#3a5468] dark:text-accent-subtle">({tr("bdOptional")})</span></span></p>
            <input ref={photoInput} type="file" accept="image/*" className="sr-only" aria-label={tr("anPhotoAdd")} onChange={(e) => void pickPhoto(e.target.files?.[0])} />
            {photo ? (
              <div className="flex items-center gap-3 rounded-[16px] border border-[#cfe6dc] p-2 dark:border-border">
                <img src={photo} alt="" className="h-16 w-20 shrink-0 rounded-xl object-cover" />
                <div className="flex min-w-0 flex-1 flex-wrap gap-2">
                  <Button type="button" variant="secondary" size="sm" className="h-9 rounded-full" onClick={() => photoInput.current?.click()}><ImagePlus />{tr("anPhotoChange")}</Button>
                  <Button type="button" variant="dangerOutline" size="sm" className="h-9 rounded-full" onClick={() => setPhoto("")}><Trash2 />{tr("anPhotoRemove")}</Button>
                </div>
              </div>
            ) : (
              <button type="button" disabled={photoBusy} onClick={() => photoInput.current?.click()}
                className="flex w-full items-center gap-3.5 rounded-[16px] border-[1.5px] border-dashed border-[#9fd3bd] bg-[#f3fbf7] px-3 py-3 text-left disabled:opacity-60 dark:border-border dark:bg-surface-secondary">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#d6f0e3] text-[#156b55] dark:bg-primary/15 dark:text-primary">{photoBusy ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImagePlus className="h-7 w-7" />}</span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-bold text-[#13304a] dark:text-accent">{tr("anPhotoAdd")}</span>
                  <span className="block text-[12px] text-[#3a5468] dark:text-accent-subtle">{tr("anPhotoHint")}</span>
                </span>
              </button>
            )}
          </div>
          <div className="flex gap-3">
            <Clock className={pIcon} />
            <div className="min-w-0 flex-1 space-y-1.5">
              <label htmlFor="an-until-p" className={pLabel}>{tr("anShowUntil")}{req}</label>
              <div className="max-w-[230px]">
                <DateField id="an-until-p" value={until} min={tomorrow()} placeholder={tr("anSelectDate")} clearable={false} aria-invalid={errors.until ? true : undefined}
                  onChange={(v) => { setUntil(v); if (errors.until) setErrors((x) => ({ ...x, until: undefined })); }} />
              </div>
              {errors.until ? <FieldError>{errors.until}</FieldError> : null}
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-3 border-t border-[#eef2f1] pt-3.5 dark:border-border">
            <CircleAlert className="h-[22px] w-[22px] shrink-0 text-[#e0661b] dark:text-warning-fg" />
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold text-[#13304a] dark:text-accent">{tr("anImportant")}</span>
              <span className="block text-[12px] text-[#3a5468] dark:text-accent-subtle">{tr("anImportantHint")}</span>
            </span>
            <input type="checkbox" role="switch" className="peer sr-only" checked={important} onChange={(e) => setImportant(e.target.checked)} />
            <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-[#d5e3de] transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-[#156b55] peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-primary dark:bg-border dark:peer-checked:bg-primary" />
          </label>
        </section>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button type="button" disabled={sending} onClick={() => window.history.back()} className="flex min-h-[48px] items-center justify-center gap-2 rounded-full border-[1.5px] border-[#156b55] bg-white px-2 py-1.5 text-[14.5px] font-semibold leading-tight text-[#13304a] disabled:opacity-60 dark:border-primary dark:bg-surface dark:text-accent">
            <X className="h-5 w-5 shrink-0" />{tr("cancel")}
          </button>
          <button type="button" disabled={sending || photoBusy} onClick={() => void send()} className="flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#156b55] px-2 py-1.5 text-[13.5px] font-semibold leading-tight text-white max-[379px]:text-[12.5px] [&>svg]:max-[379px]:h-4 [&>svg]:max-[379px]:w-4 shadow-[0_6px_14px_rgba(21,107,85,0.25)] disabled:opacity-60 dark:bg-primary dark:text-[#04211c]">
            {sending ? <Loader2 className="h-5 w-5 shrink-0 animate-spin" /> : <Send className="h-5 w-5 shrink-0" />}{tr(en ? "anSend" : "anSendShort")}
          </button>
        </div>
      </div>
      <PhoneArtFooter art={annFootD2} plain={annFootPlainD2} base="#087f6a" english={en} className="mt-auto" />
    </div>
  );

  const audienceLabel = (a: Audience) => tr(a === "vet" ? "anVets" : a === "owner" ? "anOwners" : "anEveryone");

  return (
    <div className="animate-in space-y-5 max-sm:space-y-3">
      {isPhone
        ? <AdminHero wide={2} art={admAnnArt} ratio={0.2664} left={0.25} clear={0.64} titleClass="text-[min(3.95vw,17px)]/[1.15]" title={tr("anTitle")} subtitle={tr("d2AnnSub")} />
        : <LeafBanner icon={<Megaphone className="h-9 w-9" strokeWidth={1.8} />} title={tr("anTitle")} subtitle={tr("anSub")} />}
      <div className="grid gap-5 max-sm:gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        {/* Create */}
        {!isPhone && (
        <section className={cn(card, "h-fit p-5 sm:p-6")}>
          <div className="flex items-start gap-3.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#25a882] to-[#156b55] text-white dark:from-primary/30 dark:to-primary/20 dark:text-primary"><Megaphone className="h-6 w-6" /></span>
            <div>
              <h3 className="text-lg font-semibold text-[#13304a] dark:text-accent">{tr("anCreate")}</h3>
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
        <PhoneDetailPage bare open={isPhone && formOpen} title={tr("d2CreateAnn")} backLabel={tr("goBack")} onClose={() => { clear(); setFormOpen(false); }}>
          {phoneForm}
        </PhoneDetailPage>

        {/* Published (phones: SathSuwā Pet Health Announcements design — pill tabs, then cards). Desktop: the
            design's Announcement Overview tiles above the list (no view counts — they aren't recorded). */}
        <div className={isPhone ? "min-w-0" : "min-w-0 space-y-4"}>
        {!isPhone && (
          <div className="grid grid-cols-3 gap-3">
            <AdminStatCard tint="mint" icon={Megaphone} value={announcements ? counts.all : "–"} label={tr("d2TotalAnn")} onClick={() => setTab("all")} />
            <AdminStatCard tint="blue" icon={CircleDot} value={announcements ? counts.active : "–"} label={tr("anActive")} onClick={() => setTab("active")} />
            <AdminStatCard tint="sun" icon={Clock} value={announcements ? counts.expired : "–"} label={tr("anExpired")} onClick={() => setTab("expired")} />
          </div>
        )}
        <section className={isPhone ? "space-y-3" : cn(card, "p-5 sm:p-6")}>
          {isPhone ? (
            <>
              {/* "SathSuwā Announcements Dashboard.png": status pills, search + Filter (audience), Add Announcement. */}
              <PhonePillTabs<"all" | "active" | "expired">
                solid
                value={tab}
                onChange={setTab}
                tabs={[
                  { key: "all", label: tr("anAll"), icon: LayoutGrid, count: counts.all },
                  { key: "active", label: tr("anActive"), icon: CircleDot, tone: "text-[#22a06b]", count: counts.active },
                  { key: "expired", label: tr("anExpired"), icon: Clock, tone: "text-[#f59e0b]", count: counts.expired },
                ]}
              />
              <PhoneSearch value={query} onChange={setQuery} placeholder={tr("d2SearchAnn")}>
                <AdminFilterMenu
                  label={tr("d2Filter")}
                  active={aud !== "any"}
                  groups={[{ label: tr("anWho"), value: aud, onChange: (k) => setAud(k as "any" | Audience), options: [{ key: "any", label: tr("anAll") }, { key: "all", label: tr("anEveryone") }, { key: "owner", label: tr("anOwners") }, { key: "vet", label: tr("anVets") }] }]}
                />
                <button type="button" onClick={startNew} aria-label={tr("d2AddAnn")} title={tr("d2AddAnn")} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#156b55] text-white shadow-[0_4px_10px_rgba(21,107,85,0.28)] dark:bg-primary"><Plus className="h-5 w-5" /></button>
              </PhoneSearch>
            </>
          ) : (
          <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-xl font-semibold text-[#13304a] dark:text-accent">{tr("anPublished")}</h3>
              <p className="text-[13px] text-accent-subtle">{tr("anPublishedSub")}</p>
            </div>
            <Button className="h-11 rounded-full px-5" onClick={startNew}><Plus />{tr("anNew")}</Button>
          </div>

          <div className="mt-4 flex flex-wrap gap-2 max-sm:flex-nowrap max-sm:gap-1.5" role="tablist">
            {(["all", "active", "expired"] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={cn("inline-flex h-10 min-w-[92px] items-center justify-center gap-2 rounded-xl border px-4 text-[14px] font-medium transition-colors max-sm:h-8 max-sm:min-w-0 max-sm:flex-1 max-sm:rounded-full max-sm:px-2 max-sm:text-[13px]",
                  tab === k ? "border-transparent bg-[#156b55] text-white dark:bg-primary" : "border-[#dfece7] bg-surface text-[#13304a] hover:bg-surface-secondary dark:border-border dark:text-accent")}>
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
                    { icon: Trash2, label: tr("delete"), onSelect: () => void remove(a), danger: true },
                  ]} />
                );
                if (isPhone) {
                  // Card (design): picture | status pill, title, message, date | audience; ⋮ on the right.
                  return (
                    <li key={a.id} className={cn(AD_CARD, "flex gap-3 p-3 pr-1.5")}>
                      <img src={a.photo || annPic(a.id)} alt="" className="h-[96px] w-[96px] shrink-0 rounded-[16px] object-cover" />
                      <div className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1">{pill("!px-2.5 !py-0.5 !text-[11.5px] !font-semibold")}{a.severity === "warning" ? <span className="inline-flex items-center rounded-full bg-[#fdeee3] px-2 py-0.5 text-[11.5px] font-semibold text-[#c2410c] dark:bg-warning/15 dark:text-warning-fg">{tr("anImportantShort")}</span> : null}</span>
                        <p className={cn("mt-1 line-clamp-2 text-[14.5px] font-bold leading-snug", AD_NAVY)}>{annHeading(a)}</p>
                        {annRepeats(a) ? null : <p className={cn("line-clamp-2 text-[12.5px] leading-snug", AD_SUB)}>{a.body}</p>}
                        <p className={cn("mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px]", AD_SUB)}>
                          <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5 text-[#156b55] dark:text-primary" />{fmt(a.publishedAt)}</span>
                          <span aria-hidden="true" className="h-3 w-px bg-border" />
                          <span className="inline-flex min-w-0 items-center gap-1"><Users className="h-3.5 w-3.5 shrink-0 text-[#156b55] dark:text-primary" /><span className="min-w-0">{audienceLabel(a.audience)}</span></span>
                        </p>
                      </div>
                      <span className="-ml-1 self-start [&_button]:h-8 [&_button]:w-7 [&_button]:border-0 [&_button]:bg-transparent [&_button]:shadow-none">{menu}</span>
                    </li>
                  );
                }
                return (
                  <li key={a.id} className="flex items-start gap-3.5 rounded-xl border border-[#e3efea] px-4 py-3.5 dark:border-border">
                    <img src={a.photo || annPic(a.id)} alt="" className="h-16 w-16 shrink-0 rounded-[14px] object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold text-[#13304a] dark:text-accent">{annHeading(a)}</p>
                      {annRepeats(a) ? null : <p className="truncate text-[13px] text-accent-muted">{a.body}</p>}
                      <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-accent-subtle">
                        <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />{fmt(a.publishedAt)}</span>
                        <span className="rounded-full bg-[#eef4f1] px-2.5 py-0.5 text-[#13304a] dark:bg-surface-secondary dark:text-accent-muted">{audienceLabel(a.audience)}</span>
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
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 max-sm:mt-0 max-sm:px-1">
              <p className="flex items-center gap-2 text-[13px] text-accent-subtle"><Info className="h-4 w-4 shrink-0 text-[#156b55] sm:hidden dark:text-primary" />{fill(tr("anShowing"), { from: String((current - 1) * PAGE_SIZE + 1), to: String((current - 1) * PAGE_SIZE + rows.length), n: String(shown.length) })}</p>
              {pages > 1 && (
                <nav className="flex items-center gap-1.5" aria-label={tr("anPublished")}>
                  <button type="button" aria-label={tr("shPrevPage")} disabled={current === 1} onClick={() => setPage(current - 1)} className="flex h-10 w-10 items-center justify-center rounded-full border border-border text-accent disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
                  <span className="px-2 text-sm tabular-nums text-accent">{current} / {pages}</span>
                  <button type="button" aria-label={tr("shNextPage")} disabled={current === pages} onClick={() => setPage(current + 1)} className="flex h-10 w-10 items-center justify-center rounded-full border border-border text-accent disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
                </nav>
              )}
            </div>
          )}
          {isPhone && (
            <AdminNoteCard icon={<span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#156b55] shadow-sm dark:bg-surface dark:text-primary"><Megaphone className="h-6 w-6" /></span>} title={tr("d2AnnNote")} sub={tr("d2AnnNoteSub")} />
          )}
        </section>
        </div>
      </div>
    </div>
  );
}
