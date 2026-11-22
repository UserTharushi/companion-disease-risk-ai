import { Fragment, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, ChevronRight, Heart, Info, LogIn, MapPin, MessageCircleMore, PawPrint, ShieldCheck, Stethoscope, UserPlus } from "lucide-react";
import heroArt from "../assets/images/welcome-hero-design-tall.jpg";
import { cn } from "../lib/utils";
import { startSession } from "../lib/session";
import { Button } from "../components/ui/button";
import { AuthLayout, AuthPawMark } from "../components/AuthLayout";
import { SolidPaw } from "../components/ui/solid-paw";
import { HeadingStroke } from "./RoleSelectionPage";
import { useDocumentTitle } from "../components/AppStatus";
import { t, useLanguageStore, type AppLanguage } from "../lib/language";

/**
 * "Welcome to SathSuwā", with the name set like the logo: on desktop in the
 * logo's two colours, on phones with only "Suwā" in the logo green. The brand sits in a
 * different place in each language, so the translated sentence is split on it.
 */
function WelcomeHeading({ text }: { text: string }) {
  const at = text.indexOf("SathSuwā");
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}<span className="lg:text-brand-ink">Sath</span><span className="text-brand">Suwā</span>{text.slice(at + "SathSuwā".length)}
    </>
  );
}

/** The two document names inside the terms sentence, per language (shown in teal, as in the design). */
const TERMS_PHRASES: Record<AppLanguage, string[]> = {
  en: ["Terms of Service", "Privacy Policy"],
  si: ["සේවා කොන්දේසි", "රහස්‍යතා ප්‍රතිපත්තිය"],
  ta: ["சேவை விதிமுறைகள்", "தனியுரிமைக் கொள்கை"],
};

function TermsNote({ text, phrases }: { text: string; phrases: string[] }) {
  const parts = text.split(new RegExp(`(${phrases.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`));
  return (
    <>
      {parts.map((part, i) => (phrases.includes(part)
        ? <span key={i} className="font-medium text-primary">{part}</span>
        : <Fragment key={i}>{part}</Fragment>))}
    </>
  );
}

/**
 * Phone hero (per "Pet Health App Welcome Screen.png"): a light card with the
 * headline on the left and the retriever and cat on the right, blending into
 * the card, over a green wave with the slide dots and a handwritten line. The
 * three dots are real: three short messages that change every few seconds or
 * on a tap (paused for people who ask for reduced motion).
 */
// Three messages over one photo (the design's retriever and cat).
const HERO_SLIDES = [
  { title: "mwDHeroTitle", sub: "mwDHeroSub" },
  { title: "mwSlide2Title", sub: "mwSlide2Sub" },
  { title: "mwSlide3Title", sub: "mwSlide3Sub" },
];

function MobileWelcomeHero({ tr, latin, className, onStart }: { tr: (key: string) => string; latin: boolean; className?: string; onStart: () => void }) {
  const [slide, setSlide] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setSlide((n) => (n + 1) % HERO_SLIDES.length), 5000);
    return () => window.clearInterval(id);
  }, [slide]);
  const current = HERO_SLIDES[slide];
  return (
    <div className={cn("-mx-5 overflow-hidden", className)}>
      {/* The design's own hero (mint panel, dog and cat, wave), text removed and set
          live on the panel. Drawn 111% wide so the text has room; the whole dog and
          cat and the panel's left edge stay on screen. */}
      <div className="relative -ml-[3%] aspect-[1024/446] w-[111%]">
        <img src={heroArt} alt="" className="absolute inset-0 h-full w-full select-none dark:brightness-[0.82]" />
        <div key={slide} aria-live="polite" className={cn("absolute left-[7.5%] flex w-[37%] animate-in flex-col justify-center", latin ? "top-[22%] h-[64%]" : "top-[17%] h-[72%]")}>
          <h2 className={cn("font-bold tracking-tight text-[#0e3b43]", latin ? "text-[15px]/[1.15]" : "line-clamp-4 text-xs/[1.22] [overflow-wrap:break-word]")}>
            {tr(current.title)}
            {latin && slide === 0 ? <Heart aria-hidden="true" className="ml-1 inline h-[15px] w-[15px] -translate-y-px text-[#1b6f5e]" strokeWidth={2.2} /> : null}
          </h2>
          {latin ? <p className="mt-1 line-clamp-2 text-xs leading-[1.25] text-[#24485a]">{tr(current.sub)}</p> : null}
          <button type="button" onClick={onStart} className="mt-1.5 inline-flex min-h-[26px] w-fit max-w-full items-center gap-1 rounded-full bg-[#1b6f5e] px-3 py-1 text-left text-xs font-semibold leading-tight text-white shadow-[0_3px_8px_rgba(17,115,101,0.3)] active:scale-[0.98]">
            <span className="min-w-0 [overflow-wrap:break-word]">{tr("mwDHeroCta")}</span>{latin ? <ArrowRight className="h-3.5 w-3.5 shrink-0" /> : null}
          </button>
        </div>
        <div className="absolute bottom-[3%] left-[42%] flex items-center">
        {HERO_SLIDES.map((_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setSlide(i)}
            aria-label={tr("mwSlideN").replace("{n}", String(i + 1))}
            aria-current={i === slide ? "true" : undefined}
            className="flex h-6 w-5 items-center justify-center"
          >
            <span className={cn("block h-2 w-2 rounded-full border-[1.5px] transition-colors", i === slide ? "border-[#1b6f5e] bg-[#1b6f5e]" : "border-[#6fae98] bg-white/70")} />
          </button>
        ))}
        </div>
      </div>
    </div>
  );
}

/** The design's row of four features under the welcome card. */
function MobileFeatureRow({ tr, className, onOpen, latin }: { tr: (key: string) => string; className?: string; onOpen: () => void; latin: boolean }) {
  const items = [
    { icon: Stethoscope, key: "mwFeatSymptoms", card: "bg-[#eaf6f0] border-[#d5ebe0]", tone: "bg-[#d5efe4] text-[#1b6f5e]", arrow: "bg-[#d5efe4] text-[#1b6f5e]" },
    { icon: MapPin, key: "mwFeatClinics", card: "bg-[#eaf3fc] border-[#d6e6f6]", tone: "bg-[#d8e9fa] text-[#1d6fb0]", arrow: "bg-[#d8e9fa] text-[#1d6fb0]" },
    { icon: MessageCircleMore, key: "mwFeatAi", card: "bg-[#f2eefd] border-[#e3dbfa]", tone: "bg-[#e6defc] text-[#6c4fd8]", arrow: "bg-[#e6defc] text-[#6c4fd8]" },
    { icon: PawPrint, key: "mwFeatCare", card: "bg-[#fdf2e5] border-[#f6e1c8]", tone: "bg-[#fbe3c6] text-[#e07b18]", arrow: "bg-[#fbe3c6] text-[#e07b18]" },
  ];
  return (
    <ul className={cn("grid gap-2", latin ? "grid-cols-4" : "grid-cols-2", className)}>
      {items.map((item) => (
        <li key={item.key}>
          <button type="button" onClick={onOpen} className={cn("flex h-full w-full items-center rounded-2xl border active:scale-[0.98] dark:border-border dark:bg-surface", latin ? "min-h-[92px] flex-col gap-1 px-1 pb-2 pt-2 text-center" : "gap-2 px-2.5 py-2 text-left [&>span:last-child]:hidden", item.card)}>
            <span className={cn("flex shrink-0 items-center justify-center rounded-full dark:bg-primary/15 dark:text-primary", latin ? "h-8 w-8" : "h-8 w-8", item.tone)}><item.icon className="h-4 w-4" /></span>
            <span className={cn("flex items-center text-[12px] font-semibold leading-tight text-[#0e3b43] dark:text-accent", latin ? "min-h-[2.6em]" : "min-w-0 flex-1 [overflow-wrap:anywhere]")}>{tr(item.key)}</span>
            <span className={cn("mt-auto flex h-5 w-5 items-center justify-center rounded-full dark:bg-primary/15 dark:text-primary", item.arrow)}><ArrowRight className="h-3 w-3" /></span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * First screen, following the SathSuwā welcome-screen design (layout,
 * colours, type). Desktop fills the panel as the design does, with its mint
 * waves and paws (PanelArt in AuthLayout).
 */
export function SplashPage() {
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  useDocumentTitle(undefined);
  const desktopBtn = language === "en" ? "text-[clamp(16px,1.34vw,22px)]" : "text-[clamp(15px,1.1vw,18px)]";

  return (
    <AuthLayout heroOnMobile fillMobile>
      <MobileWelcomeHero tr={tr} latin={language === "en"} className="-mt-3 mb-1 shrink-0 lg:hidden" onStart={() => { startSession(); navigate("/auth/role"); }} />

      <div aria-hidden="true" className="max-h-7 min-h-1 flex-1 lg:hidden" />
      {/* Phones: the welcome line on its own (no card); the buttons sit at the bottom, in the thumb zone. */}
      <div className="max-lg:px-1">
        {/* Phones: paw circle beside the welcome line */}
        <div className="flex items-center gap-3 lg:hidden">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#dff0e8] text-[#1b6f5e] dark:bg-primary/15 dark:text-primary"><PawPrint className="h-5 w-5 fill-current" /></span>
          <div className="min-w-0">
            <h1 className="text-[17px]/[1.25] font-bold tracking-tight text-[#0e4c5f] dark:text-accent">
              <WelcomeHeading text={tr("welcomeTitle")} />
            </h1>
            <p className="mt-0.5 text-xs text-[#5a7389] dark:text-accent-subtle">{tr("mwDWelcomeSub")}</p>
          </div>
        </div>

        {/* Desktop, sized from the welcome design: the column fills the panel between its curve and the screen edge, and
            every size follows the window's width and height, so it stays full without scrolling. */}
        <div className="text-center max-lg:hidden">
          <AuthPawMark />
          <h1 className={cn("mt-[clamp(10px,2.4vh,26px)] font-extrabold tracking-[-0.01em] text-[#33475a] [text-wrap:balance] dark:text-accent", language === "en" ? "whitespace-nowrap text-[clamp(26px,min(2.85vw,5.4vh),48px)]/[1.15]" : "text-[clamp(22px,min(2.1vw,4vh),34px)]/[1.3]")}>
            <WelcomeHeading text={tr("welcomeTitle")} />
          </h1>
          <p className="mx-auto mt-[clamp(6px,1.2vh,14px)] text-[clamp(15px,min(1.5vw,2.8vh),25px)]/[1.35] text-[#46586a] dark:text-accent-muted">{tr("dkWelcomeSub")}</p>
          <HeadingStroke className="mx-auto mt-[clamp(6px,1.3vh,14px)] w-[clamp(70px,7.4vw,124px)] text-[#5cbf8b]" />
        </div>

        <div className="mt-[clamp(18px,3.6vh,36px)] space-y-[clamp(12px,2.2vh,22px)] max-lg:hidden">
          <Button
            className={cn("h-auto min-h-[clamp(52px,min(4.5vw,8.4vh),76px)] w-full gap-[clamp(10px,1.2vw,22px)] whitespace-normal rounded-full bg-gradient-to-b from-[#0c9d79] to-[#055f52] font-semibold shadow-[0_8px_20px_rgba(5,95,82,0.25)] transition hover:brightness-110 active:scale-[0.98] dark:from-primary dark:to-primary", desktopBtn)}
            onClick={() => { startSession(); navigate("/auth/role"); }}
          >
            <UserPlus className="!h-[1.6em] !w-[1.6em]" />
            {tr("dkCreateYours")}
            <ArrowRight className="!h-[1.3em] !w-[1.3em]" />
          </Button>
          <Button
            variant="outline"
            className={cn("h-auto min-h-[clamp(50px,min(4.1vw,7.6vh),70px)] w-full gap-[clamp(10px,1.2vw,22px)] whitespace-normal rounded-full !border-0 ring-[1.5px] ring-inset ring-[#2b8f84] !bg-white/85 font-semibold text-[#0d6157] transition hover:!bg-[#effaf6] active:scale-[0.98] dark:ring-primary/50 dark:!bg-surface dark:text-primary", desktopBtn)}
            onClick={() => navigate("/auth/login")}
          >
            <LogIn className="!h-[1.6em] !w-[1.6em]" />
            {tr("signInExisting")}
          </Button>
        </div>

        <p className={cn("relative mt-[clamp(18px,4.2vh,40px)] flex items-center gap-[clamp(14px,1.4vw,24px)] overflow-hidden whitespace-pre-line rounded-[20px] bg-[#def4ee] px-[clamp(18px,1.9vw,32px)] py-[clamp(12px,2.3vh,22px)] text-left leading-[1.5] text-[#17525a] dark:bg-surface-tertiary dark:text-accent-muted max-lg:hidden", language === "en" ? "text-[clamp(13px,1.06vw,18px)]" : "text-[clamp(13px,0.9vw,15px)]")}>
          <Info className="h-[2em] w-[2em] shrink-0 text-[#0d6157] dark:text-primary" />
          <span className="relative z-10 min-w-0 pr-[2.6vw]">{tr("dkDecisionNote")}</span>
          <SolidPaw className="pointer-events-none absolute right-[3%] top-1/2 h-[clamp(34px,3.1vw,52px)] w-[clamp(34px,3.1vw,52px)] -translate-y-1/2 rotate-6 text-[#bfe9dc] dark:text-primary/20" />
        </p>
      </div>

      <div aria-hidden="true" className="max-h-10 min-h-3 flex-1 lg:hidden" />
      <MobileFeatureRow tr={tr} latin={language === "en"} className="lg:hidden" onOpen={() => { startSession(); navigate("/auth/role"); }} />

      <div aria-hidden="true" className="max-h-10 min-h-3 flex-1 lg:hidden" />
      <p className="relative flex items-center gap-2.5 overflow-hidden rounded-full bg-gradient-to-r from-[#eaf6f0] to-[#dcefe5] py-2 pl-3 pr-3 text-xs leading-snug text-[#0e4c5f] dark:from-surface-tertiary dark:to-surface-tertiary dark:text-accent-muted lg:hidden">
        <ShieldCheck aria-hidden="true" className="h-6 w-6 shrink-0 fill-[#1b6f5e] text-white dark:fill-primary" />
        <span className="relative z-10 min-w-0 flex-1">{tr("decisionSupportNote")}</span>
        <PawPrint aria-hidden="true" className="pointer-events-none absolute -bottom-2 right-9 h-10 w-10 fill-current text-[#1b6f5e]/10" />
        <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-[#1b6f5e] dark:text-primary" />
      </p>

      {/* Phones: the main actions last, just above the footer — easy to reach with one thumb */}
      <div aria-hidden="true" className="max-h-10 min-h-3 flex-1 lg:hidden" />
      <div className="space-y-2 lg:hidden">
        <Button
          className="h-auto min-h-12 w-full whitespace-normal rounded-full bg-gradient-to-b from-[#1a8076] to-[#117365] px-4 py-2 text-[15px] font-semibold leading-tight shadow-[0_6px_16px_rgba(17,115,101,0.25)] transition-transform hover:from-[#16766c] hover:to-[#0c5a4f] active:scale-[0.98]"
          onClick={() => { startSession(); navigate("/auth/role"); }}
        >
          <UserPlus className="h-5 w-5" />{tr("createAccount")}<ArrowRight className="h-5 w-5" />
        </Button>
        <Button
          variant="outline"
          className="h-auto min-h-12 w-full whitespace-normal rounded-full border-[1.5px] border-[#3d9a8a] bg-white px-4 py-2 text-[15px] font-semibold leading-tight text-[#117365] transition-transform hover:bg-[#f2faf7] active:scale-[0.98] dark:border-primary/50 dark:bg-surface dark:text-primary"
          onClick={() => navigate("/auth/login")}
        >
          <LogIn className="h-5 w-5" />{tr("signInExisting")}
        </Button>
      </div>

      <p className="mt-[clamp(8px,1.6vh,16px)] text-center text-xs leading-relaxed text-[#6b7f8f] dark:text-accent-faint max-lg:hidden">
        <TermsNote text={tr("termsNote")} phrases={TERMS_PHRASES[language] ?? TERMS_PHRASES.en} />
      </p>

      {/* Phones: the footer band with the handwritten line, closing the page (design). */}
      <div className="relative -mx-5 mb-[calc(-4rem-env(safe-area-inset-bottom))] mt-auto h-[calc(88px+env(safe-area-inset-bottom))] shrink-0 lg:hidden">
        <svg aria-hidden="true" viewBox="0 0 400 104" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-full w-full">
          <path d="M0 18 C90 2 170 30 220 30 C290 30 340 6 400 14 L400 104 L0 104 Z" fill="#8fd0b0" opacity="0.55" />
          <path d="M0 34 C90 16 170 44 220 44 C290 44 340 22 400 30 L400 104 L0 104 Z" fill="#1b6f5e" />
        </svg>
        <PawPrint aria-hidden="true" className="absolute bottom-[calc(1.25rem+env(safe-area-inset-bottom))] left-6 h-6 w-6 -rotate-12 fill-current text-white/85" />
        <PawPrint aria-hidden="true" className="absolute bottom-[calc(1.25rem+env(safe-area-inset-bottom))] right-6 h-6 w-6 rotate-12 fill-current text-white/85" />
        <p className={cn("absolute inset-x-12 bottom-[calc(1rem+env(safe-area-inset-bottom))] flex items-center justify-center gap-2 text-center text-white", language === "en" ? "whitespace-nowrap font-hand text-[19px] max-[359px]:text-[16px]" : "truncate text-xs font-medium")}>
          <span className="min-w-0 truncate">{tr("mwFooter")}</span>
          <Heart aria-hidden="true" className="h-4 w-4 shrink-0" />
        </p>
      </div>
    </AuthLayout>
  );
}
