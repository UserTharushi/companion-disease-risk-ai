import { useEffect, useRef, useState, type ReactNode } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, ChevronRight, Globe, LogOut, Monitor, Moon, MoreHorizontal, Sun, User, X, type LucideIcon } from "lucide-react";
import { ErrorBoundary } from "./ErrorBoundary";
import brandMark from "../assets/brand/sathsuwa-mark.png";
import { OfflineBanner, SkipLink, useDocumentTitle } from "./AppStatus";
import { LanguageMenu, ThemeToggle } from "./AuthControls";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { cn } from "../lib/utils";
import { t, useLanguageStore, type AppLanguage } from "../lib/language";
import { useThemeStore, type Theme } from "../lib/theme";

/**
 * The signed-in application frame shared by the owner, vet and admin
 * dashboards (SathSuwā dashboard design): a full-width top bar with the logo,
 * language, theme, notifications and the account menu; the sidebar below it
 * with the person's card at the bottom; and a bottom tab bar on phones.
 *
 * On phones the language and theme controls move into the account menu, so
 * the top bar never overflows a 390px screen.
 *
 * On phones the sections are a bottom tab bar, not a hamburger drawer: hidden
 * navigation measurably lowers task completion (NN/g), and it is the pattern
 * pet-care apps use. Up to five sections show directly; with more, the first
 * four show and the rest sit behind a "More" tab.
 */
const MAX_TABS = 5;

export type AppNavItem<T extends string> = {
  id: T;
  label: string;
  /** Shorter label for the phone tab bar, where each tab is ~70px wide. */
  shortLabel?: string;
  icon: LucideIcon;
  /** Count shown next to the label, e.g. pending approvals. Hidden when 0. */
  badge?: number;
};

type AppShellProps<T extends string> = {
  navItems: AppNavItem<T>[];
  activeId: T;
  onNavigate: (id: T) => void;
  /** Title of the current section, shown in the top bar. */
  title: string;
  user: { name: string; roleLabel: string; photoUrl?: string };
  onOpenProfile?: () => void;
  onSignOut: () => void;
  /** Extra controls placed before the account menu, e.g. the notification bell. */
  headerActions?: ReactNode;
  children: ReactNode;
};

const LANGUAGES: Array<{ value: AppLanguage; label: string }> = [
  { value: "en", label: "English" },
  { value: "si", label: "සිංහල" },
  { value: "ta", label: "தமிழ்" },
];

const THEMES: Array<{ value: Theme; icon: LucideIcon; labelKey: string }> = [
  { value: "light", icon: Sun, labelKey: "light" },
  { value: "dark", icon: Moon, labelKey: "dark" },
  { value: "system", icon: Monitor, labelKey: "system" },
];

/** The SathSuwā picture mark (heart, dog and cat) from the logo. */
export function BrandMark({ className }: { className?: string }) {
  return <img src={brandMark} alt="" aria-hidden="true" className={cn("h-9 w-9 shrink-0 object-contain", className)} />;
}

/**
 * The name, set like the logo: "Sath" in the logo blue, "Suwā" in the logo green.
 * Text rather than the logo image, so it stays sharp and has a dark-mode colour
 * (the logo's dark "Sath" disappears on dark backgrounds).
 */
export function BrandName({ className, onDark, logoColours }: {
  className?: string;
  onDark?: boolean;
  /** The logo's exact colours whatever the theme (e.g. on the bright photo panel). */
  logoColours?: boolean;
}) {
  return (
    <span className={cn("whitespace-nowrap font-brand font-bold tracking-tight", className)}>
      <span className={onDark ? "text-white" : logoColours ? "text-[#005073]" : "text-brand-ink"}>Sath</span>
      <span className={onDark ? "text-[#9fd88a]" : logoColours ? "text-[#3c8732]" : "text-brand"}>Suwā</span>
    </span>
  );
}

function initialOf(name: string) {
  return (name.trim()[0] || "?").toUpperCase();
}

export function AppShell<T extends string>({
  navItems, activeId, onNavigate, title, user, onOpenProfile, onSignOut, headerActions, children,
}: AppShellProps<T>) {
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const tabItems = navItems.length <= MAX_TABS ? navItems : navItems.slice(0, MAX_TABS - 1);
  const overflowItems = navItems.length <= MAX_TABS ? [] : navItems.slice(MAX_TABS - 1);
  const overflowActive = overflowItems.some((item) => item.id === activeId);
  const overflowBadge = overflowItems.reduce((sum, item) => sum + (item.badge ?? 0), 0);
  const mainRef = useRef<HTMLElement>(null);
  useDocumentTitle(title);

  // Desktop type scale for signed-in pages (see html.app-shell in index.css).
  useEffect(() => {
    document.documentElement.classList.add("app-shell");
    return () => document.documentElement.classList.remove("app-shell");
  }, []);

  // A new section starts at the top, not at the previous section's scroll offset.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [activeId]);

  // Close the drawer on Escape, like any other overlay.
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setDrawerOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const nav = (onPick?: () => void) => (
    <nav aria-label={tr("menu")} className="flex-1 space-y-1.5 overflow-y-auto px-4 py-5">
      {navItems.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => { onNavigate(item.id); onPick?.(); }}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex w-full items-center gap-3.5 rounded-xl px-4 py-2.5 text-[15px] font-medium transition-colors",
              active
                ? "bg-primary/10 font-semibold text-primary"
                : "text-accent hover:bg-surface-tertiary",
            )}
          >
            <item.icon className="h-5 w-5 shrink-0" strokeWidth={2} />
            <span className="flex-1 truncate text-left">{item.label}</span>
            {item.badge ? (
              <span className={cn(
                "min-w-[20px] rounded-full px-1.5 text-center text-xs font-semibold tabular-nums",
                active ? "bg-primary text-primary-fg" : "bg-surface-tertiary text-accent-muted",
              )}>
                {item.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-surface-secondary font-display">
      <SkipLink />
      {/* ─── Top bar, full width ─── */}
      <header className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-surface pr-4 lg:h-[72px] lg:pr-8">
        <div className="flex h-full shrink-0 items-center gap-2.5 pl-4 lg:w-[17rem] lg:pl-6">
          <BrandMark className="h-10 w-10 lg:h-[52px] lg:w-[52px]" />
          <span className="min-w-0">
            <BrandName className="block text-[20px] leading-none lg:text-[25px]" />
            <span className="mt-1 hidden whitespace-nowrap text-[9.5px] font-medium text-[#1f5675] dark:text-accent-faint lg:block">{tr("brandTagline")}</span>
          </span>
        </div>
        <div className="flex-1" />
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <span className="hidden md:inline-flex"><LanguageMenu /></span>
          <span className="hidden md:inline-flex"><ThemeToggle /></span>
          {headerActions}
          <AccountMenu
            user={user}
            onOpenProfile={onOpenProfile}
            onSignOut={onSignOut}
          />
        </div>
      </header>
      <OfflineBanner />

      <div className="flex min-h-0 flex-1">
      {/* ─── Sidebar (desktop) ─── */}
      <aside className="hidden w-[17rem] shrink-0 flex-col border-r border-border bg-surface lg:flex">
        {nav()}
        <div className="border-t border-border p-4">
          <button
            type="button"
            onClick={onOpenProfile}
            className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-surface-tertiary"
          >
            <Avatar className="h-11 w-11">
              {user.photoUrl ? <AvatarImage src={user.photoUrl} alt="" className="object-cover" /> : null}
              <AvatarFallback>{initialOf(user.name)}</AvatarFallback>
            </Avatar>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-accent">{user.name}</span>
              <span className="block truncate text-xs text-accent-faint">{user.roleLabel}</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint" />
          </button>
        </div>
      </aside>

      {/* ─── "More" sheet (phones): the sections that don't fit the tab bar ─── */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label={tr("moreNav")}>
          <div className="absolute inset-0 bg-slate-900/40 animate-in" onClick={() => setDrawerOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-surface pb-[max(1rem,env(safe-area-inset-bottom))] shadow-lg animate-slide-up">
            <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-border-strong" />
            <div className="flex items-center justify-between px-5 pt-3">
              <p className="text-base font-semibold text-accent">{tr("moreNav")}</p>
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label={tr("closeMenu")} className="rounded-lg p-2 text-accent-subtle hover:bg-surface-tertiary">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="px-3 py-2">
              {overflowItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { onNavigate(item.id); setDrawerOpen(false); }}
                  className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-3 text-[14px] font-medium", item.id === activeId ? "bg-primary/10 text-primary" : "text-accent-muted hover:bg-surface-tertiary")}
                >
                  <item.icon className="h-5 w-5" />
                  <span className="flex-1 text-left">{item.label}</span>
                  {item.badge ? <span className="min-w-[22px] rounded-full bg-primary px-1.5 text-center text-xs font-semibold text-primary-fg">{item.badge}</span> : null}
                </button>
              ))}
              <button type="button" onClick={() => { setDrawerOpen(false); onSignOut(); }} className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-[14px] font-medium text-accent-subtle hover:bg-surface-tertiary">
                <LogOut className="h-5 w-5" />{tr("signOut")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Main column ─── */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* The section name is not repeated in the top bar (the design shows the
            brand there); it stays available to screen readers and the tab title. */}
        <h1 className="sr-only">{title}</h1>
        <main ref={mainRef} id="main-content" tabIndex={-1} className="flex-1 overflow-y-auto focus:outline-none">
          {/* Bottom padding clears the phone tab bar. */}
          <div className="mx-auto w-full max-w-[1440px] px-4 pb-28 pt-4 sm:px-6 lg:px-8 lg:pb-8 lg:pt-2">
            <ErrorBoundary resetKey={String(activeId)}>{children}</ErrorBoundary>
          </div>
        </main>
      </div>
      </div>

      {/* ─── Bottom tab bar (phones and tablets) ─── */}
      <nav
        aria-label={tr("menu")}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <div className="mx-auto flex max-w-lg">
          {tabItems.map((item) => {
            const active = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? "page" : undefined}
                className={cn("relative flex min-h-[56px] min-w-0 flex-1 flex-col items-center gap-1 px-0.5 pb-2 pt-2.5 text-xs font-medium leading-tight transition-colors", active ? "text-primary" : "text-accent-subtle")}
              >
                {active && <span className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-primary" />}
                <span className="relative">
                  <item.icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.25 : 1.75} />
                  {item.badge ? <span className="absolute -right-2.5 -top-1.5 min-w-[18px] rounded-full bg-danger px-1 text-center text-[10px] font-bold leading-[18px] text-white">{item.badge}</span> : null}
                </span>
                <span className="max-w-full truncate">{item.shortLabel ?? item.label}</span>
              </button>
            );
          })}
          {overflowItems.length > 0 && (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className={cn("relative flex min-w-0 flex-1 flex-col items-center gap-1 px-1 pb-2 pt-2.5 text-[11px] font-medium", overflowActive ? "text-primary" : "text-accent-faint")}
            >
              {overflowActive && <span className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-primary" />}
              <span className="relative">
                <MoreHorizontal className="h-[22px] w-[22px]" />
                {overflowBadge ? <span className="absolute -right-2.5 -top-1.5 min-w-[18px] rounded-full bg-danger px-1 text-center text-[10px] font-bold leading-[18px] text-white">{overflowBadge}</span> : null}
              </span>
              <span>{tr("moreNav")}</span>
            </button>
          )}
        </div>
      </nav>
    </div>
  );
}

/** Avatar button → profile, language, appearance, sign out. */
function AccountMenu({ user, onOpenProfile, onSignOut }: {
  user: { name: string; roleLabel: string; photoUrl?: string };
  onOpenProfile?: () => void;
  onSignOut: () => void;
}) {
  const { language, setLanguage } = useLanguageStore();
  const { theme, setTheme } = useThemeStore();
  const tr = (key: string) => t(language, key);

  const itemClass = "flex cursor-pointer select-none items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-accent-muted outline-none data-[highlighted]:bg-surface-tertiary data-[highlighted]:text-accent";
  const sectionLabel = "px-2.5 pb-1 pt-2 text-xs font-medium text-accent-faint";

  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label={tr("accountMenu")}
        className="flex items-center gap-1.5 rounded-full p-0.5 pr-1.5 outline-none transition-colors hover:bg-surface-tertiary focus-visible:ring-2 focus-visible:ring-primary"
      >
        <Avatar className="h-9 w-9 lg:h-10 lg:w-10">
          {user.photoUrl ? <AvatarImage src={user.photoUrl} alt="" className="object-cover" /> : null}
          <AvatarFallback>{initialOf(user.name)}</AvatarFallback>
        </Avatar>
        <ChevronDown className="h-4 w-4 text-accent-faint" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 w-64 rounded-xl border border-border bg-surface p-1.5 shadow-lg animate-slide-down"
        >
          <div className="px-2.5 py-2">
            <p className="truncate text-sm font-semibold text-accent">{user.name}</p>
            <p className="truncate text-xs text-accent-faint">{user.roleLabel}</p>
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          {onOpenProfile && (
            <DropdownMenu.Item className={itemClass} onSelect={onOpenProfile}>
              <User className="h-4 w-4" />{tr("profile")}
            </DropdownMenu.Item>
          )}

          {/* Language and theme are in the top bar from tablet width up; the
              menu repeats them only on phones, where the top bar has no room. */}
          <div className="md:hidden">
          <p className={sectionLabel}>{tr("language")}</p>
          {LANGUAGES.map((option) => (
            <DropdownMenu.Item
              key={option.value}
              className={itemClass}
              onSelect={(event) => { event.preventDefault(); setLanguage(option.value); }}
            >
              <Globe className="h-4 w-4" />
              <span className="flex-1">{option.label}</span>
              {language === option.value && <Check className="h-4 w-4 text-primary" />}
            </DropdownMenu.Item>
          ))}

          <p className={sectionLabel}>{tr("appearance")}</p>
          <div className="grid grid-cols-3 gap-1 px-1.5 pb-1.5">
            {THEMES.map((option) => (
              <DropdownMenu.Item
                key={option.value}
                onSelect={(event) => { event.preventDefault(); setTheme(option.value); }}
                className={cn(
                  "flex cursor-pointer select-none flex-col items-center gap-1 rounded-md border px-1 py-2 text-xs outline-none",
                  theme === option.value
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-accent-subtle data-[highlighted]:bg-surface-tertiary",
                )}
              >
                <option.icon className="h-4 w-4" />
                {tr(option.labelKey)}
              </DropdownMenu.Item>
            ))}
          </div>
          </div>

          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item className={itemClass} onSelect={onSignOut}>
            <LogOut className="h-4 w-4" />{tr("signOut")}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
