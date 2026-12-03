import { Fragment, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, ChevronRight, Heart, Info, LogIn, ShieldCheck, Stethoscope, UserPlus } from "lucide-react";
import heroArt from "../assets/images/welcome-hero-mui.webp";
import { cn } from "../lib/utils";
import { startSession } from "../lib/session";
import { Button } from "../components/ui/button";
import { AuthLayout, AuthPawMark } from "../components/AuthLayout";
import { PhoneAuthFooter } from "../components/PhoneAuthFooter";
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
 * Phone hero ("SathSuwā Pet Care Dashboard MUI.png"): the design's own picture (mint panel, retriever and cat, wave)
 * with its words removed and set live on it, and real slide dots — three short messages that change every few
 * seconds or on a tap (paused for people who ask for reduced motion).
 */
const HERO_SLIDES = [
  { title: "mwSlide2Title", sub: "mwSlide2Sub" },
  { title: "mwSlide3Title", sub: "mwSlide3Sub" },
  { title: "mwDHeroTitle", sub: "mwDHeroSub" },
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
    // Every place and size below is the design's, as a share of the picture (873 × 445).
    <div className={cn("relative -mx-5 aspect-[873/445]", className)}>
      <img src={heroArt} alt="" className="absolute inset-0 h-full w-full select-none dark:brightness-[0.85]" />
      <div className={cn("absolute bottom-[10%] left-[6.4%] flex flex-col justify-center", latin ? "top-[21%] w-[42%]" : "top-[17%] w-[40%]")}>
        <div key={slide} aria-live="polite" className="animate-in">
          <h2 className={cn("font-brand font-bold text-[#13304a]", latin ? "text-[clamp(17px,5.3vw,27px)]/[1.13] tracking-[-0.025em]" : "line-clamp-4 text-[clamp(12px,3.4vw,17px)]/[1.28] [overflow-wrap:break-word]")}>{tr(current.title)}</h2>
          {latin ? <p className="mt-[1.4vw] line-clamp-2 max-w-[39vw] text-[clamp(12px,3.15vw,16px)]/[1.3] font-medium text-[#3a5468] sm:mt-1.5">{tr(current.sub)}</p> : null}
        </div>
        <button type="button" onClick={onStart} className="relative mt-[min(2.6vw,12px)] inline-flex min-h-[clamp(28px,8.3vw,40px)] w-fit max-w-full items-center gap-2 rounded-full bg-[#156b55] px-[min(3.7vw,18px)] py-1 text-left text-[clamp(12px,3.35vw,16px)] font-semibold leading-tight text-white whitespace-nowrap shadow-[0_4px_10px_rgba(11,104,79,0.22)] transition-transform after:absolute after:-inset-1.5 after:content-[''] active:scale-[0.98]">
          {tr("mwDHeroCta")}{latin ? <ArrowRight className="h-[1.25em] w-[1.25em] shrink-0" /> : null}
        </button>
      </div>
      <div className="absolute left-1/2 top-[92.2%] flex -translate-x-1/2 -translate-y-1/2 items-center">
        {HERO_SLIDES.map((_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setSlide(i)}
            aria-label={tr("mwSlideN").replace("{n}", String(i + 1))}
            aria-current={i === slide ? "true" : undefined}
            className="flex h-6 w-[clamp(14px,4vw,22px)] items-center justify-center"
          >
            <span className={cn("block h-2 w-2 rounded-full border-[1.5px] border-[#156b55] transition-colors", i === slide && "bg-[#156b55]")} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** The design's feature icons that lucide doesn't have: a solid pin with a ring, a robot's face, a hand holding a paw. */
function PinGlyph() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[25px] w-[25px]">
      <path fill="currentColor" fillRule="evenodd" d="M12 1.2c5 0 8.8 3.8 8.8 8.6 0 5-4.6 9.3-8 12.7a1.1 1.1 0 0 1-1.6 0C7.800 19.100 3.200 14.800 3.200 9.800 3.200 5 7 1.200 12 1.200Zm0 2.700a6.100 6.100 0 1 0 0 12.200 6.100 6.100 0 0 0 0-12.200Z" />
      <circle cx="12" cy="10" r="3.500" fill="currentColor" />
    </svg>
  );
}

function RobotGlyph() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[25px] w-[25px]" fill="none" stroke="currentColor" strokeWidth="1.900" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4.600V1.800M9 4.800h6a6 6 0 0 1 6 6v5.600a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-5.600a6 6 0 0 1 6-6Z" />
      <path d="M1.500 12.600v2.600M22.500 12.600v2.600M10.600 16.200h2.800" />
      <circle cx="8.700" cy="12.200" r="1.200" fill="currentColor" stroke="none" /><circle cx="15.300" cy="12.200" r="1.200" fill="currentColor" stroke="none" />
    </svg>
  );
}

function CareGlyph() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[26px] w-[26px]" fill="currentColor">
      <ellipse cx="8.700" cy="5.900" rx="1.350" ry="1.750" transform="rotate(-20 8.700 5.900)" /><ellipse cx="11.800" cy="3.200" rx="1.350" ry="1.850" /><ellipse cx="15.400" cy="3.500" rx="1.350" ry="1.850" transform="rotate(14 15.400 3.500)" /><ellipse cx="18" cy="6.500" rx="1.300" ry="1.700" transform="rotate(32 18 6.500)" />
      <path d="M13 6.700c-1.700 0-3.600 2-3.600 3.500 0 1.100.800 1.700 1.800 1.600.700 0 1.300-.200 2 .100.700.300 1.200.900 2 .900 1.100 0 1.700-.900 1.500-2-.300-1.700-2-4.100-3.700-4.100Z" />
      <path d="M2.300 16.700c1.100-1.700 2.700-2.500 4.500-2.500 2 0 2.900 1 4.700 1h2.100c1 0 1.500 1.700.300 2.100l-2.800.700c2.500.400 4.600-.300 6.500-1.900l2-1.700c1.100-.900 2.600.400 1.900 1.700-1.600 2.900-4.700 5.700-8.600 5.700-2.500 0-4-.900-6.100-.900-1.300 0-2.400.700-4.500 1.800-.400-2-.600-4.100 0-6Z" />
    </svg>
  );
}

/** The design's row of four features under the welcome card. */
function MobileFeatureRow({ tr, className, onOpen, latin }: { tr: (key: string) => string; className?: string; onOpen: () => void; latin: boolean }) {
  const items = [
    { icon: <Stethoscope className="h-6 w-6" strokeWidth={2.2} />, key: "wmFeatSymptoms", card: "bg-[#e4f5eb] border-[#cfeadb]", tone: "bg-[#ccf0dd] text-[#156b55]" },
    { icon: <PinGlyph />, key: "wmFeatClinics", card: "bg-[#e0f0fd] border-[#c9e2f9]", tone: "bg-[#cbe4fd] text-[#1571a8]" },
    { icon: <RobotGlyph />, key: "wmFeatAi", card: "bg-[#f0e7fd] border-[#e3d3fa]", tone: "bg-[#e6d5fd] text-[#7b3ff2]" },
    { icon: <CareGlyph />, key: "wmFeatCare", card: "bg-[#ffebd3] border-[#fbdcb8]", tone: "bg-[#fedcb5] text-[#e8760c]" },
  ];
  return (
    <ul className={cn("grid gap-[7px]", latin ? "grid-cols-4" : "grid-cols-2", className)}>
      {items.map((item) => (
        <li key={item.key}>
          <button type="button" onClick={onOpen} className={cn("flex h-full w-full items-center border shadow-[0_2px_5px_rgba(14,59,67,0.06)] transition-transform active:scale-[0.97] dark:border-border dark:bg-surface", latin ? "min-h-[113px] flex-col rounded-[20px] px-0.5 pb-2.5 pt-2 text-center" : "gap-2 rounded-2xl px-2.5 py-2 text-left max-[359px]:flex-col max-[359px]:gap-1 max-[359px]:px-1 max-[359px]:text-center", item.card)}>
            <span className={cn("flex shrink-0 items-center justify-center rounded-full dark:bg-primary/15 dark:text-primary", latin ? "h-[38px] w-[38px]" : "h-9 w-9", item.tone)}>{item.icon}</span>
            <span className={cn("flex items-center justify-center text-xs font-semibold leading-[1.2] text-[#13304a] dark:text-accent", latin ? "my-1 min-h-[2.4em] flex-1 whitespace-pre-line px-0.5" : "min-w-0 flex-1 !justify-start [overflow-wrap:break-word] max-[359px]:!justify-center")}>{tr(item.key)}</span>
            {latin && <span className={cn("flex h-[22px] w-[22px] items-center justify-center rounded-full dark:bg-primary/15 dark:text-primary", item.tone)}><ArrowRight className="h-3 w-3" strokeWidth={2.4} /></span>}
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
  const start = () => { startSession(); navigate("/auth/role"); };
  // The decision-support note as the design sets it: its first words bold, its second sentence on a line of its own.
  const [noteFirst, noteRest = ""] = tr("decisionSupportNote").split(/(?<=\.)\s+/);
  const noteComma = noteFirst.indexOf(",") + 1;
  const desktopBtn = language === "en" ? "text-[clamp(16px,1.34vw,22px)]" : "text-[clamp(15px,1.1vw,18px)]";

  return (
    <AuthLayout heroOnMobile fillMobile phoneMui="welcome">
      <MobileWelcomeHero tr={tr} latin={language === "en"} className="shrink-0 lg:hidden" onStart={start} />

      <div aria-hidden="true" className="max-h-8 min-h-2 flex-1 lg:hidden" />
      <div>
        {/* Phones: paw circle beside the welcome line, in a mint card */}
        <div className="flex items-center gap-3.5 rounded-[18px] bg-[#eef6f3] px-3 py-[9px] shadow-[0_2px_8px_rgba(14,59,67,0.06)] dark:bg-surface lg:hidden">
          <span className="flex h-[47px] w-[47px] shrink-0 items-center justify-center rounded-full bg-[#d2f1e1] text-[#156b55] dark:bg-primary/15 dark:text-primary"><SolidPaw className="h-8 w-8" /></span>
          <span aria-hidden="true" className="h-9 w-px shrink-0 bg-[#9aa9a5] dark:bg-border-strong" />
          <div className="min-w-0">
            <h1 className={cn("font-bold tracking-tight text-[#13304a] dark:text-accent", language === "en" ? "text-[17px]/[1.25]" : "text-[15px]/[1.3]")}>
              <WelcomeHeading text={tr("welcomeTitle")} />
            </h1>
            <p className="mt-0.5 text-xs text-[#3a5468] dark:text-accent-subtle">{tr("mwDWelcomeSub")}</p>
          </div>
        </div>

        {/* Desktop, sized from the welcome design: the column fills the panel between its curve and the screen edge, and
            every size follows the window's width and height, so it stays full without scrolling. */}
        <div className="text-center max-lg:hidden">
          <AuthPawMark />
          <h1 className={cn("mt-[clamp(10px,2.4vh,26px)] font-extrabold tracking-[-0.01em] text-[#3a5468] [text-wrap:balance] dark:text-accent", language === "en" ? "whitespace-nowrap text-[clamp(26px,min(2.85vw,5.4vh),48px)]/[1.15]" : "text-[clamp(22px,min(2.1vw,4vh),34px)]/[1.3]")}>
            <WelcomeHeading text={tr("welcomeTitle")} />
          </h1>
          <p className="mx-auto mt-[clamp(6px,1.2vh,14px)] text-[clamp(15px,min(1.5vw,2.8vh),25px)]/[1.35] text-[#3a5468] dark:text-accent-muted">{tr("dkWelcomeSub")}</p>
          <HeadingStroke className="mx-auto mt-[clamp(6px,1.3vh,14px)] w-[clamp(70px,7.4vw,124px)] text-[#5cbf8b]" />
        </div>

        <div className="mt-[clamp(18px,3.6vh,36px)] space-y-[clamp(12px,2.2vh,22px)] max-lg:hidden">
          <Button
            className={cn("h-auto min-h-[clamp(52px,min(4.5vw,8.4vh),76px)] w-full gap-[clamp(10px,1.2vw,22px)] whitespace-normal rounded-full bg-gradient-to-b from-[#0c9d79] to-[#0f5545] font-semibold shadow-[0_8px_20px_rgba(5,95,82,0.25)] transition hover:brightness-110 active:scale-[0.98] dark:from-primary dark:to-primary", desktopBtn)}
            onClick={() => { startSession(); navigate("/auth/role"); }}
          >
            <UserPlus className="!h-[1.6em] !w-[1.6em]" />
            {tr("dkCreateYours")}
            <ArrowRight className="!h-[1.3em] !w-[1.3em]" />
          </Button>
          <Button
            variant="outline"
            className={cn("h-auto min-h-[clamp(50px,min(4.1vw,7.6vh),70px)] w-full gap-[clamp(10px,1.2vw,22px)] whitespace-normal rounded-full !border-0 ring-[1.5px] ring-inset ring-[#156b55] !bg-white/85 font-semibold text-[#156b55] transition hover:!bg-[#effaf6] active:scale-[0.98] dark:ring-primary/50 dark:!bg-surface dark:text-primary", desktopBtn)}
            onClick={() => navigate("/auth/login")}
          >
            <LogIn className="!h-[1.6em] !w-[1.6em]" />
            {tr("signInExisting")}
          </Button>
        </div>

        <p className={cn("relative mt-[clamp(18px,4.2vh,40px)] flex items-center gap-[clamp(14px,1.4vw,24px)] overflow-hidden whitespace-pre-line rounded-[20px] bg-[#def4ee] px-[clamp(18px,1.9vw,32px)] py-[clamp(12px,2.3vh,22px)] text-left leading-[1.5] text-[#13304a] dark:bg-surface-tertiary dark:text-accent-muted max-lg:hidden", language === "en" ? "text-[clamp(13px,1.06vw,18px)]" : "text-[clamp(13px,0.9vw,15px)]")}>
          <Info className="h-[2em] w-[2em] shrink-0 text-[#156b55] dark:text-primary" />
          <span className="relative z-10 min-w-0 pr-[2.6vw]">{tr("dkDecisionNote")}</span>
          <SolidPaw className="pointer-events-none absolute right-[3%] top-1/2 h-[clamp(34px,3.1vw,52px)] w-[clamp(34px,3.1vw,52px)] -translate-y-1/2 rotate-6 text-[#bfe9dc] dark:text-primary/20" />
        </p>
      </div>

      <div aria-hidden="true" className="max-h-7 min-h-2 flex-1 lg:hidden" />
      <MobileFeatureRow tr={tr} latin={language === "en"} className="lg:hidden" onOpen={start} />

      <div aria-hidden="true" className="max-h-9 min-h-2 flex-1 lg:hidden" />
      <button type="button" onClick={() => { startSession(); navigate("/auth/info"); }} className="relative flex min-h-[52px] w-full items-center gap-3 overflow-hidden rounded-[18px] bg-[#e4f2eb] py-2 pl-4 pr-3.5 text-left shadow-[0_2px_8px_rgba(14,59,67,0.06)] dark:bg-surface lg:hidden">
        <ShieldCheck aria-hidden="true" className="h-7 w-7 shrink-0 fill-[#156b55] text-white dark:fill-primary [&>path:first-child]:stroke-[#156b55] dark:[&>path:first-child]:stroke-primary" />
        <span aria-hidden="true" className="h-7 w-px shrink-0 bg-[#9aa9a5] dark:bg-border-strong" />
        <span className="relative z-10 min-w-0 flex-1 text-xs leading-[1.4]">
          <span className="block text-[12.5px] font-medium text-[#0f5545] dark:text-accent"><span className="font-bold text-[#13304a] dark:text-accent">{noteFirst.slice(0, noteComma)}</span>{noteFirst.slice(noteComma)}</span>
          <span className="block text-[#3a5468] dark:text-accent-muted">{noteRest}</span>
        </span>
        <SolidPaw className="pointer-events-none absolute -bottom-2.5 right-[9%] h-[52px] w-[52px] -rotate-[8deg] text-[#c6e4d6] dark:text-primary/15" />
        <ChevronRight aria-hidden="true" className="relative h-5 w-5 shrink-0 text-[#0f5545] dark:text-primary" strokeWidth={2.4} />
      </button>

      {/* Phones: the main actions last, just above the footer — easy to reach with one thumb */}
      <div aria-hidden="true" className="max-h-9 min-h-2 flex-1 lg:hidden" />
      <div className="space-y-[clamp(8px,1.4vh,12px)] px-0.5 lg:hidden">
        <button type="button" onClick={start} className="flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-full bg-[#156b55] px-4 py-2 text-[15.5px] font-semibold leading-tight text-white shadow-[0_6px_14px_rgba(11,104,79,0.22)] transition-transform active:scale-[0.98] dark:bg-primary dark:text-[#04211c]">
          <UserPlus className="h-[22px] w-[22px] shrink-0" />{tr("createAccount")}<ArrowRight className="h-5 w-5 shrink-0" />
        </button>
        <button type="button" onClick={() => navigate("/auth/login")} className="flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-full border-[1.5px] border-[#156b55] bg-white px-4 py-2 text-[15.5px] font-semibold leading-tight text-[#156b55] transition-transform active:scale-[0.98] dark:border-primary/50 dark:bg-surface dark:text-primary">
          <LogIn className="h-[19px] w-[19px] shrink-0" />{tr("signInExisting")}
        </button>
      </div>
      <div aria-hidden="true" className="max-h-9 min-h-2 flex-1 lg:hidden" />

      <p className="mt-[clamp(8px,1.6vh,16px)] text-center text-xs leading-relaxed text-[#6b7f8f] dark:text-accent-faint max-lg:hidden">
        <TermsNote text={tr("termsNote")} phrases={TERMS_PHRASES[language] ?? TERMS_PHRASES.en} />
      </p>

      {/* Phones: the footer wave with the handwritten line, closing the page (design). */}
      <PhoneAuthFooter kind="welcome">
        <p className={cn("absolute inset-x-[60px] bottom-[calc(1.2rem+env(safe-area-inset-bottom))] flex items-center justify-center gap-2 text-center text-white", language === "en" ? "whitespace-nowrap font-hand text-[22px] leading-none max-[359px]:text-[17px]" : "text-xs font-medium leading-snug")}>
          <span className="min-w-0">{tr("mwFooter")}</span>
          <Heart aria-hidden="true" className="h-[18px] w-[18px] shrink-0" strokeWidth={1.6} />
        </p>
      </PhoneAuthFooter>
    </AuthLayout>
  );
}
