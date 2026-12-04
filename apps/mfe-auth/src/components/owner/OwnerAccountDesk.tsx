import { useState, type ReactNode } from "react";
import {
  ArrowRight, Bell, CalendarDays, Clock, Headphones, Lock, LogOut, Mail, MapPin, MessageCircleMore,
  PawPrint, Pencil, Phone, ShieldCheck, UserRound, type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { formatPhone } from "../ui/phone-field";
import { PushToggle } from "../PushControls";
import { ChangePasswordDialog } from "../profile/ProfileLayout";
import { GetHelpDialog } from "../shop/ShopHelp";
import { listOrders, type ShopOrder } from "../../lib/shop-api";
import accountArt from "../../assets/images/account-desk-art.webp";

/**
 * Owner "My Account" on desktop ("SathSuwā Pet Care Account Dashboard.png"): banner, a profile card with the real
 * counts and a section menu, then the chosen section on the right. Profile Information shows the saved details
 * read-only with Edit Profile (which opens the existing form), and the owner's pets with their real latest risk —
 * never the design's "Healthy". Help & Support is the shop help desk (admin Support tickets), the only one the app has.
 */

type Tr = (k: string) => string;
type Section = "profile" | "contact" | "notifications" | "security" | "help";
export type AccountPet = { id: string; name: string; species: string; age: string; weightKg: string; photoUrl?: string; risk?: "low" | "moderate" | "high" };

const NAVY = "text-[#13304a] dark:text-accent";
const SUBT = "text-[#3a5468] dark:text-accent-muted";
const CARD = "rounded-[24px] bg-surface shadow-[0_6px_22px_rgba(14,59,67,0.06)]";
const DISC = "flex shrink-0 items-center justify-center rounded-full bg-[#e3f5ec] text-[#156b55] dark:bg-primary/15 dark:text-primary";

function SolidPawIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className={className}>
      <g fill="currentColor">
        <ellipse cx="24" cy="33" rx="10" ry="8.5" />
        <ellipse cx="11" cy="22" rx="4.4" ry="5.6" /><ellipse cx="19" cy="13" rx="4.4" ry="5.8" />
        <ellipse cx="29" cy="13" rx="4.4" ry="5.8" /><ellipse cx="37" cy="22" rx="4.4" ry="5.6" />
      </g>
    </svg>
  );
}

export function OwnerAccountDesk({
  tr, locale, name, photoUrl, roleLabel, email, phone, dateOfBirth, address, lastLoginAt, stats, editing, editForm,
  onEdit, onCloseEdit, onEditPhoto, onLogout, title, subtitle, details, statIcons, help = true, extra, onOpenHelp,
}: {
  tr: Tr; locale: string; name: string; photoUrl?: string; roleLabel: string;
  email: string; phone: string; dateOfBirth: string; address: string; lastLoginAt?: string;
  /** [value, label, onClick] for Pets / Bookings / Messages. */
  stats: Array<[number, string, () => void]>;
  editing: boolean;
  /** The existing profile form (ProfileDetailsCard), shown while editing. */
  editForm: ReactNode;
  onEdit: () => void; onCloseEdit: () => void; onEditPhoto: () => void; onLogout: () => void;
  /** The vet (and any other role) reuses this page: its own banner words, its own profile fields (label, value)
   *  instead of the owner's date of birth / address, its own stat icons, no shop help desk, and extra cards under
   *  Profile Information (the vet's clinic boarding card). */
  title?: string; subtitle?: string;
  details?: Array<[string, string]>;
  statIcons?: LucideIcon[];
  help?: boolean;
  extra?: ReactNode;
  /** Owner: Help & Support is its own page (every request in one place), so the menu item opens it. */
  onOpenHelp?: () => void;
}) {
  const [section, setSection] = useState<Section>("profile");
  const [changing, setChanging] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  const dob = dateOfBirth ? new Date(`${dateOfBirth}T00:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) : "";
  const lastLogin = lastLoginAt ? new Date(lastLoginAt).toLocaleString(locale, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "";
  const openHelp = () => { listOrders().then(setOrders).catch(() => setOrders([])); setHelpOpen(true); };
  const STAT_ICONS: LucideIcon[] = statIcons ?? [PawPrint, CalendarDays, MessageCircleMore];
  const MENU: Array<[Section, LucideIcon, string]> = [
    ["profile", UserRound, tr("dacProfileInfo")],
    ["contact", Mail, tr("dacContact")],
    ["notifications", Bell, tr("dacNotifications")],
    ["security", ShieldCheck, tr("dacSecurity")],
    ...(help ? [["help", Headphones, tr("dacHelp")] as [Section, LucideIcon, string]] : []),
  ];

  const value = (v: string) => (v ? <span className={cn("text-[16px]", NAVY)}>{v}</span> : <span className="text-[15px] italic text-accent-faint">{tr("pfNotGiven")}</span>);
  const head = (Icon: LucideIcon, title: string, sub: string, action?: ReactNode) => (
    <div className="flex items-center gap-4">
      <span className={cn(DISC, "h-[58px] w-[58px]")}><Icon className="h-7 w-7" strokeWidth={1.8} /></span>
      <div className="min-w-0 flex-1">
        <h2 className={cn("text-[21px] font-bold", NAVY)}>{title}</h2>
        <p className={cn("text-[14.5px]", SUBT)}>{sub}</p>
      </div>
      {action}
    </div>
  );
  const editBtn = (
    <button type="button" onClick={onEdit} className="inline-flex h-12 shrink-0 items-center gap-2 rounded-full border border-[#dfe9e5] bg-surface px-5 text-[15px] font-semibold text-[#13304a] shadow-[0_4px_14px_rgba(14,59,67,0.06)] hover:bg-[#f3faf7] dark:border-border dark:text-accent dark:hover:bg-surface-secondary"><Pencil className="h-[18px] w-[18px] text-[#156b55] dark:text-primary" />{tr("dacEditProfile")}</button>
  );

  return (
    <div className="animate-in space-y-5">
      {/* Banner: paw disc, title and the design's dog and cat inside the card */}
      <section className={cn(CARD, "desk-banner-bg relative isolate overflow-hidden bg-gradient-to-r from-[#eef8f3] via-[#e6f5ee] to-[#dff2e9] dark:from-surface dark:via-surface dark:to-surface-secondary")}>
        <img src={accountArt} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 -z-10 h-full w-auto max-w-[62%] select-none object-contain object-right-bottom dark:opacity-55" />
        <div className="flex min-h-[clamp(128px,10.6vw,164px)] max-w-[52%] items-center gap-6 py-4 pl-6 pr-2">
          <span className={cn(DISC, "h-[100px] w-[100px] bg-[#d6efe4]")}><SolidPawIcon className="h-[52px] w-[52px]" /></span>
          <div className="min-w-0">
            <h1 className={cn("text-[clamp(26px,2.2vw,34px)]/[1.15] font-bold tracking-tight [overflow-wrap:anywhere]", NAVY)}>{title ?? tr("dacTitle")}</h1>
            <p className={cn("mt-1.5 text-[15.5px]/[1.4]", SUBT)}>{subtitle ?? tr("dacSub")}</p>
          </div>
        </div>
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(300px,370px)_minmax(0,1fr)]">
        {/* Profile card + section menu */}
        <section className={cn(CARD, "p-3.5")}>
          <div className="rounded-[20px] bg-gradient-to-b from-[#eef8f3] to-surface px-4 pb-4 pt-5 text-center dark:from-surface-secondary">
            <div className="relative mx-auto h-[150px] w-[150px]">
              <span className="block h-full w-full overflow-hidden rounded-full bg-surface ring-4 ring-white shadow-sm dark:ring-surface">
                {photoUrl ? <img src={photoUrl} alt={name} className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center bg-[#e6f4ee] text-5xl font-semibold text-[#156b55] dark:bg-primary/15 dark:text-primary">{(name.trim()[0] || "?").toUpperCase()}</span>}
              </span>
              <button type="button" onClick={onEditPhoto} aria-label={tr("changePhoto")} className="absolute bottom-2 right-0 flex h-11 w-11 items-center justify-center rounded-full bg-surface text-[#156b55] shadow-md ring-1 ring-[#e3efea] hover:bg-[#f3faf7] dark:text-primary dark:ring-border"><Pencil className="h-5 w-5" /></button>
            </div>
            <p className={cn("mt-3 break-words text-[20px] font-bold", NAVY)}>{name}</p>
            <span className="mt-1.5 inline-flex rounded-full bg-[#e0f3ea] px-4 py-1 text-[14px] font-medium text-[#156b55] dark:bg-primary/15 dark:text-primary">{roleLabel}</span>
          </div>
          <div className="mt-1 grid grid-cols-3 divide-x divide-[#e6efec] rounded-[18px] bg-[#f6fbf9] py-3 text-center dark:divide-border dark:bg-surface-secondary">
            {stats.map(([n, label, go], i) => {
              const Icon = STAT_ICONS[i] ?? PawPrint;
              return (
                <button key={label} type="button" onClick={go} className="flex min-w-0 flex-col items-center gap-0.5 px-1 hover:opacity-80">
                  <Icon className="h-6 w-6 text-[#156b55] dark:text-primary" strokeWidth={1.8} />
                  <span className={cn("text-[18px] font-bold tabular-nums", NAVY)}>{n}</span>
                  <span className={cn("w-full truncate text-[13.5px]", SUBT)}>{label}</span>
                </button>
              );
            })}
          </div>
          <nav aria-label={tr("dacTitle")} className="mt-3 space-y-1">
            {MENU.map(([key, Icon, label]) => {
              const on = section === key && !editing;
              return (
                <button key={key} type="button" aria-current={on ? "page" : undefined} onClick={() => { if (key === "help" && onOpenHelp) { onOpenHelp(); return; } setSection(key); if (editing) onCloseEdit(); }}
                  className={cn("flex w-full items-center gap-3.5 rounded-[14px] px-4 py-3 text-left text-[15.5px] font-medium transition-colors", on ? "bg-[#156b55] text-white dark:bg-primary dark:text-[#04211c]" : "text-[#13304a] hover:bg-[#f0f8f4] dark:text-accent-muted dark:hover:bg-surface-secondary")}>
                  <Icon className="h-5 w-5 shrink-0" strokeWidth={1.8} />{label}
                </button>
              );
            })}
            <div className="mx-4 my-1 h-px bg-[#e6efec] dark:bg-border" />
            <button type="button" onClick={onLogout} className="flex w-full items-center gap-3.5 rounded-[14px] px-4 py-3 text-left text-[15.5px] font-medium text-danger-fg hover:bg-danger-light">
              <LogOut className="h-5 w-5 shrink-0" strokeWidth={1.8} />{tr("dacLogOut")}
            </button>
          </nav>
        </section>

        {/* The chosen section */}
        <div className="min-w-0 space-y-5">
          {editing ? editForm : section === "profile" ? (
            <>
              <section className={cn(CARD, "p-6")}>
                {head(UserRound, tr("dacProfileInfo"), tr("dacProfileInfoSub"), editBtn)}
                {details ? (
                  <dl className="mt-5 grid grid-cols-2 gap-x-8 gap-y-5">
                    {details.map(([label, v]) => (
                      <div key={label} className={cn("min-w-0", v.length > 60 && "col-span-2")}><dt className={cn("text-[14.5px]", SUBT)}>{label}</dt><dd className="mt-1 whitespace-pre-line break-words">{value(v)}</dd></div>
                    ))}
                  </dl>
                ) : (<>
                <dl className="mt-5 grid grid-cols-2 gap-x-8 border-b border-[#e8efec] pb-5 dark:border-border">
                  <div className="space-y-5 border-r border-[#e8efec] pr-8 dark:border-border">
                    <div><dt className={cn("text-[14.5px]", SUBT)}>{tr("dacFullName")}</dt><dd className="mt-1">{value(name)}</dd></div>
                    <div><dt className={cn("text-[14.5px]", SUBT)}>{tr("dacEmail")}</dt><dd className="mt-1 break-all">{value(email)}</dd></div>
                  </div>
                  <div className="space-y-5">
                    <div><dt className={cn("text-[14.5px]", SUBT)}>{tr("dacPhone")}</dt><dd className="mt-1">{value(phone ? formatPhone(phone) : "")}</dd></div>
                    <div><dt className={cn("text-[14.5px]", SUBT)}>{tr("dacDob")}</dt><dd className="mt-1">{value(dob)}</dd></div>
                  </div>
                </dl>
                <div className="mt-4 flex items-center gap-4">
                  <span className={cn(DISC, "h-12 w-12 bg-[#eef6f3] dark:bg-surface-secondary")}><MapPin className="h-5 w-5" /></span>
                  <div className="min-w-0"><p className={cn("text-[14.5px]", SUBT)}>{tr("dacAddress")}</p><p className="mt-0.5">{value(address)}</p></div>
                </div>
                </>)}
              </section>
              {extra}

            </>
          ) : section === "contact" ? (
            <section className={cn(CARD, "p-6")}>
              {head(Mail, tr("dacContact"), tr("dacContactSub"), editBtn)}
              <dl className="mt-5 divide-y divide-[#e8efec] dark:divide-border">
                {([[Mail, tr("dacEmail"), email], [Phone, tr("dacPhone"), phone ? formatPhone(phone) : ""], ...(details ? [] : [[MapPin, tr("dacAddress"), address]])] as Array<[LucideIcon, string, string]>).map(([Icon, label, v]) => (
                  <div key={label} className="flex items-center gap-4 py-4">
                    <span className={cn(DISC, "h-12 w-12 bg-[#eef6f3] dark:bg-surface-secondary")}><Icon className="h-5 w-5" /></span>
                    <div className="min-w-0"><dt className={cn("text-[14.5px]", SUBT)}>{label}</dt><dd className="mt-0.5 break-words">{value(v)}</dd></div>
                  </div>
                ))}
              </dl>
            </section>
          ) : section === "notifications" ? (
            <section className={cn(CARD, "p-6")}>
              {head(Bell, tr("dacNotifications"), tr("dacNotificationsSub"))}
              <PushToggle className="mt-5" />
              <p className={cn("mt-3 text-[14px]/[1.5]", SUBT)}>{tr("dacNotificationsNote")}</p>
            </section>
          ) : section === "security" ? (
            <section className={cn(CARD, "p-6")}>
              {head(ShieldCheck, tr("dacSecurity"), tr("dacSecuritySub"))}
              <div className="mt-5 divide-y divide-[#e8efec] dark:divide-border">
                <div className="flex items-center gap-4 py-4">
                  <span className={cn(DISC, "h-12 w-12 bg-[#eef6f3] dark:bg-surface-secondary")}><Lock className="h-5 w-5" /></span>
                  <p className={cn("min-w-0 flex-1 text-[15.5px] font-medium", NAVY)}>{tr("pfChangePassword")}</p>
                  <button type="button" onClick={() => setChanging(true)} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-[#156b55] px-5 text-[14.5px] font-semibold text-white hover:bg-[#0f5545] dark:bg-primary dark:text-[#04211c]">{tr("pfChangePassword")}<ArrowRight className="h-4 w-4" /></button>
                </div>
                {lastLogin ? (
                  <div className="flex items-center gap-4 py-4">
                    <span className={cn(DISC, "h-12 w-12 bg-[#eef6f3] dark:bg-surface-secondary")}><Clock className="h-5 w-5" /></span>
                    <div className="min-w-0"><p className={cn("text-[14.5px]", SUBT)}>{tr("pfLastLogin")}</p><p className={cn("mt-0.5 text-[16px]", NAVY)}>{lastLogin}</p></div>
                  </div>
                ) : null}
              </div>
            </section>
          ) : (
            <>
              <section className={cn(CARD, "p-6")}>
                {head(Headphones, tr("dacHelp"), tr("dacHelpSub"), (
                  <button type="button" onClick={openHelp} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#156b55] px-5 text-[14.5px] font-semibold text-white hover:bg-[#0f5545] dark:bg-primary dark:text-[#04211c]">{tr("dacContactSupport")}<ArrowRight className="h-4 w-4" /></button>
                ))}
                <p className={cn("mt-4 text-[14px]/[1.5]", SUBT)}>{tr("dacHelpNote")}</p>
              </section>
            </>
          )}

          {!editing && help && section !== "help" && (
            <div className="flex items-center gap-4 rounded-[20px] bg-[#e8f6f0] px-5 py-3.5 dark:bg-surface-secondary">
              <ShieldCheck className="h-6 w-6 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.8} />
              <p className={cn("min-w-0 flex-1 text-[15px]", NAVY)}>{tr("dacNeedHelp")}</p>
              <button type="button" onClick={() => (onOpenHelp ? onOpenHelp() : setSection("help"))} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-surface px-4 text-[14px] font-semibold text-[#156b55] shadow-[0_4px_14px_rgba(14,59,67,0.06)] dark:text-primary">{tr("dacContactSupport")}<ArrowRight className="h-4 w-4" /></button>
            </div>
          )}
        </div>
      </div>

      <ChangePasswordDialog open={changing} onClose={() => setChanging(false)} />
      <GetHelpDialog open={helpOpen} orders={orders} onClose={() => setHelpOpen(false)} onSent={() => setHelpOpen(false)} />
    </div>
  );
}
