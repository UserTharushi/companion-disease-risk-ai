import type { ReactNode } from "react";
import { ArrowLeft, FileText, Heart, MapPin, PawPrint, ShieldCheck } from "lucide-react";
import { BrandMark, BrandName } from "./AppShell";
import { LanguageMenu, ThemeToggle } from "./AuthControls";
import heroImage from "../assets/images/welcome-hero.jpg";
import { t, useLanguageStore } from "../lib/language";
import { cn } from "../lib/utils";
import { useHistoryBack } from "../lib/use-history-back";

type AuthLayoutProps = {
  children: ReactNode;
  /** Plain full-width page, no photo panel. */
  minimal?: boolean;
  /** Welcome page: the page draws its own phone hero, so the top bar stays plain. */
  heroOnMobile?: boolean;
  /** Phones: a back arrow before the logo, going back or to this path (sign-up design). */
  back?: string;
  /** Phones: a band pinned to the bottom of the screen (welcome design). */
  mobileFooter?: ReactNode;
  /** Phones: the content column fills the screen height as a flex column, so a
   *  page can spread its sections (welcome) or push its action to the bottom
   *  (role), as the designs do, instead of leaving one empty gap. */
  fillMobile?: boolean;
  /** Wider content column, for content that needs more room. */
  wide?: boolean;
  /** Replaces the photo panel's subtitle (sign-up has its own). */
  heroSubtitleKey?: string;
};

/** The curved green band along the bottom of the photo panel, rising to the right. */
function HeroWave() {
  return (
    <svg aria-hidden="true" viewBox="0 0 600 160" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full sm:h-40">
      <path d="M0 120 C160 150 340 150 470 112 C540 92 580 50 600 0 L600 160 L0 160 Z" fill="#2f7d5c" opacity="0.6" />
      <path d="M0 136 C170 160 360 158 490 124 C552 108 585 74 600 34 L600 160 L0 160 Z" fill="#5aa86a" />
      <path d="M0 150 C180 166 380 162 510 132 C560 120 590 96 600 70 L600 160 L0 160 Z" fill="#7cc576" opacity="0.55" />
    </svg>
  );
}

/**
 * The photo panel shared by the welcome page and every sign-in / sign-up
 * screen (SathSuwā welcome-screen design): a bright dog-and-cat photo with the
 * full-colour logo at the top, a deep-teal fade behind the white text, three
 * frosted feature cards, and a green wave with a heart.
 */
export function AuthHero({ className, compact, subtitleKey }: { className?: string; compact?: boolean; subtitleKey?: string }) {
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  const features = [
    { icon: ShieldCheck, badge: "bg-[#c9f0d3] text-[#1f6b3a]", title: tr("featRisk"), desc: tr("featRiskDesc") },
    { icon: FileText, badge: "bg-[#cfe6fb] text-[#1d4f7a]", title: tr("featHealth"), desc: tr("featHealthDesc") },
    { icon: MapPin, badge: "bg-[#e1dcfe] text-[#4c3fa8]", title: tr("featClinics"), desc: tr("featClinicsDesc") },
  ];

  return (
    <div className={cn("relative isolate flex flex-col overflow-hidden bg-[#0d454b] text-white", className)}>
      <img src={heroImage} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover object-top" />
      {/* A light wash behind the logo at the top… */}
      <div className="absolute inset-x-0 top-0 -z-10 h-[22%] bg-gradient-to-b from-white/80 via-white/40 to-transparent" />
      {/* …and a light teal fade at the bottom. The photo already darkens
          towards the cards, so this stays light and the pets stay visible;
          the text's own shadow keeps it readable. */}
      <div className="absolute inset-x-0 bottom-0 -z-10 h-[45%] bg-gradient-to-t from-[#0d454b]/90 from-25% via-[#0d454b]/35 to-transparent" />

      <div className="flex items-center gap-[clamp(8px,0.7vw,14px)]">
        <BrandMark className={compact ? "h-12 w-12" : "h-[clamp(60px,5.5vw,96px)] w-[clamp(60px,5.5vw,96px)]"} />
        <span className="min-w-0">
          <BrandName logoColours className={cn("block leading-none", compact ? "text-2xl" : "text-[clamp(32px,2.8vw,50px)]")} />
          <span className={cn("mt-1 flex items-center gap-2 font-medium text-[#1f5675]", compact ? "text-xs" : "text-[clamp(12px,0.82vw,15px)]")}>
            {tr("brandTagline")}
            {!compact && <span aria-hidden="true" className="h-px w-4 bg-[#1f5675]" />}
          </span>
        </span>
      </div>

      <div className={cn("relative z-10 mt-auto font-display", compact ? "pb-12 pt-24" : "pb-[clamp(36px,3.9vw,70px)] pt-32")}>
        <h1 className={cn(
          "font-bold [text-shadow:0_2px_14px_rgba(3,30,34,0.45)]",
          // Line height inside the size class: cn() drops a separate leading-*
          // class when a font-size class follows it.
          compact ? "max-w-sm text-[22px]/[1.2]" : "max-w-[clamp(440px,38vw,680px)] whitespace-pre-line text-[clamp(28px,2.4vw,42px)]/[1.2]",
        )}>
          {tr("heroTitleBefore")}
          <span className="text-[#8fd88a]">{tr("heroTitleHighlight")}</span>
          {tr("heroTitleAfter")}
          <Heart aria-hidden="true" strokeWidth={2} className={cn("ml-3 inline-block -translate-y-1 text-[#8fd88a]", compact ? "h-6 w-6" : "h-[1.1em] w-[1.1em]")} />
        </h1>
        {!compact && (
          <p className="mt-[clamp(8px,0.8vw,14px)] max-w-[clamp(440px,36vw,640px)] text-[clamp(14px,1vw,18px)] leading-[1.4] text-white/95 [text-shadow:0_1px_8px_rgba(3,30,34,0.5)]">{tr(subtitleKey ?? "heroSubtitle")}</p>
        )}

        {!compact && (
          <ul className="mt-[clamp(20px,2.3vw,42px)] grid max-w-[clamp(540px,42vw,760px)] grid-cols-3 gap-[clamp(10px,1.16vw,22px)]">
            {features.map((feature) => (
              <li key={feature.title} className="rounded-2xl bg-white/[0.12] px-[clamp(12px,1.05vw,20px)] pb-[clamp(10px,1vw,18px)] pt-[clamp(6px,0.45vw,10px)] ring-1 ring-white/20 backdrop-blur-md">
                <span className={cn("flex h-[clamp(40px,3.1vw,56px)] w-[clamp(40px,3.1vw,56px)] items-center justify-center rounded-full shadow-sm", feature.badge)}>
                  <feature.icon className="h-1/2 w-1/2" strokeWidth={2.25} />
                </span>
                <p className="mt-[clamp(6px,0.6vw,12px)] text-[clamp(13px,0.95vw,16px)] font-bold">{feature.title}</p>
                <p className="mt-0.5 text-[clamp(12px,0.78vw,14px)] leading-[1.35] text-white/85">{feature.desc}</p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <HeroWave />
      {!compact && (
        <>
          <PawPrint aria-hidden="true" className="pointer-events-none absolute bottom-40 right-10 hidden h-10 w-10 -rotate-12 fill-white/80 text-white/80 min-[1600px]:block" />
          <Heart aria-hidden="true" strokeWidth={1.75} className="pointer-events-none absolute bottom-[54px] right-[9%] hidden h-12 w-12 text-[#a6dd8f] min-[1600px]:block" />
        </>
      )}
    </div>
  );
}

/**
 * Every screen before sign-in: the photo panel on the left (desktop) and the
 * page's content on a near-white background on the right, with the language
 * menu and the light/dark toggle above it and paw prints in the corner.
 */
export function AuthLayout({ children, minimal, wide, heroSubtitleKey, back, heroOnMobile, mobileFooter, fillMobile }: AuthLayoutProps) {
  const language = useLanguageStore((state) => state.language);
  const { goBack } = useHistoryBack(back);
  if (minimal) {
    return <div className="flex min-h-screen w-full flex-col bg-surface-secondary">{children}</div>;
  }

  return (
    <div className="flex min-h-screen w-full flex-col bg-[#f8fbfb] font-display dark:bg-surface-secondary lg:flex-row">
      {/* Pinned at screen height: on a long form (vet sign-up) the panel used
          to stretch with the page, zooming the photo and scrolling it away. */}
      <AuthHero subtitleKey={heroSubtitleKey} className="hidden px-[clamp(32px,3.4vw,60px)] pt-[clamp(18px,1.5vw,28px)] lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-[55%] lg:self-start" />

      <div className="relative isolate flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Corner details from the design: a soft wave and paw prints. */}
        <svg aria-hidden="true" viewBox="0 0 300 300" preserveAspectRatio="none" className="pointer-events-none absolute bottom-0 right-0 -z-10 hidden h-56 w-56 text-primary/[0.07] lg:block">
          <path d="M300 0 C260 120 170 230 0 300 L300 300 Z" fill="currentColor" />
        </svg>
        <div aria-hidden="true" className="pointer-events-none absolute bottom-12 right-16 -z-10 hidden text-[#cfe8e2] dark:text-primary/20 sm:block">
          <PawPrint className="h-[clamp(36px,2.9vw,52px)] w-[clamp(36px,2.9vw,52px)] rotate-12 fill-current" />
          <PawPrint className="-ml-12 mt-2 h-[clamp(30px,2.3vw,42px)] w-[clamp(30px,2.3vw,42px)] -rotate-12 fill-current" />
        </div>
        {/* Phones (mobile designs): a soft mint wave along the bottom with a paw in each corner. */}
        <svg aria-hidden="true" viewBox="0 0 400 100" preserveAspectRatio="none" className={cn("pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-24 w-full text-[#dcefe7] dark:text-primary/10 lg:hidden", heroOnMobile && "hidden")}>
          <path d="M0 40 C90 10 170 70 260 50 C320 36 370 18 400 26 L400 100 L0 100 Z" fill="currentColor" opacity="0.6" />
          <path d="M0 64 C110 40 200 92 300 70 C350 60 380 52 400 56 L400 100 L0 100 Z" fill="currentColor" />
        </svg>
        <PawPrint aria-hidden="true" className={cn("pointer-events-none absolute bottom-4 left-4 -z-10 h-8 w-8 -rotate-12 fill-current text-[#bfe0d4] dark:text-primary/25 lg:hidden", heroOnMobile && "hidden")} />
        <PawPrint aria-hidden="true" className={cn("pointer-events-none absolute bottom-6 right-5 -z-10 h-8 w-8 rotate-12 fill-current text-[#bfe0d4] dark:text-primary/25 lg:hidden", heroOnMobile && "hidden")} />

        <div className="flex items-center justify-between gap-2 px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))] sm:gap-3 sm:px-8 sm:py-7 lg:pr-[clamp(32px,3.8vw,70px)] lg:pt-[clamp(20px,1.9vw,34px)]">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2 lg:invisible">
            {back ? (
              <button type="button" onClick={goBack} aria-label={t(language, "back")} className="-ml-1 flex h-10 w-8 shrink-0 items-center justify-center rounded-full text-[#0e3b43] hover:bg-surface-tertiary dark:text-accent lg:hidden">
                <ArrowLeft className="h-5 w-5" />
              </button>
            ) : null}
            <BrandMark className={cn("shrink-0", back ? "h-10 w-10" : "h-11 w-11 sm:h-10 sm:w-10")} />
            <span className="min-w-0">
              <BrandName className="block text-[20px] leading-none sm:text-[19px]" />
              {/* The tagline under the name, as in the phone designs. */}
              <span className="mt-1 block truncate whitespace-nowrap text-[11px] font-medium leading-none tracking-wide text-[#6b8394] dark:text-accent-subtle max-[379px]:hidden lg:hidden">{t(language, "brandTaglineShort")}</span>
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <LanguageMenu className="max-sm:gap-1.5 max-sm:pl-2.5 max-sm:pr-2 max-sm:text-[13px]" />
            <ThemeToggle />
          </div>
        </div>

        <div className={cn("flex flex-1 items-start justify-center px-5 pb-[calc(3rem+env(safe-area-inset-bottom))] sm:px-10 lg:items-center lg:pb-20", mobileFooter && "max-lg:pb-[100px]", fillMobile && "max-lg:items-stretch", fillMobile && !mobileFooter && "max-lg:pb-16")}>
          <div className={cn("w-full animate-in", wide ? "max-w-[620px]" : "max-w-[460px]", fillMobile && "max-lg:flex max-lg:flex-col")}>
            {children}
          </div>
        </div>
        {mobileFooter ? <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[84px] lg:hidden">{mobileFooter}</div> : null}
      </div>
    </div>
  );
}
