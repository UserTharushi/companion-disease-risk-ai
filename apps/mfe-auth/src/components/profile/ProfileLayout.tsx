import { useState, type ReactElement, type ReactNode } from "react";
import { Camera, Check, Clock, Heart, Loader2, Lock, Mail, PawPrint, Phone, Upload, X, type LucideIcon } from "lucide-react";
import { cn } from "../../lib/utils";
import { toast } from "../../lib/use-toast";
import { t, useLanguageStore } from "../../lib/language";
import { changePassword } from "../../lib/auth-api";
import { getAccessToken } from "../../lib/session";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { FieldError } from "../ui/field";
import { Dropzone } from "../ui/dropzone";
import { formatPhone } from "../ui/phone-field";
import { PushToggle } from "../PushControls";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";

/**
 * The one profile layout for every role (per `../SathSuwā Administrator
 * Profile Dashboard.png`): a summary card on the left (cover, avatar, role
 * chip, three stats, contact, last login, change password) and an editable
 * "Profile details" card on the right with the photo row and Cancel / Save.
 */

function useTr() {
  const language = useLanguageStore((s) => s.language);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  return { language, locale, tr: (key: string) => t(language, key) };
}

export const BIO_MAX = 500;
export const PROFILE_FIELD = "h-11 w-full rounded-xl border border-[#dfece7] bg-surface px-4 text-[14px] text-accent outline-none transition placeholder:text-accent-faint focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 disabled:cursor-not-allowed disabled:bg-surface-secondary disabled:text-accent-muted aria-[invalid=true]:border-danger dark:border-border";

const card = "rounded-[20px] border border-[#e3efea] bg-surface shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border";

/** "27 Sep 2026 • 09:24 AM" */
function formatLogin(iso: string | undefined, locale: string, language: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const date = d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  const time = d.toLocaleTimeString(language === "en" ? "en-US" : locale, { hour: "2-digit", minute: "2-digit", hour12: true });
  return `${date} • ${time}`;
}

export function ProfileSummaryCard({ name, photoUrl, roleLabel, roleIcon: RoleIcon, stats, email, phone, lastLoginAt, children }: {
  name: string;
  photoUrl?: string;
  roleLabel: string;
  roleIcon: LucideIcon;
  /** Exactly three: [value, label]. */
  stats: Array<[number, string]>;
  email?: string;
  phone?: string;
  lastLoginAt?: string;
  children?: ReactNode;
}) {
  const { tr, locale, language } = useTr();
  const [changing, setChanging] = useState(false);
  const contact: Array<[LucideIcon, string, string]> = [
    [Mail, tr("pfEmail"), email ?? ""],
    [Phone, tr("pfPhone"), formatPhone(phone)],
    [Clock, tr("pfLastLogin"), formatLogin(lastLoginAt, locale, language)],
  ];
  return (
    <section className={cn(card, "h-fit overflow-hidden")}>
      <div className="relative h-[104px] bg-gradient-to-br from-[#3aa892] via-[#1d8a76] to-[#11665a] dark:from-primary/40 dark:via-primary/30 dark:to-primary/20">
        <PawPrint aria-hidden="true" className="absolute left-10 top-9 h-6 w-6 -rotate-12 fill-current text-white/15" />
        <Heart aria-hidden="true" className="absolute right-24 top-11 h-5 w-5 text-white/25" />
        <PawPrint aria-hidden="true" className="absolute right-12 top-5 h-7 w-7 rotate-12 fill-current text-white/15" />
      </div>
      <div className="relative -mt-14 px-5 pb-5">
        <div className="flex justify-center">
          <Avatar className="h-28 w-28 bg-surface ring-4 ring-surface shadow-sm">
            {photoUrl ? <AvatarImage src={photoUrl} alt={name} className="object-cover" /> : null}
            <AvatarFallback className="bg-[#e6f4ee] text-4xl font-semibold text-[#1b6f5e] dark:bg-primary/15 dark:text-primary">{(name.trim().replace(/^dr\.?\s+/i, "")[0] || "?").toUpperCase()}</AvatarFallback>
          </Avatar>
        </div>
        <div className="mt-2 text-center">
          <p className="break-words text-xl font-bold text-[#0e3b43] dark:text-accent">{name}</p>
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#e6f4ee] px-3.5 py-1.5 text-[13px] font-medium text-[#1b6f5e] dark:bg-primary/15 dark:text-primary">
            <RoleIcon className="h-4 w-4" />{roleLabel}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-3 divide-x divide-[#e3efea] rounded-2xl bg-[#f3f9f7] py-4 text-center dark:divide-border dark:bg-surface-secondary">
          {stats.map(([value, label]) => (
            <div key={label} className="min-w-0 px-1">
              <p className="text-xl font-bold tabular-nums text-[#0e3b43] dark:text-accent">{value}</p>
              <p className="truncate text-xs text-accent-subtle">{label}</p>
            </div>
          ))}
        </div>

        <dl className="mt-4 divide-y divide-[#e3efea] dark:divide-border">
          {contact.map(([Icon, label, value]) => (
            <div key={label} className="flex items-center gap-3.5 py-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f3f9f7] text-[#1b6f5e] dark:bg-primary/15 dark:text-primary"><Icon className="h-[18px] w-[18px]" /></span>
              <div className="min-w-0">
                <dt className="text-[13px] font-semibold text-[#0e3b43] dark:text-accent">{label}</dt>
                <dd className={cn("break-words text-[14px]", value ? "text-[#1b6f5e] dark:text-primary" : "italic text-accent-faint")}>{value || tr("pfNotGiven")}</dd>
              </div>
            </div>
          ))}
        </dl>
        {children}
        <PushToggle className="mt-2" />
        <Button variant="secondary" className="mt-3 h-11 w-full rounded-full" onClick={() => setChanging(true)}><Lock />{tr("pfChangePassword")}</Button>
      </div>
      <ChangePasswordDialog open={changing} onClose={() => setChanging(false)} />
    </section>
  );
}

/** Right-hand card: heading, the role's fields, photo row, Cancel / Save. */
export function ProfileDetailsCard({ children, photo, onCancel, onSave, saving, loading }: {
  children: ReactNode;
  photo: { name: string; value?: string; onChange: (dataUrl: string) => void; onClear: () => void };
  onCancel: () => void;
  onSave: () => void;
  saving?: boolean;
  loading?: boolean;
}) {
  const { tr } = useTr();
  return (
    <section className={cn(card, "p-5 sm:p-6")}>
      <div className="flex items-start gap-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#1b6f5e] dark:bg-primary/15 dark:text-primary"><PawPrint className="h-5 w-5 fill-current" /></span>
        <div>
          <h3 className="text-lg font-semibold text-[#0e3b43] dark:text-accent">{tr("pfDetails")}</h3>
          <p className="text-[13px] text-accent-subtle">{tr("pfDetailsSub")}</p>
        </div>
      </div>
      {loading ? (
        <div className="mt-6 flex items-center gap-2 text-sm text-accent-subtle"><Loader2 className="h-4 w-4 animate-spin" />{tr("loadingProfile")}</div>
      ) : null}
      <div className="mt-6 grid gap-x-6 gap-y-5 sm:grid-cols-2">{children}</div>
      <PhotoRow {...photo} />
      <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <Button variant="secondary" className="h-11 rounded-full px-10" disabled={saving} onClick={onCancel}>{tr("cancel")}</Button>
        <Button className="h-11 rounded-full px-6" disabled={saving || loading} onClick={onSave}>
          {saving ? <Loader2 className="animate-spin" /> : <Check />}{tr("pfSave")}
        </Button>
      </div>
    </section>
  );
}

/** A labelled field; `icon` puts a leading icon inside the input. */
export function ProfileField({ id, label, required, icon: Icon, error, className, children }: {
  id: string;
  label: string;
  required?: boolean;
  icon?: LucideIcon;
  error?: string | null;
  className?: string;
  children: ReactElement;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className="text-[14px] font-medium text-[#0e3b43] dark:text-accent">
        {label}{required ? <span className="ml-0.5 text-danger" aria-hidden="true">*</span> : null}
      </Label>
      <div className={cn("relative", Icon && "[&_input]:pl-11")}>
        {Icon ? <Icon className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-accent-faint" strokeWidth={1.7} aria-hidden="true" /> : null}
        {children}
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
    </div>
  );
}

/** Bio textarea with the "0/500" counter. */
export function BioField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { tr } = useTr();
  return (
    <div className="space-y-1.5 sm:col-span-2">
      <Label htmlFor="pf-bio" className="text-[14px] font-medium text-[#0e3b43] dark:text-accent">{tr("pfBio")}</Label>
      <textarea
        id="pf-bio"
        rows={3}
        maxLength={BIO_MAX}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={tr("pfBioPh")}
        className="w-full rounded-xl border border-[#dfece7] bg-surface px-4 py-3 text-[14px] text-accent outline-none transition placeholder:text-accent-faint focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 dark:border-border"
      />
      <p className="text-right text-xs tabular-nums text-accent-faint">{value.length}/{BIO_MAX}</p>
    </div>
  );
}

function PhotoRow({ name, value, onChange, onClear }: { name: string; value?: string; onChange: (dataUrl: string) => void; onClear: () => void }) {
  const { tr } = useTr();
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2">
      <div className="flex items-start gap-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#1b6f5e] dark:bg-primary/15 dark:text-primary"><PawPrint className="h-5 w-5 fill-current" /></span>
        <div>
          <p className="text-[15px] font-medium text-[#0e3b43] dark:text-accent">{tr("pfPhoto")}</p>
          <p className="text-xs text-accent-subtle">{tr("pfPhotoSub")}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <span className="relative">
          <Avatar className="h-20 w-20 bg-surface">
            {value ? <AvatarImage src={value} alt={name} className="object-cover" /> : null}
            <AvatarFallback className="bg-[#eef6f3] text-2xl text-[#1b6f5e] dark:bg-primary/15 dark:text-primary">{(name.trim()[0] || "?").toUpperCase()}</AvatarFallback>
          </Avatar>
          <button type="button" onClick={() => setOpen(true)} aria-label={tr("pfUpload")} className="absolute -bottom-1 -right-1 flex h-9 w-9 items-center justify-center rounded-full border-2 border-surface bg-[#1b6f5e] text-white hover:bg-[#165c4e] dark:bg-primary">
            <Camera className="h-4 w-4" />
          </button>
        </span>
        <Button className="h-10 rounded-full px-5" onClick={() => setOpen(true)}><Upload />{tr("pfUpload")}</Button>
        <Button variant="dangerOutline" className="h-10 rounded-full px-5" disabled={!value} onClick={onClear}><X />{tr("pfRemove")}</Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("pfUpload")}</DialogTitle>
            <DialogDescription>{tr("photoHint")}</DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            <Dropzone avatar cropShape="round" label={tr("profilePhotoChoose")} onChange={(dataUrl) => { onChange(dataUrl); setOpen(false); }} />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function ChangePasswordDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { tr } = useTr();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function close() {
    if (busy) return;
    setCurrent(""); setNext(""); setConfirm(""); setError(null);
    onClose();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!current) return setError(tr("cpErrCurrent"));
    if (next.length < 8) return setError(tr("cpErrShort"));
    if (next !== confirm) return setError(tr("cpErrMatch"));
    const token = getAccessToken();
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      await changePassword(token, current, next);
      toast({ title: tr("cpDone"), variant: "success" });
      setBusy(false);
      setCurrent(""); setNext(""); setConfirm("");
      onClose();
    } catch (err) {
      setError((err as { code?: string })?.code === "wrong_current_password" ? tr("errWrongCurrentPassword") : err instanceof Error ? err.message : tr("actionFailed"));
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary"><Lock className="h-6 w-6" /></div>
          <DialogTitle>{tr("cpTitle")}</DialogTitle>
          <DialogDescription>{tr("cpDesc")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-4">
          <div className="space-y-1.5"><Label htmlFor="cp-current">{tr("cpCurrent")}</Label><Input id="cp-current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="cp-new">{tr("cpNew")}</Label><Input id="cp-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="cp-confirm">{tr("cpConfirm")}</Label><Input id="cp-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></div>
          {error ? <FieldError>{error}</FieldError> : null}
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" disabled={busy} onClick={close}>{tr("cancel")}</Button>
            <Button type="submit" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Lock />}{tr("cpTitle")}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
