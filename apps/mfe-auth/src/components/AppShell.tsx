import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ArrowLeft, Check, ChevronDown, ChevronLeft, ChevronRight, Globe, LogOut, Menu, Monitor, Moon, MoreHorizontal, Sun, User, X, type LucideIcon } from "lucide-react";
import { ErrorBoundary } from "./ErrorBoundary";
import brandMark from "../assets/brand/sathsuwa-mark.png";
import { OfflineBanner, SkipLink, useDocumentTitle } from "./AppStatus";
import { LanguageMenu, ThemeToggle } from "./AuthControls";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { PushLoginPrompt } from "./PushControls";
import { cn } from "../lib/utils";
import { t, useLanguageStore, type AppLanguage } from "../lib/language";
import { useThemeStore, type Theme } from "../lib/theme";
import { useIsPhone } from "../lib/use-phone";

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
  /** Phones: a back arrow before the logo (sections and pages without their own back button). */
  onBack?: () => void;
  /** Phones: this tab is drawn as the raised round button in the middle of the bar (owner AI Chat). */
  featuredId?: T;
  /** Phones: the owner app's floating rounded tab bar (mint pill on the active tab) without a raised tab. */
  floatingTabs?: boolean;
  /** Phones: a menu button left of the logo (when there is no back arrow) that opens the More drawer. */
  phoneMenu?: boolean;
  /** Phones: the header floats, transparent, over the top of the page so the page's hero runs up behind the logo
   *  (design PNGs where header and hero are one panel); it turns solid once the page scrolls. The page's first
   *  block starts under the header (content gets 80px top padding; a hero pulls itself up with -mt-20). */
  tintHeader?: boolean;
  /** Phones: the back arrow as a chevron in a white circle (Pet Boarding designs). */
  roundBack?: boolean;
  /** Desktop: a block at the foot of the sidebar, above the account row (owner "Healthy pets" card). */
  sidebarExtra?: ReactNode;
  /** Desktop owner look from the Nov 20 PNGs: mint page, solid green active nav pill on every section, the logo at the top of
   *  the sidebar and no top bar — language / theme / bell / account float at the top right of the page and scroll
   *  with it, so a page's first banner can run up beside them (pull it up with lg:-mt-[60px]). */
  deskTheme?: boolean;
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
  navItems, activeId, onNavigate, title, user, onOpenProfile, onSignOut, headerActions, onBack, featuredId, floatingTabs, phoneMenu, tintHeader, roundBack, sidebarExtra, deskTheme, children,
}: AppShellProps<T>) {
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  const floating = !!featuredId || !!floatingTabs;
  // Sinhala / Tamil: tabs share the bar by their label's width (a long label borrows room from a short one) so
  // no label is cut off. English, and a bar with a raised featured tab, keep equal tabs.
  const growTab = featuredId || language === "en" ? "flex-1" : "flex-[1_1_auto]";
  const isPhone = useIsPhone();
  // Only one copy of the controls is mounted (the bell polls), so this is a JS switch, not a CSS one.
  const deskTop = !!deskTheme && !isPhone;
  const [drawerOpen, setDrawerOpen] = useState(false);
  // A phone add / edit page (AddFormPage) is open: close it first, then go where the tab points.
  const go = (id: Parameters<typeof onNavigate>[0]) => {
    if (document.body.dataset.addPage) { window.history.back(); window.setTimeout(() => onNavigate(id), 80); } else onNavigate(id);
  };
  const tabItems = navItems.length <= MAX_TABS ? navItems : navItems.slice(0, MAX_TABS - 1);
  const overflowItems = navItems.length <= MAX_TABS ? [] : navItems.slice(MAX_TABS - 1);
  const overflowActive = overflowItems.some((item) => item.id === activeId);
  // Floating bar: one mint pill that slides (with a little spring) to the tapped tab instead of each tab
  // drawing its own. It fades out while the raised featured tab is active.
  const barRef = useRef<HTMLDivElement>(null);
  const tabEls = useRef(new Map<string, HTMLElement>());
  const [slide, setSlide] = useState<{ x: number; w: number; on: boolean } | null>(null);
  const slideKey = overflowActive ? "__more" : String(activeId);
  useLayoutEffect(() => {
    if (!floating) return;
    const measure = () => {
      const bar = barRef.current;
      const el = tabEls.current.get(slideKey);
      if (!bar || !el || slideKey === String(featuredId)) { setSlide((p) => (p ? { ...p, on: false } : null)); return; }
      const b = bar.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      setSlide({ x: r.left - b.left + 1.5, w: r.width - 3, on: true });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (barRef.current) ro.observe(barRef.current);
    return () => ro.disconnect();
  }, [floating, slideKey, featuredId, language, navItems.length]);
  const overflowBadge = overflowItems.reduce((sum, item) => sum + (item.badge ?? 0), 0);
  const mainRef = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const el = mainRef.current;
    if (!tintHeader || !el) { setScrolled(false); return; }
    const onScroll = () => setScrolled(el.scrollTop > 8);
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [tintHeader]);
  useDocumentTitle(title);

  // Desktop type scale for signed-in pages (see html.app-shell in index.css).
  useEffect(() => {
    document.documentElement.classList.add("app-shell");
    return () => document.documentElement.classList.remove("app-shell");
  }, []);

  // A new section or page starts at the top, not at the previous section's scroll offset.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [activeId, pathname]);

  // Close the drawer on Escape, like any other overlay.
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setDrawerOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const controls = (
    <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
      <span className="hidden md:inline-flex"><LanguageMenu /></span>
      <span className="hidden md:inline-flex"><ThemeToggle /></span>
      {headerActions}
      <AccountMenu
        user={user}
        onOpenProfile={onOpenProfile}
        onSignOut={onSignOut}
        pill={floating}
      />
    </div>
  );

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
              deskTheme && "lg:rounded-2xl lg:py-3.5 lg:text-[17px]",
              active
                // Every section's active item is the same solid green pill (it used to be solid only on Overview).
                ? deskTheme
                  ? "bg-primary/10 font-semibold text-primary lg:!bg-[#156b55] lg:!text-white lg:shadow-[0_8px_18px_rgba(21,107,85,0.28)] lg:dark:!bg-primary lg:dark:!text-primary-fg"
                  : "bg-primary/10 font-semibold text-primary"
                : deskTheme ? "text-accent hover:bg-surface-tertiary lg:text-[#13304a] lg:hover:bg-[#e3f4ec] lg:hover:text-[#156b55] lg:dark:text-accent lg:dark:hover:bg-surface-tertiary lg:dark:hover:text-primary" : "text-accent hover:bg-surface-tertiary",
            )}
          >
            <item.icon className={cn("h-5 w-5 shrink-0", deskTheme && "lg:h-6 lg:w-6")} strokeWidth={2} />
            <span className="flex-1 truncate text-left">{item.label}</span>
            {item.badge ? (
              <span className={cn(
                "flex h-6 min-w-[24px] items-center justify-center rounded-md px-1.5 text-xs font-bold tabular-nums",
                active && deskTheme ? "bg-[#156b55] text-white dark:bg-primary dark:text-primary-fg lg:bg-white lg:text-[#156b55]" : "bg-[#156b55] text-white dark:bg-primary dark:text-primary-fg",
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
    <div className={cn("relative flex h-screen w-full flex-col overflow-hidden bg-surface-secondary font-display", deskTheme && "lg:!bg-[#f2f9f7] lg:dark:!bg-surface-secondary")}>
      <SkipLink />
      <PushLoginPrompt />
      {/* ─── Top bar, full width ─── */}
      {!deskTop && <header className={cn("flex h-16 shrink-0 items-center gap-3 border-b border-border bg-surface pr-4 lg:h-[72px] lg:pr-8", deskTheme && "lg:!border-[#e6f1ed] lg:dark:!border-border", tintHeader && "max-lg:absolute max-lg:inset-x-0 max-lg:top-0 max-lg:z-20 max-lg:!border-transparent max-lg:transition-[background-color,box-shadow]",
        tintHeader && (scrolled ? "max-lg:!bg-[#f3fcf8]/95 max-lg:shadow-[0_2px_12px_rgba(14,59,67,0.08)] max-lg:backdrop-blur max-lg:dark:!bg-surface/95" : "max-lg:!bg-transparent"))}>
        <div className={cn("flex h-full min-w-0 items-center gap-2.5 lg:w-[17rem] lg:shrink-0 lg:pl-6", onBack ? "pl-1.5" : "pl-4")}>
          {!onBack && phoneMenu && (
            <button type="button" onClick={() => setDrawerOpen(true)} aria-label={tr("moreNav")} className="-ml-1.5 flex h-10 w-9 shrink-0 items-center justify-center rounded-full text-[#156b55] dark:text-primary lg:hidden">
              <Menu className="h-6 w-6" strokeWidth={2.4} />
            </button>
          )}
          {onBack && (
            <button type="button" onClick={() => (document.body.dataset.addPage ? window.history.back() : onBack())} aria-label={tr("back")} className={cn("-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-accent hover:bg-surface-tertiary lg:hidden", roundBack && "mr-0.5 !bg-white text-[#163a6b] shadow-[0_3px_12px_rgba(14,59,67,0.10)] dark:!bg-surface dark:text-accent")}>
              {roundBack ? <ChevronLeft className="h-[22px] w-[22px]" /> : <ArrowLeft className="h-5 w-5" />}
            </button>
          )}
          <BrandMark className="h-10 w-10 lg:h-[52px] lg:w-[52px]" />
          <span className="min-w-0">
            <BrandName className="block text-[20px] leading-none lg:text-[25px]" />
            <span className="mt-1 hidden whitespace-nowrap text-[9.5px] font-medium text-[#1f5675] dark:text-accent-faint lg:block">{tr("brandTagline")}</span>
            <span className={cn("mt-1 block truncate text-xs font-medium leading-none text-[#1f5675] dark:text-accent-faint lg:hidden", onBack ? "max-[379px]:hidden" : "max-[359px]:hidden")}>{tr("brandTaglineShort")}</span>
          </span>
        </div>
        <div className="flex-1" />
        {controls}
      </header>}
      <OfflineBanner />

      <div className="flex min-h-0 flex-1">
      {/* ─── Sidebar (desktop) ─── */}
      <aside className={cn("hidden w-[17rem] shrink-0 flex-col border-r border-border bg-surface lg:flex", deskTheme && "lg:!border-transparent lg:shadow-[4px_0_24px_rgba(14,59,67,0.05)]")}>
        {deskTop && (
          <div className="flex items-center gap-3 px-6 pb-1 pt-6">
            <BrandMark className="h-16 w-16" />
            <span className="min-w-0">
              <BrandName className="block text-[27px] leading-none" />
              <span className="mt-1.5 block text-[10px] font-medium leading-tight text-[#1f5675] dark:text-accent-faint">{tr("brandTagline")}</span>
            </span>
          </div>
        )}
        {nav()}
        {sidebarExtra ? <div className="px-4 pb-4 [@media(max-height:780px)]:hidden">{sidebarExtra}</div> : null}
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
              <span className="block text-sm font-semibold leading-snug text-accent [overflow-wrap:anywhere]">{user.name}</span>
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
                  onClick={() => { go(item.id); setDrawerOpen(false); }}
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
          <div className={cn("relative mx-auto w-full max-w-[1440px] px-4 pt-4 sm:px-6 lg:px-8 lg:pb-8", deskTop ? "lg:pt-[76px]" : "lg:pt-2", floating ? "pb-32" : "pb-28", tintHeader && "max-lg:pt-20")}>
            {/* The PNGs draw these ~15% larger than the shared header controls. */}
            {deskTop && <div className="absolute right-8 top-4 z-20 origin-top-right scale-[1.15]">{controls}</div>}
            <ErrorBoundary resetKey={String(activeId)}>{children}</ErrorBoundary>
          </div>
        </main>
      </div>
      </div>

      {/* ─── Bottom tab bar (phones and tablets) ─── */}
      <nav
        aria-label={tr("menu")}
        className={cn("fixed inset-x-0 bottom-0 z-30 lg:hidden", floating
          // Owner design: a floating rounded bar, the featured tab raised in the middle.
          ? "px-2.5 pb-[calc(env(safe-area-inset-bottom)+0.5rem)]"
          : "border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur")}
      >
        <div ref={barRef} className={cn("relative mx-auto flex max-w-lg", floating && "rounded-[26px] border border-[#e3efea] bg-surface/95 px-1 shadow-[0_8px_24px_rgba(14,59,67,0.12)] backdrop-blur dark:border-border")}>
          {floating && slide ? (
            <span aria-hidden="true" className="tab-slide pointer-events-none absolute inset-y-1.5 left-0 rounded-[20px] bg-[#e6f4ee] dark:bg-primary/15"
              style={{ width: slide.w, transform: `translateX(${slide.x}px)`, opacity: slide.on ? 1 : 0 }} />
          ) : null}
          {tabItems.map((item) => {
            const active = item.id === activeId;
            if (item.id === featuredId) {
              // Raised round button (design: AI Chat in the middle of the bar).
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => go(item.id)}
                  aria-current={active ? "page" : undefined}
                  className="relative flex min-h-[56px] min-w-0 flex-1 flex-col items-center"
                >
                  <span key={active ? "on" : "off"} className={cn(active && "anim-tab-fab", "absolute -top-5 left-1/2 flex h-[58px] w-[58px] -translate-x-1/2 flex-col items-center justify-center gap-0.5 rounded-full bg-gradient-to-br from-[#25a882] to-[#156b55] text-white shadow-[0_8px_18px_rgba(17,115,101,0.38)] ring-4 ring-[#eef7f3] transition-transform active:scale-95 dark:from-primary dark:to-primary dark:ring-background", active && "from-[#1b7a66] to-[#0f5545]")}>
                    <item.icon className="h-[19px] w-[19px]" strokeWidth={2} />
                    <span className={cn("line-clamp-2 text-center font-semibold leading-[1.1]", language === "en" ? "max-w-[54px] text-[9.5px]" : "max-w-[54px] text-[9px]")}>{item.shortLabel ?? item.label}</span>
                    {item.badge ? <span className="absolute -right-1 -top-1 min-w-[18px] rounded-full bg-[#dc2626] px-1 text-center text-xs font-bold leading-[18px] text-white">{item.badge}</span> : null}
                  </span>
                </button>
              );
            }
            return (
              <button
                key={item.id}
                type="button"
                ref={(el) => { if (el) tabEls.current.set(String(item.id), el); else tabEls.current.delete(String(item.id)); }}
                onClick={() => go(item.id)}
                aria-current={active ? "page" : undefined}
                className={cn("relative flex min-w-0 flex-col items-center leading-tight transition-colors duration-300", growTab, active ? "text-primary" : "text-accent-subtle",
                  floating ? cn("min-h-[50px] gap-[3px] px-1 pb-1.5 pt-2 text-[9.5px] font-semibold") : "min-h-[56px] gap-1 px-0.5 pb-2 pt-2.5 text-xs font-medium")}
              >
                {active && !floating && <span className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-primary" />}
                <span key={active ? "on" : "off"} className={cn("relative", active && "anim-tab-pop")}>
                  <item.icon className={floating ? "h-[19px] w-[19px]" : "h-[22px] w-[22px]"} strokeWidth={active ? 2.25 : 1.75} />
                  {item.badge ? <span className="absolute -right-2.5 -top-1.5 min-w-[18px] rounded-full bg-[#dc2626] px-1 text-center text-xs font-bold leading-[18px] text-white">{item.badge}</span> : null}
                </span>
                <span key={active ? "l-on" : "l-off"} className={cn("max-w-full truncate", active && "anim-tab-label")}>{item.shortLabel ?? item.label}</span>
              </button>
            );
          })}
          {overflowItems.length > 0 && (
            <button
              type="button"
              ref={(el) => { if (el) tabEls.current.set("__more", el); else tabEls.current.delete("__more"); }}
              onClick={() => setDrawerOpen(true)}
              className={cn("relative flex min-w-0 flex-col items-center transition-colors duration-300", growTab, overflowActive ? "text-primary" : floating ? "text-accent-subtle" : "text-accent-faint",
                floating ? "min-h-[50px] gap-[3px] px-1 pb-1.5 pt-2 text-[9.5px] font-semibold" : "gap-1 px-1 pb-2 pt-2.5 text-xs font-medium")}
            >
              {overflowActive && !floating && <span className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-primary" />}
              <span className="relative">
                <MoreHorizontal className={floating ? "h-[19px] w-[19px]" : "h-[22px] w-[22px]"} />
                {overflowBadge ? <span className="absolute -right-2.5 -top-1.5 min-w-[18px] rounded-full bg-[#dc2626] px-1 text-center text-xs font-bold leading-[18px] text-white">{overflowBadge}</span> : null}
              </span>
              <span key={overflowActive ? "l-on" : "l-off"} className={cn(overflowActive && "anim-tab-label")}>{tr("moreNav")}</span>
            </button>
          )}
        </div>
      </nav>
    </div>
  );
}

/** Avatar button → profile, language, appearance, sign out. */
function AccountMenu({ user, onOpenProfile, onSignOut, pill }: {
  user: { name: string; roleLabel: string; photoUrl?: string };
  onOpenProfile?: () => void;
  onSignOut: () => void;
  /** Phones (owner / admin designs): the photo and chevron sit in a white pill. */
  pill?: boolean;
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
        className={cn("flex items-center gap-1.5 rounded-full p-0.5 pr-1.5 outline-none transition-colors hover:bg-surface-tertiary focus-visible:ring-2 focus-visible:ring-primary", pill && "max-lg:gap-2 max-lg:bg-white max-lg:p-1 max-lg:pr-2.5 max-lg:shadow-[0_3px_12px_rgba(14,59,67,0.10)] max-lg:dark:bg-surface")}
      >
        <Avatar className="h-9 w-9 lg:h-10 lg:w-10">
          {user.photoUrl ? <AvatarImage src={user.photoUrl} alt="" className="object-cover" /> : null}
          <AvatarFallback>{initialOf(user.name)}</AvatarFallback>
        </Avatar>
        <ChevronDown className={cn("h-4 w-4 text-accent-faint", pill && "max-lg:h-[18px] max-lg:w-[18px] max-lg:text-[#13304a] max-lg:dark:text-accent-subtle")} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 w-64 rounded-xl border border-border bg-surface p-1.5 shadow-lg animate-slide-down"
        >
          <div className="px-2.5 py-2">
            <p className="text-sm font-semibold leading-snug text-accent [overflow-wrap:anywhere]">{user.name}</p>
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
