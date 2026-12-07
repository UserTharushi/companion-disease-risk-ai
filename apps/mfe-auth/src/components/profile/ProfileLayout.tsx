import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { HeroCard } from "../ui/phone-art-hero";
import { Camera, Check, ChevronRight, Clock, Heart, Loader2, Lock, LogOut, Mail, MapPin, Moon, PawPrint, Pencil, Phone, ShieldCheck, Sun, Upload, User, X, type LucideIcon, LifeBuoy } from "lucide-react";
import { useThemeStore } from "../../lib/theme";
import profileHeroArt from "../../assets/images/profile-hero-nn.webp";
import { useIsPhone } from "../../lib/use-phone";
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
import { passwordProblem } from "../../lib/validation";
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

/** Opens the profile edit card on phones (the summary's pencil and camera send it). */
const PROFILE_EDIT_EVENT = "sathsuwa:profile-edit";
export function openProfileEdit(photo = false) {
  window.dispatchEvent(new CustomEvent(PROFILE_EDIT_EVENT, { detail: { photo } }));
}

export function ProfileSummaryCard({ name, photoUrl, roleLabel, roleIcon: RoleIcon, stats, email, phone, lastLoginAt, onSignOut, onHelp, underHeader, children, phoneHero, heroLine, address, appearance }: {
  name: string;
  photoUrl?: string;
  roleLabel: string;
  roleIcon: LucideIcon;
  /** Exactly three: [value, label]. */
  stats: Array<[number, string]>;
  /** Phones: an icon and a tap target for each stat. */
  statIcons?: LucideIcon[];
  statActions?: Array<(() => void) | undefined>;
  /** Phones: the short line under the role chip ("Happy pets, healthier lives"). */
  tagline?: string;
  /** Phones: the closing card ("Your pet's health matters"). */
  footer?: { title: string; text: string };
  email?: string;
  phone?: string;
  lastLoginAt?: string;
  /** Phones: the "Log Out" button at the end (the More sheet also signs out). */
  onSignOut?: () => void;
  /** Owner phones: a Help & support row (the owner's help requests page). */
  onHelp?: () => void;
  /** Phones: the page's header floats over the hero (`AppShell tintHeader`), as on the other owner pages. */
  underHeader?: boolean;
  children?: ReactNode;
  /** Phones: a role's own hero art (admin, "SathSuwā Pet Profile Dashboard.png") and where its words stop. */
  phoneHero?: { art: string; clear: number; ratio?: number; card?: boolean; admin?: boolean };
  /** Phones: one line under the role chip in that hero. */
  heroLine?: string;
  /** Phones: an address row in Contact information. */
  address?: string;
  /** Phones: an Appearance (theme) row in the settings card. */
  appearance?: boolean;
}) {
  const { tr, locale, language } = useTr();
  const isPhone = useIsPhone();
  const [changing, setChanging] = useState(false);
  const contact: Array<[LucideIcon, string, string]> = [
    [Mail, tr("pfEmail"), email ?? ""],
    [Phone, tr("pfPhone"), formatPhone(phone)],
    [Clock, tr("pfLastLogin"), formatLogin(lastLoginAt, locale, language)],
  ];
  const initial = (name.trim().replace(/^dr\.?\s+/i, "")[0] || "?").toUpperCase();
  const theme = useThemeStore((st) => st.theme);
  const setTheme = useThemeStore((st) => st.setTheme);
  const darkNow = theme === "dark" || (theme === "system" && typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  if (isPhone) {
    const soft = "rounded-[22px] bg-surface shadow-[0_6px_20px_rgba(14,59,67,0.06)] dark:border dark:border-border";
    return (
      <div className="space-y-3.5">
        {/* "SathSuwā Pet Profile Dashboard mn.png": full-width mint hero — large photo with a camera button, name,
            role chip — with the design's dog and cat on the right. On phones the page holds only the profile itself
            (owner asked: no stat cards), then contact, security and Log out. */}
        {/* The design's own hero, cut whole from the PNG (dog and cat on the right, soft mint on the left), drawn
            full width at its own shape; the photo, name and role sit on its left, stopping before the dog (59%). */}
        {phoneHero?.card ? (
          /* "SathSuwā Veterinarian Dashboard.png" card: photo with the camera button, name and role on the left. */
          <HeroCard
            admin={phoneHero.admin}
            stroke={false}
            lead={(
              <span className="relative mb-1.5 inline-block w-fit">
                <Avatar className="h-14 w-14 bg-surface ring-[3px] ring-white shadow-[0_4px_12px_rgba(14,59,67,0.14)] dark:ring-surface">
                  {photoUrl ? <AvatarImage src={photoUrl} alt={name} className="object-cover" /> : null}
                  <AvatarFallback className="bg-[#e6f4ee] text-xl font-semibold text-[#156b55]">{initial}</AvatarFallback>
                </Avatar>
                <button type="button" onClick={() => openProfileEdit(true)} aria-label={tr("phPfChangePhoto")} className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#156b55] text-white dark:border-surface">
                  <Camera className="h-3 w-3" />
                </button>
              </span>
            )}
            title={name}
            subtitle={<span className="inline-flex max-w-full items-center gap-1 rounded-full bg-white px-2 py-[2px] font-medium text-[#156b55] shadow-[0_2px_8px_rgba(14,59,67,0.08)] dark:bg-surface dark:text-primary"><RoleIcon className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0 truncate">{roleLabel}</span></span>}
          />
        ) : (
        <section className={cn("relative isolate -mx-4", underHeader ? "-mt-20" : "-mt-4")}>
          <img src={phoneHero?.art ?? profileHeroArt} alt="" aria-hidden="true" className="block h-auto w-full select-none dark:opacity-60" />
          <div className="absolute inset-x-0 bottom-[6%] top-[27%] flex items-center gap-3 pl-4" style={{ paddingRight: `${((1 - (phoneHero?.clear ?? 0.59)) * 100).toFixed(1)}%` }}>
            <span className="relative shrink-0">
              <Avatar className="h-[min(23vw,96px)] w-[min(23vw,96px)] bg-surface ring-4 ring-white shadow-[0_6px_16px_rgba(14,59,67,0.14)] dark:ring-surface">
                {photoUrl ? <AvatarImage src={photoUrl} alt={name} className="object-cover" /> : null}
                <AvatarFallback className="bg-[#e6f4ee] text-3xl font-semibold text-[#156b55]">{initial}</AvatarFallback>
              </Avatar>
              <button type="button" onClick={() => openProfileEdit(true)} aria-label={tr("phPfChangePhoto")} className="absolute -bottom-0.5 -right-0.5 flex h-8 w-8 items-center justify-center rounded-full border-[3px] border-white bg-[#156b55] text-white dark:border-surface">
                <Camera className="h-3.5 w-3.5" />
              </button>
            </span>
            <div className="min-w-0 flex-1">
              <p className={cn("line-clamp-3 font-bold leading-tight text-[#13304a] [overflow-wrap:anywhere] dark:text-accent", language === "en" ? "text-[min(4.4vw,18px)]" : "text-[min(3.8vw,15px)]")}>{name}</p>
              <span className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[12px] font-medium text-[#156b55] shadow-[0_2px_8px_rgba(14,59,67,0.08)] dark:bg-surface dark:text-primary">
                <RoleIcon className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0 truncate">{roleLabel}</span>
              </span>
              {heroLine ? <p className="mt-1.5 line-clamp-2 text-[11.5px]/[1.35] text-[#3a5468] dark:text-accent-subtle">{heroLine}</p> : null}
            </div>
          </div>
        </section>
        )}

        {/* Contact Information with an Edit pill (opens the edit form below). */}
        <section className={cn(soft, "px-4 pb-2 pt-3.5")}>
          <div className="flex items-center gap-3">
            <User className="h-6 w-6 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.8} />
            <h3 className="min-w-0 flex-1 text-[16px] font-semibold text-[#13304a] dark:text-accent">{tr("mnContactInfo")}</h3>
            <button type="button" onClick={() => openProfileEdit()} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#e3f5ec] px-3.5 text-[13.5px] font-semibold text-[#156b55] dark:bg-primary/15 dark:text-primary">
              <Pencil className="h-4 w-4" />{tr("mnEdit")}
            </button>
          </div>
          <dl className="mt-1">
            {[...contact.slice(0, 2), ...(address !== undefined ? [[MapPin, tr("address"), address] as [LucideIcon, string, string]] : [])].map(([Icon, label, value]) => (
              <div key={label} className="flex items-center gap-3 py-2.5">
                <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.8} />
                <dt className="sr-only">{label}</dt>
                <dd className={cn("min-w-0 break-words text-[14px]", value ? "text-[#13304a] dark:text-accent" : "italic text-accent-faint")}>{value || tr("pfNotGiven")}</dd>
              </div>
            ))}
          </dl>
        </section>

        {children}

        {/* Password & security, then notifications (the push switch) in one card. */}
        <section className={cn(soft, "overflow-hidden")}>
          <button type="button" onClick={() => setChanging(true)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e3f5ec] text-[#156b55] dark:bg-primary/15 dark:text-primary"><ShieldCheck className="h-6 w-6" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-[#13304a] dark:text-accent">{tr("mnSecurity")}</span>
              <span className="block text-[12px] text-[#3a5468] dark:text-accent-subtle">{tr("mnSecuritySub")}</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#13304a] dark:text-accent-faint" />
          </button>
          <div className="mx-4 border-t border-[#e6ecea] dark:border-border" />
          <PushToggle className="rounded-none border-0 px-4 py-3.5 [&_p:first-child]:text-[15px] [&_p:last-child]:text-[12px]" />
          {appearance ? (
            <>
              <div className="mx-4 border-t border-[#e6ecea] dark:border-border" />
              <button type="button" onClick={() => setTheme(darkNow ? "light" : "dark")} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e3f5ec] text-[#156b55] dark:bg-primary/15 dark:text-primary">{darkNow ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-[#13304a] dark:text-accent">{tr("d2Appearance")}</span>
                  <span className="block text-[12px] text-[#3a5468] dark:text-accent-subtle">{tr("d2AppearanceSub")}</span>
                </span>
                <span className="shrink-0 rounded-full bg-[#e3f5ec] px-2.5 py-1 text-[12px] font-semibold text-[#156b55] dark:bg-primary/15 dark:text-primary">{tr(darkNow ? "dark" : "light")}</span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#13304a] dark:text-accent-faint" />
              </button>
            </>
          ) : null}
          {onHelp ? (
            <>
              <div className="mx-4 border-t border-[#e6ecea] dark:border-border" />
              <button type="button" onClick={onHelp} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e3f5ec] text-[#156b55] dark:bg-primary/15 dark:text-primary"><LifeBuoy className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-[#13304a] dark:text-accent">{tr("k2HelpTitle")}</span>
                  <span className="block text-[12px] text-[#3a5468] dark:text-accent-subtle">{tr("k2HelpRowSub")}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#13304a] dark:text-accent-faint" />
              </button>
            </>
          ) : null}
        </section>

        {onSignOut ? (
          <button type="button" onClick={onSignOut} className="flex h-12 w-full items-center justify-center gap-2.5 rounded-full border-[1.5px] border-[#156b55] bg-surface text-[15px] font-semibold text-[#156b55] active:scale-[0.99] dark:border-primary dark:text-primary">
            <LogOut className="h-5 w-5" />{tr("mnLogOut")}
          </button>
        ) : null}
        <ChangePasswordDialog open={changing} onClose={() => setChanging(false)} />
      </div>
    );
  }
  return (
    <section className={cn(card, "h-fit overflow-hidden")}>
      <div className="relative h-[104px] bg-gradient-to-br from-[#3aa892] via-[#156b55] to-[#156b55] dark:from-primary/40 dark:via-primary/30 dark:to-primary/20">
        <PawPrint aria-hidden="true" className="absolute left-10 top-9 h-6 w-6 -rotate-12 fill-current text-white/15" />
        <Heart aria-hidden="true" className="absolute right-24 top-11 h-5 w-5 text-white/25" />
        <PawPrint aria-hidden="true" className="absolute right-12 top-5 h-7 w-7 rotate-12 fill-current text-white/15" />
      </div>
      <div className="relative -mt-14 px-5 pb-5">
        <div className="flex justify-center">
          <Avatar className="h-28 w-28 bg-surface ring-4 ring-surface shadow-sm">
            {photoUrl ? <AvatarImage src={photoUrl} alt={name} className="object-cover" /> : null}
            <AvatarFallback className="bg-[#e6f4ee] text-4xl font-semibold text-[#156b55] dark:bg-primary/15 dark:text-primary">{(name.trim().replace(/^dr\.?\s+/i, "")[0] || "?").toUpperCase()}</AvatarFallback>
          </Avatar>
        </div>
        <div className="mt-2 text-center">
          <p className="break-words text-xl font-bold text-[#13304a] dark:text-accent">{name}</p>
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#e6f4ee] px-3.5 py-1.5 text-[13px] font-medium text-[#156b55] dark:bg-primary/15 dark:text-primary">
            <RoleIcon className="h-4 w-4" />{roleLabel}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-3 divide-x divide-[#e3efea] rounded-2xl bg-[#f3f9f7] py-4 text-center dark:divide-border dark:bg-surface-secondary">
          {stats.map(([value, label]) => (
            <div key={label} className="min-w-0 px-1">
              <p className="text-xl font-bold tabular-nums text-[#13304a] dark:text-accent">{value}</p>
              <p className="truncate text-xs text-accent-subtle">{label}</p>
            </div>
          ))}
        </div>

        <dl className="mt-4 divide-y divide-[#e3efea] dark:divide-border">
          {contact.map(([Icon, label, value]) => (
            <div key={label} className="flex items-center gap-3.5 py-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f3f9f7] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Icon className="h-[18px] w-[18px]" /></span>
              <div className="min-w-0">
                <dt className="text-[13px] font-semibold text-[#13304a] dark:text-accent">{label}</dt>
                <dd className={cn("break-words text-[14px]", value ? "text-[#156b55] dark:text-primary" : "italic text-accent-faint")}>{value || tr("pfNotGiven")}</dd>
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
  const isPhone = useIsPhone();
  const [open, setOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const onEdit = (e: Event) => {
      setOpen(true);
      if ((e as CustomEvent<{ photo?: boolean }>).detail?.photo) setPhotoOpen(true);
      window.setTimeout(() => ref.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    };
    window.addEventListener(PROFILE_EDIT_EVENT, onEdit);
    return () => window.removeEventListener(PROFILE_EDIT_EVENT, onEdit);
  }, []);
  // Phones show the summary first; this card opens from its pencil, camera or contact rows.
  if (isPhone && !open) {
    return <PhotoRow {...photo} hidden open={photoOpen} onOpenChange={setPhotoOpen} />;
  }
  return (
    <section ref={ref} className={cn(card, "scroll-mt-20 p-5 sm:p-6 max-sm:p-4")}>
      <div className="flex items-start gap-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><PawPrint className="h-5 w-5 fill-current" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-semibold text-[#13304a] dark:text-accent max-sm:text-[16px]">{tr("pfDetails")}</h3>
          <p className="text-[13px] text-accent-subtle max-sm:text-xs">{tr("pfDetailsSub")}</p>
        </div>
        {isPhone ? (
          <button type="button" onClick={() => setOpen(false)} aria-label={tr("phPfClose")} className="-mr-1 -mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-accent-subtle hover:bg-surface-secondary"><X className="h-5 w-5" /></button>
        ) : null}
      </div>
      {loading ? (
        <div className="mt-6 flex items-center gap-2 text-sm text-accent-subtle"><Loader2 className="h-4 w-4 animate-spin" />{tr("loadingProfile")}</div>
      ) : null}
      <div className="mt-6 grid gap-x-6 gap-y-5 sm:grid-cols-2">{children}</div>
      <PhotoRow {...photo} open={photoOpen} onOpenChange={setPhotoOpen} />
      <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <Button variant="secondary" className="h-11 rounded-full px-10" disabled={saving} onClick={() => { onCancel(); if (isPhone) setOpen(false); }}>{tr("cancel")}</Button>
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
      <Label htmlFor={id} className="text-[14px] font-medium text-[#13304a] dark:text-accent">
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
      <Label htmlFor="pf-bio" className="text-[14px] font-medium text-[#13304a] dark:text-accent">{tr("pfBio")}</Label>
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

function PhotoRow({ name, value, onChange, onClear, open: openProp, onOpenChange, hidden }: {
  name: string; value?: string; onChange: (dataUrl: string) => void; onClear: () => void;
  open?: boolean; onOpenChange?: (open: boolean) => void;
  /** Only the upload dialog (phones, while the edit card is closed). */
  hidden?: boolean;
}) {
  const { tr } = useTr();
  const [ownOpen, setOwnOpen] = useState(false);
  const open = openProp ?? ownOpen;
  const setOpen = onOpenChange ?? setOwnOpen;
  const dialog = (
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
  );
  if (hidden) return dialog;
  return (
    <div className="mt-2">
      <div className="flex items-start gap-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><PawPrint className="h-5 w-5 fill-current" /></span>
        <div>
          <p className="text-[15px] font-medium text-[#13304a] dark:text-accent">{tr("pfPhoto")}</p>
          <p className="text-xs text-accent-subtle">{tr("pfPhotoSub")}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <span className="relative">
          <Avatar className="h-20 w-20 bg-surface">
            {value ? <AvatarImage src={value} alt={name} className="object-cover" /> : null}
            <AvatarFallback className="bg-[#eef6f3] text-2xl text-[#156b55] dark:bg-primary/15 dark:text-primary">{(name.trim()[0] || "?").toUpperCase()}</AvatarFallback>
          </Avatar>
          <button type="button" onClick={() => setOpen(true)} aria-label={tr("pfUpload")} className="absolute -bottom-1 -right-1 flex h-9 w-9 items-center justify-center rounded-full border-2 border-surface bg-[#156b55] text-white hover:bg-[#0f5545] dark:bg-primary">
            <Camera className="h-4 w-4" />
          </button>
        </span>
        <Button className="h-10 rounded-full px-5" onClick={() => setOpen(true)}><Upload />{tr("pfUpload")}</Button>
        <Button variant="dangerOutline" className="h-10 rounded-full px-5" disabled={!value} onClick={onClear}><X />{tr("pfRemove")}</Button>
      </div>
      {dialog}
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
    const weak = passwordProblem(next);
    if (weak) return setError(tr(weak));
    if (next === current) return setError(tr("errPasswordSame"));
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
      const code = (err as { code?: string })?.code;
      setError(code === "wrong_current_password" ? tr("errWrongCurrentPassword") : code === "password_weak" ? tr("errPasswordRules") : code === "password_same" ? tr("errPasswordSame") : err instanceof Error ? err.message : tr("actionFailed"));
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
