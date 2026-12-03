import type { ReactNode } from "react";
import { ArrowLeft, ChevronLeft, File, Heart, MapPin, PawPrint, Plus, Shield, type LucideIcon } from "lucide-react";
import { BrandMark, BrandName } from "./AppShell";
import { LanguageMenu, ThemeToggle } from "./AuthControls";
import heroImage from "../assets/images/welcome-hero-wide.jpg";
import { SolidPaw } from "./ui/solid-paw";
import petsCutout from "../assets/images/pets-cutout.png";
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
  /** A line under the photo panel's title (sign-up has one). */
  heroSubtitleKey?: string;
  /** Phones: artwork cut from the page's design (mint swooshes, dog and cat) drawn full width behind the
   *  top bar and the page's first block, which the page lines up with it. Dark mode shows the pets cut-out instead. */
  phoneArt?: string;
  /** Phones: the back arrow sits in a white circle (sign-up design). */
  roundBack?: boolean;
  /** Phones: only the language pill in the top bar, white with a soft shadow (role / sign-up designs). */
  phoneLanguageOnly?: boolean;
  /** Phones: no language / theme controls in the top bar (sign-in design); they stay on the welcome page. */
  phoneNoControls?: boolean;
  /** Phones: the "MUI" designs of the welcome, role and sign-up pages — the larger logo without a tagline, white
   *  pills with the short language code, the page's own background, and a footer wave drawn by the page itself. */
  phoneMui?: "welcome" | "role" | "signup" | "signin" | "reset";
  /** Phones: less space under the content, so a page sized to one screen doesn't scroll for padding alone. */
  snugPhone?: boolean;
};

const MUI_PHONE_BG = {
  welcome: "max-lg:bg-[#f7f9f9]",
  role: "max-lg:bg-gradient-to-b max-lg:from-[#fafcfc] max-lg:via-[#f6fbf9] max-lg:to-[#eef9f2] max-lg:dark:bg-none",
  signup: "max-lg:bg-[#f7fbfb]",
  signin: "max-lg:bg-[#f6fbf9]",
  reset: "max-lg:bg-[#f6fbf9]",
};

// White, borderless, dark ink; 36px as drawn, with a larger tap area around it.
const MUI_PILL = "max-lg:relative max-lg:!border-transparent max-lg:!bg-white max-lg:!text-[#13304a] max-lg:shadow-[0_2px_10px_rgba(14,59,67,0.10)] max-lg:after:absolute max-lg:after:-inset-1 max-lg:after:content-[''] max-lg:dark:!bg-surface max-lg:dark:!text-accent";

/** The bottom of the photo panel (welcome design): a green band, then pale mint, rising to the right. */
function HeroWave() {
  return (
    <svg aria-hidden="true" viewBox="0 0 1036 170" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-[18.9%] w-full">
      <path d="M0 82 C180 130 360 146 520 134 C720 120 900 74 1036 -24 L1036 170 L0 170 Z" fill="#4fbb8e" />
      <path d="M0 112 C150 142 330 154 500 144 C720 130 900 92 1036 18 L1036 170 L0 170 Z" className="fill-[#d5f3d6] dark:fill-[#0d4f43]" />
    </svg>
  );
}

/**
 * Desktop: the content panel's shape and its green shades, traced from the welcome design at 768x900: the curved left
 * edge over the photo, mint at the top, two mint waves and large paws. `soft` is the shallower curve for long forms,
 * so their fields never reach it. It stays at screen height while a long form scrolls.
 */
function PanelArt({ soft }: { soft?: boolean }) {
  const edge = soft
    ? "M34 0 C10 130 -2 260 0 390 C2 560 22 760 52 900 L769 900 L769 0 Z"
    : "M68 0 C22 130 -3 260 0 390 C3 560 56 745 131 900 L769 900 L769 0 Z";
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 hidden lg:block">
      <div className="sticky top-0 h-dvh overflow-hidden">
        <svg viewBox="0 0 768 900" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          <defs>
            <clipPath id="auth-panel"><path d={edge} /></clipPath>
            <linearGradient id="auth-wave-1" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#b9eada" /><stop offset="1" stopColor="#dff5ee" /></linearGradient>
            <linearGradient id="auth-wave-2" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#a6e4cd" /><stop offset="1" stopColor="#c3eddf" /></linearGradient>
          </defs>
          <path d={edge} className="fill-[#f6fbfb] dark:fill-surface-secondary" />
          <g clipPath="url(#auth-panel)" className="dark:opacity-[0.08]">
            <path d="M0 0 L202 0 C142 28 150 92 112 138 C78 178 44 186 14 290 L0 300 Z" fill="#e2f3ee" />
            <path d="M769 596 C742 676 694 738 590 730 C474 722 420 792 330 832 C258 864 190 868 40 890 L40 900 L769 900 Z" fill="url(#auth-wave-1)" />
            <path d="M300 900 C372 832 436 800 506 776 C600 746 690 756 769 786 L769 900 Z" fill="url(#auth-wave-2)" />
          </g>
        </svg>
        <SolidPaw className="absolute -right-[2.4vw] top-[13%] h-[min(12vw,22vh)] w-[min(12vw,22vh)] rotate-[14deg] text-[#e2f3ee] dark:text-primary/10" />
        <SolidPaw className="absolute bottom-[1.5%] right-[0.9vw] h-[min(8.4vw,15vh)] w-[min(8.4vw,15vh)] rotate-[8deg] text-[#93dcc0] dark:text-primary/15" />
      </div>
    </div>
  );
}

/** Desktop feature icons drawn solid, as in the designs: a light glyph with a green detail on top. */
function FeatureGlyph({ base: Base, detail, className }: { base: LucideIcon; detail: "paw" | "plus"; className?: string }) {
  return (
    <span className={cn("relative inline-flex", className)}>
      <Base className="h-full w-full fill-current" strokeWidth={1.5} />
      {detail === "paw"
        ? <SolidPaw className="absolute left-1/2 top-[44%] h-[42%] w-[42%] -translate-x-1/2 -translate-y-1/2 text-[#156b55]" />
        : <Plus className="absolute left-1/2 top-[56%] h-[46%] w-[46%] -translate-x-1/2 -translate-y-1/2 text-[#156b55]" strokeWidth={3.5} />}
    </span>
  );
}

/** Desktop: the design's paw over a green swoosh, above the welcome and sign-in headings. */
export function AuthPawMark({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 156 108" className={cn("mx-auto block h-[clamp(60px,min(6.2vw,11.4vh),108px)] w-auto", className)}>
      <defs>
        <linearGradient id="auth-paw" gradientUnits="userSpaceOnUse" x1="12" y1="2" x2="12" y2="21"><stop offset="0" stopColor="#29ae8a" /><stop offset="1" stopColor="#086a58" /></linearGradient>
        <linearGradient id="auth-swoosh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#1b8a4c" /><stop offset="0.45" stopColor="#8fcaa0" /><stop offset="1" stopColor="#2f8a2a" /></linearGradient>
      </defs>
      <path d="M20 46 C-2 72 -4 104 46 104 C92 104 132 78 153 49 C158 42 151 40 146 45 C118 72 84 95 48 97 C12 99 4 76 20 46 Z" fill="url(#auth-swoosh)" />
      <g transform="translate(22 -8) scale(4.2)" fill="url(#auth-paw)">
        <ellipse cx="5.2" cy="10.2" rx="2.1" ry="2.7" transform="rotate(-22 5.2 10.2)" />
        <ellipse cx="9.2" cy="5.6" rx="2.2" ry="2.9" transform="rotate(-6 9.2 5.6)" />
        <ellipse cx="14.8" cy="5.6" rx="2.2" ry="2.9" transform="rotate(6 14.8 5.6)" />
        <ellipse cx="18.8" cy="10.2" rx="2.1" ry="2.7" transform="rotate(22 18.8 10.2)" />
        <path d="M12 11.4c-2.7 0-5.8 3.5-5.8 6 0 1.7 1.3 2.8 3 2.8 1.2 0 1.9-.6 2.8-.6s1.6.6 2.8.6c1.7 0 3-1.1 3-2.8 0-2.5-3.1-6-5.8-6z" />
      </g>
    </svg>
  );
}

/**
 * The photo panel shared by the welcome page and every sign-in / sign-up
 * screen (SathSuwā welcome-screen design): a bright dog-and-cat photo with the
 * full-colour logo at the top, a deep-teal fade behind the white text, three
 * frosted feature cards, and a green and mint wave with a paw.
 */
export function AuthHero({ className, subtitleKey }: { className?: string; subtitleKey?: string }) {
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  const features = [
    { icon: Shield, detail: "paw" as const, title: tr("featRisk"), desc: tr("featRiskDesc") },
    { icon: File, detail: "plus" as const, title: tr("featHealth"), desc: tr("featHealthDesc") },
    { icon: MapPin, detail: "paw" as const, title: tr("featClinics"), desc: tr("featClinicsDesc") },
  ];

  return (
    <div className={cn("relative isolate flex flex-col overflow-hidden bg-[#0f5545] text-white", className)}>
      <img src={heroImage} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover object-[52%_22%]" />
      {/* A light wash behind the logo at the top… */}
      <div className="absolute inset-x-0 top-0 -z-10 h-[22%] bg-gradient-to-b from-white/80 via-white/40 to-transparent" />
      {/* …and a light green fade at the bottom. The photo (cut from the design) already turns deep green under
          the grass, so this stays light and the pets stay visible; the text's own shadow keeps it readable. */}
      <div className="absolute inset-x-0 bottom-0 -z-10 h-[45%] bg-gradient-to-t from-[#06493b]/70 from-20% via-[#0f5545]/25 to-transparent" />
      <SolidPaw className="pointer-events-none absolute right-[21.5%] top-[11.5%] -z-10 h-[9%] w-auto -rotate-6 text-white/35" />
      <SolidPaw className="pointer-events-none absolute right-[12%] top-[6.5%] -z-10 h-[9%] w-auto rotate-[10deg] text-white/35" />

      <div className="flex items-center gap-[clamp(10px,1.3vw,24px)]">
        <BrandMark className="h-[clamp(60px,6.2vw,108px)] w-[clamp(60px,6.2vw,108px)]" />
        <span className="min-w-0">
          <BrandName logoColours className="block text-[clamp(32px,2.95vw,52px)] leading-none" />
          <span className="mt-1.5 flex items-center gap-2 text-[clamp(12px,1vw,17px)] font-medium text-[#1f5675]">
            {tr("brandTagline")}
            <span aria-hidden="true" className="h-px w-[3.6vw] bg-[#1f5675]" />
          </span>
        </span>
      </div>

      <div className="relative z-10 mt-auto pb-[clamp(52px,9.6vh,104px)] pt-32 font-display">
        <h1 className={cn(
          "relative w-fit font-bold [text-shadow:0_2px_14px_rgba(3,30,34,0.45)]",
          // Line height inside the size class: cn() drops a separate leading-*
          // class when a font-size class follows it.
          // Sinhala/Tamil titles run to 3–4 lines; a step smaller keeps them under the pets' faces.
          language === "en" ? "max-w-[46vw] whitespace-pre-line text-[clamp(26px,min(2.75vw,5.1vh),50px)]/[1.14]"
            : "max-w-[47vw] text-[clamp(17px,min(1.6vw,3vh),28px)]/[1.35]",
        )}>
          {tr("heroTitleBefore")}
          <span className="text-[#8bf08a]">{tr("heroTitleHighlight")}</span>
          {tr("heroTitleAfter")}
          <Heart aria-hidden="true" strokeWidth={2} className={cn(language !== "en" && "!hidden", "ml-3 inline-block h-[1.25em] w-[1.25em] -translate-y-[0.05em] rotate-[8deg] text-[#a9edb0]")} />
          {language === "en" && <svg aria-hidden="true" viewBox="0 0 264 18" className="absolute -bottom-[0.32em] left-[34%] w-[51%] text-[#a9edb0]"><path d="M0 16 C80 4 180 0 264 6 C180 4 80 10 0 16 Z" fill="currentColor" stroke="currentColor" /></svg>}
        </h1>
        {subtitleKey && (
          <p className="mt-[clamp(12px,1.1vw,18px)] max-w-[clamp(440px,36vw,640px)] text-[clamp(14px,1vw,18px)] leading-[1.4] text-white/95 [text-shadow:0_1px_8px_rgba(3,30,34,0.5)] [@media(max-height:820px)]:hidden">{tr(subtitleKey)}</p>
        )}

        <ul className="mt-[clamp(18px,min(2.4vw,4.4vh),40px)] grid w-[47vw] grid-cols-3 gap-[clamp(10px,1.8vw,30px)]">
          {features.map((feature) => (
            <li key={feature.title} className="rounded-[22px] bg-white/[0.14] px-[clamp(12px,1.5vw,25px)] pb-[clamp(12px,min(1.25vw,2.3vh),22px)] pt-[clamp(12px,min(1.2vw,2.2vh),20px)] ring-1 ring-white/25 backdrop-blur-md">
              <FeatureGlyph base={feature.icon} detail={feature.detail} className="h-[clamp(34px,min(3.2vw,5.8vh),56px)] w-[clamp(34px,min(3.2vw,5.8vh),56px)] text-[#cdf7ec] drop-shadow-[0_2px_6px_rgba(3,30,34,0.25)]" />
              <p className={cn("mt-[clamp(6px,0.6vw,12px)] font-bold", language === "en" ? "text-[clamp(13px,1.25vw,21px)]/[1.25]" : "text-[clamp(12px,0.98vw,16px)]/[1.3]")}>{feature.title}</p>
              <p className={cn("mt-1 text-white/90", language === "en" ? "text-[clamp(12px,1.02vw,17px)]/[1.28]" : "text-[clamp(12px,0.9vw,15px)]/[1.35] [@media(max-height:800px)]:hidden")}>{feature.desc}</p>
            </li>
          ))}
        </ul>
      </div>

      <HeroWave />
      <SolidPaw className="pointer-events-none absolute bottom-[2.6%] right-[7.6%] h-[clamp(40px,3.9vw,66px)] w-[clamp(40px,3.9vw,66px)] -rotate-6 text-[#86d7aa] dark:text-primary/40" />
    </div>
  );
}

/**
 * Every screen before sign-in: the photo panel on the left (desktop) and the
 * page's content on a near-white background on the right, with the language
 * menu and the light/dark toggle above it and paw prints in the corner.
 */
export function AuthLayout({ children, minimal, wide, heroSubtitleKey, back, heroOnMobile, mobileFooter, fillMobile, phoneArt, roundBack, phoneLanguageOnly, snugPhone, phoneNoControls, phoneMui }: AuthLayoutProps) {
  const language = useLanguageStore((state) => state.language);
  const { goBack } = useHistoryBack(back);
  const signinLike = phoneMui === "signin" || phoneMui === "reset";
  if (minimal) {
    return <div className="flex min-h-screen w-full flex-col bg-surface-secondary">{children}</div>;
  }

  return (
    <div className={cn("flex min-h-screen w-full flex-col bg-[#f8fbfb] font-display dark:bg-surface-secondary lg:flex-row", phoneArt && "max-lg:bg-[#f5faf9]", phoneMui && cn(MUI_PHONE_BG[phoneMui], "max-lg:min-h-dvh max-lg:dark:!bg-surface-secondary"))}>
      {/* Pinned at screen height: on a long form (vet sign-up) the panel used
          to stretch with the page, zooming the photo and scrolling it away. */}
      <AuthHero subtitleKey={heroSubtitleKey} className="hidden shrink-0 px-[clamp(28px,3.4vw,60px)] pt-[clamp(18px,1.6vw,28px)] lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-[62%] lg:self-start" />

      {/* Desktop: the panel overlaps the photo, so its curved edge (PanelArt) is drawn over it. `clip`, not hidden: the art is sticky. */}
      <div className="relative isolate flex min-w-0 flex-1 flex-col overflow-hidden lg:-ml-[8%] lg:min-h-dvh lg:w-[46%] lg:flex-none lg:overflow-clip">
        <PanelArt soft={!heroOnMobile} />
        {phoneArt ? (
          <>
            <img src={phoneArt} alt="" aria-hidden="true" className={cn("pointer-events-none absolute inset-x-0 -z-10 w-full select-none dark:hidden lg:hidden", phoneMui ? "top-[calc(max(14px,env(safe-area-inset-top))-14px)]" : "top-0")} />
            <img src={petsCutout} alt="" aria-hidden="true" className={cn("pointer-events-none absolute right-0 top-16 -z-10 hidden w-[46%] max-w-[220px] select-none dark:block lg:!hidden", phoneMui === "role" && "top-24 w-[50%]")} />
          </>
        ) : null}
        {/* Tablets: paw prints in the corner. */}
        <div aria-hidden="true" className="pointer-events-none absolute bottom-12 right-16 -z-10 hidden text-[#cfe8e2] dark:text-primary/20 sm:block lg:hidden">
          <PawPrint className="h-[clamp(36px,2.9vw,52px)] w-[clamp(36px,2.9vw,52px)] rotate-12 fill-current" />
          <PawPrint className="-ml-12 mt-2 h-[clamp(30px,2.3vw,42px)] w-[clamp(30px,2.3vw,42px)] -rotate-12 fill-current" />
        </div>
        {/* Phones (mobile designs): a soft mint wave along the bottom with a paw in each corner. */}
        <svg aria-hidden="true" viewBox="0 0 400 100" preserveAspectRatio="none" className={cn("pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-24 w-full text-[#dcefe7] dark:text-primary/10 lg:hidden", (heroOnMobile || phoneMui) && "hidden")}>
          <path d="M0 40 C90 10 170 70 260 50 C320 36 370 18 400 26 L400 100 L0 100 Z" fill="currentColor" opacity="0.6" />
          <path d="M0 64 C110 40 200 92 300 70 C350 60 380 52 400 56 L400 100 L0 100 Z" fill="currentColor" />
        </svg>
        <PawPrint aria-hidden="true" className={cn("pointer-events-none absolute bottom-4 left-4 -z-10 h-8 w-8 -rotate-12 fill-current text-[#bfe0d4] dark:text-primary/25 lg:hidden", (heroOnMobile || phoneMui) && "hidden")} />
        <PawPrint aria-hidden="true" className={cn("pointer-events-none absolute bottom-6 right-5 -z-10 h-8 w-8 rotate-12 fill-current text-[#bfe0d4] dark:text-primary/25 lg:hidden", (heroOnMobile || phoneMui) && "hidden")} />

        <div className={cn("flex items-center justify-between gap-2 px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))] sm:gap-3 sm:px-8 sm:py-7 lg:pb-3 lg:pl-[5vw] lg:pr-[clamp(24px,2.2vw,44px)] lg:pt-[clamp(18px,1.7vw,30px)]", phoneMui && "max-lg:!px-5 max-lg:!pb-0 max-lg:!pt-[max(14px,env(safe-area-inset-top))]")}>
          <div className={cn("flex min-w-0 items-center gap-1.5 sm:gap-2 lg:invisible", phoneMui && "max-lg:gap-2", (phoneMui === "signup" || signinLike) && "max-lg:gap-1")}>
            {back ? (
              roundBack ? (
                <button type="button" onClick={goBack} aria-label={t(language, "back")} className={cn("-ml-1 mr-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#163a6b] shadow-[0_4px_14px_rgba(14,59,67,0.10)] dark:bg-surface dark:text-accent lg:hidden", phoneMui && "mr-[min(20px,4vw)] h-10 w-10 text-[#3a5468] max-[359px]:mr-1", signinLike && "!h-11 !w-11 mr-[min(14px,3vw)] text-[#13304a]")}>
                  {signinLike ? <ArrowLeft className="h-[22px] w-[22px]" strokeWidth={2.2} /> : <ChevronLeft className="h-6 w-6" />}
                </button>
              ) : (
                <button type="button" onClick={goBack} aria-label={t(language, "back")} className="-ml-1 flex h-10 w-8 shrink-0 items-center justify-center rounded-full text-[#13304a] hover:bg-surface-tertiary dark:text-accent lg:hidden">
                  {phoneNoControls ? <ChevronLeft className="h-6 w-6" /> : <ArrowLeft className="h-5 w-5" />}
                </button>
              )
            ) : null}
            <BrandMark className={cn("shrink-0", back ? "h-10 w-10" : "h-11 w-11 sm:h-10 sm:w-10", phoneMui === "signup" && "max-[359px]:h-9 max-[359px]:w-9", signinLike && "max-lg:h-[46px] max-lg:w-[46px] max-[359px]:h-10 max-[359px]:w-10", phoneMui && phoneMui !== "signup" && phoneMui !== "signin" && "max-lg:h-[49px] max-lg:w-[49px] max-[359px]:h-10 max-[359px]:w-10")} />
            <span className="min-w-0">
              <BrandName className={cn("block text-[20px] leading-none sm:text-[19px]", phoneMui && (signinLike ? "max-lg:text-[19px] max-[359px]:text-[17px]" : phoneMui === "signup" ? "max-lg:text-[18px] max-[359px]:text-[17px]" : "max-lg:text-[21px] max-[359px]:text-[18px]"))} />
              {/* The tagline under the name, as in the phone designs. */}
              <span className={cn("mt-1 block truncate whitespace-nowrap text-[11px] font-medium leading-none tracking-wide text-[#6b8394] dark:text-accent-subtle max-[379px]:hidden lg:hidden", phoneMui && !signinLike && "hidden", signinLike && "max-lg:mt-1 max-lg:text-[11.5px] max-lg:font-semibold max-lg:tracking-normal max-lg:text-[#13304a] max-[339px]:hidden dark:max-lg:text-accent-subtle")}>{t(language, "brandTaglineShort")}</span>
            </span>
          </div>
          <div className={cn("flex shrink-0 items-center gap-2 sm:gap-3", phoneNoControls && "max-lg:hidden")}>
            <LanguageMenu short={Boolean(phoneMui)} className={cn("max-sm:gap-1.5 max-sm:pl-2.5 max-sm:pr-2 max-sm:text-[13px] lg:h-[clamp(40px,2.9vw,50px)] lg:border-transparent lg:px-[clamp(14px,1.1vw,18px)] lg:text-[clamp(14px,1.05vw,18px)] lg:shadow-[0_3px_12px_rgba(14,59,67,0.12)]", phoneLanguageOnly && "max-lg:!border-transparent max-lg:!bg-white max-lg:shadow-[0_4px_14px_rgba(14,59,67,0.08)] max-lg:dark:!bg-surface max-sm:pl-3 max-sm:pr-2.5", phoneMui && MUI_PILL, phoneMui && "max-lg:h-9 max-lg:gap-1.5 max-lg:pl-3 max-lg:pr-2.5 max-lg:text-[13px] max-lg:[&_svg]:text-current")} />
            <span className={cn("contents", phoneLanguageOnly && "max-lg:hidden")}><ThemeToggle className={cn("lg:h-[clamp(40px,2.9vw,50px)] lg:w-[clamp(40px,2.9vw,50px)] lg:border-transparent lg:shadow-[0_3px_12px_rgba(14,59,67,0.12)]", phoneMui && MUI_PILL, phoneMui && "max-lg:h-9 max-lg:w-9")} /></span>
          </div>
        </div>

        <div className={cn("flex flex-1 items-start justify-center px-5 pb-[calc(3rem+env(safe-area-inset-bottom))] sm:px-10 lg:items-center lg:pb-10 lg:pl-[5vw] lg:pr-[3vw]", heroOnMobile && "lg:pb-[9vh] lg:pl-[7vw] lg:pr-[3.5vw]", mobileFooter && "max-lg:pb-[100px]", fillMobile && "max-lg:items-stretch", fillMobile && !mobileFooter && "max-lg:pb-16", snugPhone && "max-lg:pb-[calc(0.75rem+env(safe-area-inset-bottom))]", phoneMui && "max-lg:!pb-0")}>
          <div className={cn("w-full animate-in", wide ? "max-w-[620px]" : "max-w-[460px]", heroOnMobile && "lg:max-w-[640px]", fillMobile && "max-lg:flex max-lg:flex-col")}>
            {children}
          </div>
        </div>
        {mobileFooter ? <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[84px] lg:hidden">{mobileFooter}</div> : null}
      </div>
    </div>
  );
}
