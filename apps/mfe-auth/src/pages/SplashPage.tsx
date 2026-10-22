import { Fragment, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Heart, Info, LogIn, MapPin, MessageCircleMore, PawPrint, Stethoscope, UserRound } from "lucide-react";
import heroPetsPhoto from "../assets/images/hero-slide-1.jpg";
import { cn } from "../lib/utils";
import { startSession } from "../lib/session";
import { Button } from "../components/ui/button";
import { AuthLayout } from "../components/AuthLayout";
import { useDocumentTitle } from "../components/AppStatus";
import { t, useLanguageStore, type AppLanguage } from "../lib/language";

/**
 * "Welcome to SathSuwā", with the name set like the logo: everything in the
 * heading's navy except "Suwā", which is the logo green. The brand sits in a
 * different place in each language, so the translated sentence is split on it.
 */
function WelcomeHeading({ text }: { text: string }) {
  const at = text.indexOf("SathSuwā");
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}Sath<span className="text-brand">Suwā</span>{text.slice(at + "SathSuwā".length)}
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
  { title: "mwHeroTitle", sub: "mwHeroSub" },
  { title: "mwSlide2Title", sub: "mwSlide2Sub" },
  { title: "mwSlide3Title", sub: "mwSlide3Sub" },
];

function MobileWelcomeHero({ tr, latin, className }: { tr: (key: string) => string; latin: boolean; className?: string }) {
  const [slide, setSlide] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setSlide((n) => (n + 1) % HERO_SLIDES.length), 5000);
    return () => window.clearInterval(id);
  }, [slide]);
  const current = HERO_SLIDES[slide];
  return (
    <div className={cn(
      // One photo card, as in the design: the garden photo on the right blends
      // into the same soft mint behind the text (colours sampled from the PNG).
      "relative isolate h-[196px] overflow-hidden rounded-[22px] bg-[linear-gradient(100deg,#eef8f1_0%,#e3f4ea_42%,#d7ecd2_70%,#c9e0b3_100%)] shadow-[0_8px_24px_rgba(14,59,67,0.10)] dark:bg-[linear-gradient(100deg,#173f3c_0%,#143936_45%,#12332f_100%)]",
      className,
    )}>
      {/* A short soft fade on the photo's left edge only; it starts where the
          text column ends, so no words sit over it. */}
      <img
        src={heroPetsPhoto}
        alt=""
        className="absolute right-0 top-0 -z-10 h-[106%] w-[64%] -translate-y-[10%] object-cover object-[82%_20%] max-[379px]:object-[66%_20%] [-webkit-mask-image:linear-gradient(to_right,transparent_0%,#000_11%)] [mask-image:linear-gradient(to_right,transparent_0%,#000_11%)]"
      />

      <div key={slide} aria-live="polite" className="relative z-10 animate-in pl-5 pt-5">
        <h2 className={cn("max-w-[34%] font-bold tracking-tight text-[#0e3b43] dark:text-white", latin ? "text-[16px]/[1.22]" : "text-[14px]/[1.3]")}>{tr(current.title)}</h2>
        <p className="mt-1.5 line-clamp-4 max-w-[34%] text-[12px] leading-[1.45] text-[#3d5868] dark:text-white/85">{tr(current.sub)}</p>
      </div>

      <svg aria-hidden="true" viewBox="0 0 400 90" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-[56px] w-full">
        <path d="M0 22 C120 76 270 70 400 12 L400 90 L0 90 Z" fill="#8fd0b0" opacity="0.5" />
        <path d="M0 44 C130 88 280 80 400 32 L400 90 L0 90 Z" fill="#2f8f72" />
      </svg>
      {/* Slide dots, bottom left on the wave. */}
      <div className="absolute bottom-1 left-3 flex items-center">
        {HERO_SLIDES.map((_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setSlide(i)}
            aria-label={tr("mwSlideN").replace("{n}", String(i + 1))}
            aria-current={i === slide ? "true" : undefined}
            className="flex h-10 items-center px-1.5"
          >
            <span className={cn("block h-1 rounded-full transition-all duration-300", i === slide ? "w-7 bg-white" : "w-4 bg-white/45")} />
          </button>
        ))}
      </div>
      {latin && (
        <span className="absolute bottom-2.5 right-4 flex -rotate-6 items-center gap-1.5 text-white">
          <PawPrint aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
          <span className="max-w-[4.2rem] font-hand text-[15px] leading-[0.95]">
            {tr("mwBestLife")}
            <Heart aria-hidden="true" className="ml-0.5 inline h-2.5 w-2.5 -translate-y-px" />
          </span>
        </span>
      )}
    </div>
  );
}

/** The design's row of four features under the welcome card. */
function MobileFeatureRow({ tr, className }: { tr: (key: string) => string; className?: string }) {
  const items = [
    { icon: Stethoscope, key: "mwFeatSymptoms", tone: "bg-[#e3f2ec] text-[#1b6f5e] dark:bg-primary/15 dark:text-primary" },
    { icon: MapPin, key: "mwFeatClinics", tone: "bg-[#e3effa] text-[#1d6fb0] dark:bg-info/15 dark:text-info-fg" },
    { icon: MessageCircleMore, key: "mwFeatAi", tone: "bg-[#efeafd] text-[#6c4fd8] dark:bg-primary/15 dark:text-primary" },
    { icon: PawPrint, key: "mwFeatCare", tone: "bg-[#fdeedd] text-[#e07b18] dark:bg-warning/15 dark:text-warning-fg" },
  ];
  return (
    <ul className={cn("grid grid-cols-4 divide-x divide-[#dfece6] dark:divide-border", className)}>
      {items.map((item) => (
        <li key={item.key} className="flex flex-col items-center gap-2 px-1 text-center">
          <span className={cn("flex h-11 w-11 items-center justify-center rounded-full", item.tone)}><item.icon className="h-[22px] w-[22px]" /></span>
          <span className="flex min-h-[2.6em] max-w-[4.4rem] items-start justify-center text-[12.5px] font-medium leading-snug text-[#0e3b43] dark:text-accent">{tr(item.key)}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * First screen, following the SathSuwā welcome-screen design (layout,
 * colours, type) at standard app sizes: a ~34px heading and 48px buttons, as
 * on common sign-in pages, rather than the design image's larger drawing scale.
 */
export function SplashPage() {
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  useDocumentTitle(undefined);

  return (
    <AuthLayout heroOnMobile fillMobile>
      <MobileWelcomeHero tr={tr} latin={language === "en"} className="mb-4 shrink-0 lg:hidden" />

      {/* Phones: the welcome text and buttons sit in a white card (design). */}
      <div className="max-lg:px-1 max-lg:pt-1">
        <h1 className="text-[20px]/[1.25] font-bold tracking-tight text-[#0e4c5f] dark:text-accent lg:text-[clamp(30px,2.3vw,36px)]/[1.2]">
          <WelcomeHeading text={tr("welcomeTitle")} />
        </h1>
        <p className="mt-1 text-[13.5px] text-[#5a7389] dark:text-accent-subtle lg:mt-1.5 lg:text-[15px]">
          {tr("welcomeSubtitle")}
        </p>

        <div className="mt-4 space-y-2.5 lg:mt-8 lg:space-y-3">
          <Button
            className="h-[46px] w-full rounded-xl bg-gradient-to-b from-[#1a8076] to-[#117365] text-[15px] font-semibold transition-transform active:scale-[0.98] shadow-[0_6px_16px_rgba(17,115,101,0.25)] hover:from-[#16766c] hover:to-[#0c5a4f] lg:h-11 lg:rounded-xl lg:text-[15px] lg:shadow-sm"
            onClick={() => { startSession(); navigate("/auth/role"); }}
          >
            <UserRound className="h-5 w-5 lg:hidden" />
            {tr("createAccount")}
            <ArrowRight className="h-5 w-5" />
          </Button>
          <Button
            variant="outline"
            className="h-[46px] w-full rounded-xl border-[1.5px] border-[#8ccae6] bg-[#eaf5fb] text-[15px] font-semibold transition-transform active:scale-[0.98] text-[#0e4c5f] hover:border-[#5fb3d9] hover:bg-[#dff0f9] max-lg:border-[#3d9a8a] max-lg:bg-white max-lg:text-[#117365] max-lg:hover:bg-[#f2faf7] lg:h-11 lg:rounded-xl lg:text-[15px] dark:border-info/40 dark:bg-info-light dark:text-info-fg"
            onClick={() => navigate("/auth/login")}
          >
            <LogIn className="h-5 w-5 lg:hidden" />
            {tr("signInExisting")}
          </Button>
        </div>

        <p className="mt-3.5 flex items-start gap-2.5 rounded-xl bg-[#ecf6f4] px-3.5 py-2.5 text-[13px] leading-snug text-[#2a6466] lg:mt-6 lg:gap-3 lg:rounded-2xl lg:px-4 lg:py-3.5 lg:text-sm lg:leading-relaxed dark:bg-surface-tertiary dark:text-accent-muted lg:mt-6">
          <Info className="mt-px h-[18px] w-[18px] shrink-0 text-primary lg:mt-0.5 lg:h-5 lg:w-5" />
          {tr("decisionSupportNote")}
        </p>
      </div>

      <MobileFeatureRow tr={tr} className="mt-5 lg:hidden" />

      <p className="mt-6 text-center text-[13px] leading-relaxed text-[#6b7f8f] dark:text-accent-faint max-lg:hidden">
        <TermsNote text={tr("termsNote")} phrases={TERMS_PHRASES[language] ?? TERMS_PHRASES.en} />
      </p>

      {/* Phones: the footer band with the handwritten line, closing the page (design). */}
      <div className="relative -mx-5 mb-[calc(-4rem-env(safe-area-inset-bottom))] mt-auto h-[calc(88px+env(safe-area-inset-bottom))] shrink-0 lg:hidden">
        <svg aria-hidden="true" viewBox="0 0 400 104" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-full w-full text-[#a9dcc4] dark:text-primary/25">
          <path d="M0 12 C90 46 160 58 200 58 C240 58 310 46 400 12 L400 104 L0 104 Z" fill="currentColor" opacity="0.45" />
          <path d="M0 30 C90 62 160 72 200 72 C240 72 310 62 400 30 L400 104 L0 104 Z" fill="currentColor" />
        </svg>
        <PawPrint aria-hidden="true" className="absolute bottom-[calc(1.5rem+env(safe-area-inset-bottom))] left-5 h-6 w-6 -rotate-12 fill-current text-white/65" />
        <PawPrint aria-hidden="true" className="absolute bottom-[calc(1.5rem+env(safe-area-inset-bottom))] right-5 h-6 w-6 rotate-12 fill-current text-white/65" />
        <p className={cn("absolute inset-x-14 bottom-[calc(1rem+env(safe-area-inset-bottom))] flex items-center justify-center gap-2 text-center text-[#155e50] dark:text-white", language === "en" ? "font-hand text-[17px]" : "text-xs font-medium")}>
          <Heart aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
          {tr("mwFooter")}
          <Heart aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        </p>
      </div>
    </AuthLayout>
  );
}
