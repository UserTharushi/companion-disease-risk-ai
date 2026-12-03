import { useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { markOnboardingSeen, hasStartedSession, hasSeenInfoStep, markOnboardingStepDone } from "../lib/session";
import { ArrowLeft, ArrowRight, Bell, Brain, Cpu, MapPin, MapPinPlus, Syringe, type LucideIcon } from "lucide-react";
import { AuthLayout } from "../components/AuthLayout";
import { PhoneArtFooter } from "../components/PhoneAuthFooter";
import { cn } from "../lib/utils";
import { t, useLanguageStore } from "../lib/language";
import { useHistoryBack } from "../lib/use-history-back";
import aiArt from "../assets/images/ob-ai-art.webp";
import clinicsArt from "../assets/images/ob-clinics-art.webp";
import vaxArt from "../assets/images/ob-vax-art.webp";
import aiFoot from "../assets/images/ob-ai-foot.webp";
import aiFootPlain from "../assets/images/ob-ai-foot-plain.webp";
import clinicsFoot from "../assets/images/ob-clinics-foot.webp";
import vaxFoot from "../assets/images/ob-vax-foot.webp";
import petsCutout from "../assets/images/pets-cutout.png";
import deskAi from "../assets/images/ob-desk-ai.webp";
import deskMap from "../assets/images/ob-desk-map.webp";
import deskVax from "../assets/images/ob-desk-vax.webp";
import { Sparkles } from "lucide-react";
import { SolidPaw } from "../components/ui/solid-paw";
import { useIsPhone } from "../lib/use-phone";

/** Desktop ("SathSuwā Smart Pet Care Dashboard.png", right side only): the design's three "What You Can Do" cards,
 *  one per page — its own illustration, title and line, on the card's own tint with the wave at the foot. */
const DESK = [
  { art: deskAi, title: "dob1T", body: "dob1B", from: "#e6f7ee", wave: "#cdeedd", ring: "#d5efe2" },
  { art: deskMap, title: "dob2T", body: "dob2B", from: "#e7f0fd", wave: "#d3e4fb", ring: "#dce8f8" },
  { art: deskVax, title: "dob3T", body: "dob3B", from: "#f0ecfd", wave: "#e5dcfa", ring: "#e6e0f7" },
] as const;

/**
 * The three onboarding slides, after "Before you begin" ("SathSuwā AI Pet Health Onboarding.png",
 * "Nearby Clinics Pet Care Onboarding.png", "Vaccination & Health Tracking Onboarding.png"): step row with Skip, the
 * design's own picture (badge pill set live on it), a white card with the icon disc, a green divider, title and text,
 * the dots, back + Next and the design's footer waves. Sized to the PNGs at screen scale, a step smaller so a slide
 * fits one phone screen. Copy lives in the dictionary so the slides follow the reader's language.
 */
type Slide = {
  titleKey: string; bodyKey: string; badgeKey: string; badgeIcon: LucideIcon; icon: LucideIcon;
  art: string; ratio: number; badgePos: string; foot: string; footPlain: string; base: string; dot?: boolean;
};
const slides: Slide[] = [
  { titleKey: "onbSlide1Title", bodyKey: "onbSlide1Body", badgeKey: "onbSlide1Badge", badgeIcon: Brain, icon: Cpu, art: aiArt, ratio: 560 / 868,
    badgePos: "left-[5.5%] top-[4%]", foot: aiFoot, footPlain: aiFootPlain, base: "#097054", dot: true },
  { titleKey: "g1ObClinicsTitle", bodyKey: "g1ObClinicsBody", badgeKey: "onbSlide2Badge", badgeIcon: MapPin, icon: MapPinPlus, art: clinicsArt, ratio: 584 / 869,
    badgePos: "left-[5%] top-[7%]", foot: clinicsFoot, footPlain: clinicsFoot, base: "#037f69" },
  { titleKey: "onbSlide3Title", bodyKey: "onbSlide3Body", badgeKey: "onbSlide3Badge", badgeIcon: Bell, icon: Syringe, art: vaxArt, ratio: 590 / 868,
    badgePos: "right-[4.5%] top-[6%]", foot: vaxFoot, footPlain: vaxFoot, base: "#0b8064" },
];

export function OnboardingPage() {
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  const en = language === "en";
  // Falls back to the info step when there is no history to pop (refresh,
  // cold launch), so the arrow never silently disappears.
  const { goBack } = useHistoryBack("/auth/info");
  const [step, setStep] = useState(0);
  const isPhone = useIsPhone();
  if (!hasStartedSession()) return <Navigate to="/auth" replace />;
  if (!hasSeenInfoStep()) return <Navigate to="/auth/info" replace />;

  const slide = slides[step];
  const isLast = step === slides.length - 1;
  const progressValue = 33 + ((step + 1) / slides.length) * 33;

  function finish() {
    markOnboardingStepDone();
    markOnboardingSeen();
    navigate("/auth/role");
  }

  if (!isPhone) {
    const d = DESK[step];
    return (
      <AuthLayout back="/auth/info" wide>
        <div className="flex flex-col items-center">
          {/* "What You Can Do" pill, as drawn */}
          <span className="inline-flex items-center gap-3 rounded-full bg-white py-2 pl-2 pr-7 shadow-[0_6px_20px_rgba(14,59,67,0.08)] dark:bg-surface">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#dff3ea] text-[#156b55] dark:bg-primary/20 dark:text-primary"><SolidPaw className="h-6 w-6" /></span>
            <span className={cn("font-extrabold tracking-[-0.01em] text-[#13304a] dark:text-accent", en ? "text-[clamp(22px,1.75vw,30px)]" : "text-[clamp(18px,1.4vw,24px)]")}>{tr("dobWhat")}</span>
          </span>

          <div className="mt-5 flex w-full items-center justify-between text-[14px] text-[#3a5468] dark:text-accent-muted">
            <span className="font-semibold tabular-nums">{tr("dobOf").replace("{n}", String(step + 1)).replace("{t}", String(DESK.length))}</span>
            <button type="button" onClick={finish} className="-my-2 py-2 pl-3 font-semibold text-[#13304a] hover:text-[#156b55] dark:text-accent">{tr("skipAction")}</button>
          </div>

          {/* The card: illustration, title, line, the tinted wave at the foot */}
          <div key={step} className="relative mt-3 w-full overflow-hidden rounded-[28px] border bg-white px-10 pb-16 pt-10 text-center shadow-[0_10px_30px_rgba(14,59,67,0.08)] animate-in dark:border-border dark:bg-surface"
            style={{ borderColor: d.ring, backgroundImage: `linear-gradient(to bottom, ${d.from}, #fbfdfc 85%)` }}>
            <img src={d.art} alt="" aria-hidden="true" className="mx-auto h-[clamp(110px,10vw,150px)] w-auto select-none" />
            <h1 className={cn("mx-auto mt-6 max-w-[30rem] font-extrabold tracking-[-0.01em] text-[#13304a] dark:text-accent", en ? "text-[clamp(26px,2vw,34px)]/[1.2]" : "text-[clamp(20px,1.6vw,27px)]/[1.35]")}>{tr(d.title)}</h1>
            <p className={cn("mx-auto mt-3 max-w-[26rem] text-[#3a5468] dark:text-accent-muted", en ? "text-[clamp(16px,1.15vw,19px)]/[1.55]" : "text-[15px]/[1.6]")}>{tr(d.body)}</p>
            <svg aria-hidden="true" viewBox="0 0 400 60" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-14 w-full dark:opacity-20">
              <path d="M0 34 C 90 6, 170 62, 260 30 S 360 8, 400 22 L400 60 L0 60 Z" fill={d.wave} />
            </svg>
          </div>

          <div className="mt-5 flex justify-center gap-2">
            {DESK.map((_, i) => (
              <button key={i} type="button" onClick={() => setStep(i)} aria-label={`${i + 1} / ${DESK.length}`} aria-current={i === step ? "step" : undefined}
                className={cn("h-2 rounded-full transition-all duration-300", i === step ? "w-8 bg-[#156b55] dark:bg-primary" : "w-4 bg-[#d6ebe2] hover:bg-[#bfdfd1] dark:bg-primary/20")} />
            ))}
          </div>

          {/* Back + Next; the last page says "Let's Get Started", as drawn */}
          <div className="mt-6 flex w-full gap-3">
            <button type="button" onClick={() => (step > 0 ? setStep((s) => s - 1) : goBack())} aria-label={tr("goBack")}
              className="flex h-[60px] w-[64px] shrink-0 items-center justify-center rounded-full bg-[#e3f1eb] text-[#156b55] transition-colors hover:bg-[#d5ebe1] dark:bg-surface dark:text-primary">
              <ArrowLeft className="h-6 w-6" />
            </button>
            <button type="button" onClick={() => (isLast ? finish() : setStep((s) => s + 1))}
              className="flex h-[60px] flex-1 items-center justify-center gap-3 rounded-full bg-[#156b55] text-[clamp(17px,1.3vw,21px)] font-semibold text-white shadow-[0_10px_22px_rgba(21,107,85,0.28)] transition-colors hover:bg-[#0f5545] active:scale-[0.99] dark:bg-primary dark:text-[#04211c]">
              {isLast ? <Sparkles className="h-6 w-6" /> : null}{isLast ? tr("dobStart") : tr("dobNext")}<ArrowRight className="h-6 w-6" />
            </button>
          </div>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout back="/auth/info" roundBack phoneMui="reset" fillMobile phoneLanguageOnly>
      <div className="relative flex flex-1 animate-slide-up flex-col">
        {/* Step row: "Step 2 of 3" · Skip, then the bar */}
        <div className="mt-2 flex items-center justify-between text-[13px] text-[#3a5468] dark:text-accent-muted">
          <span>{tr("onboardingStepLabel")}</span>
          <button type="button" onClick={finish} className="-my-2 py-2 pl-3 font-semibold text-[#13304a] hover:text-[#156b55] dark:text-accent">{tr("skipAction")}</button>
        </div>
        <div className="mt-2 h-[5px] overflow-hidden rounded-full bg-[#e2efea] dark:bg-primary/15">
          <div className="h-full rounded-full bg-[#156b55] transition-[width] duration-500 dark:bg-primary" style={{ width: `${progressValue}%` }} />
        </div>

        {/* The design's picture, full width on phones; the badge pill set live on it */}
        <div className="relative -mx-5 mt-3 lg:mx-0 lg:mt-5 lg:overflow-hidden lg:rounded-[24px]">
          <div className="relative w-full" style={{ aspectRatio: `${1 / slide.ratio}` }}>
            <img key={slide.art} src={slide.art} alt={tr(slide.titleKey)} className="absolute inset-0 h-full w-full select-none animate-in dark:hidden"
              style={{ WebkitMaskImage: "linear-gradient(to bottom, transparent, #000 6%)", maskImage: "linear-gradient(to bottom, transparent, #000 6%)" }} />
            <img src={petsCutout} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-2 left-1/2 hidden w-[62%] -translate-x-1/2 select-none dark:block" />
            <span className={cn("absolute inline-flex max-w-[60%] items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12px] font-medium leading-tight text-[#156b55] shadow-[0_4px_14px_rgba(14,59,67,0.10)] dark:bg-surface dark:text-primary", slide.badgePos)}>
              <slide.badgeIcon className="h-4 w-4 shrink-0" />
              <span className="min-w-0">{tr(slide.badgeKey)}</span>
              {slide.dot ? <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#22c55e]" /> : null}
            </span>
          </div>
        </div>

        {/* Card: icon disc | green divider | title + text */}
        <div className="relative z-10 -mt-2 flex items-stretch gap-3.5 rounded-[20px] bg-white px-3.5 py-4 shadow-[0_6px_22px_rgba(14,59,67,0.08)] dark:bg-surface">
          <span aria-hidden="true" className="flex h-[60px] w-[60px] shrink-0 items-center justify-center self-start rounded-full bg-[#e2f5ec] text-[#156b55] dark:bg-primary/20 dark:text-primary">
            <slide.icon className="h-7 w-7" strokeWidth={2} />
          </span>
          <span aria-hidden="true" className="w-[2px] shrink-0 rounded-full bg-[#156b55] dark:bg-primary" />
          <div className="min-w-0 flex-1">
            <h1 className={cn("font-bold tracking-[-0.01em] text-[#13304a] dark:text-accent", en ? "text-[19px]/[1.2]" : "text-[16px]/[1.35]")}>{tr(slide.titleKey)}</h1>
            <p className={cn("mt-1.5 text-[#3a5468] dark:text-accent-muted", en ? "text-[12.5px]/[1.5]" : "text-[12px]/[1.5]")}>{tr(slide.bodyKey)}</p>
          </div>
        </div>

        {/* Dots */}
        <div className="mt-3.5 flex justify-center gap-2">
          {slides.map((_, i) => (
            <button key={i} type="button" onClick={() => setStep(i)} aria-label={`${i + 1} / ${slides.length}`} aria-current={i === step ? "step" : undefined}
              className={cn("h-[7px] rounded-full transition-all duration-300", i === step ? "w-7 bg-[#156b55] dark:bg-primary" : "w-4 bg-[#d6ebe2] hover:bg-[#bfdfd1] dark:bg-primary/20")} />
          ))}
        </div>

        {/* Back + Next / Continue */}
        <div className="mt-4 flex gap-3">
          <button type="button" onClick={() => (step > 0 ? setStep((s) => s - 1) : goBack())} aria-label={tr("goBack")}
            className="flex h-[46px] w-[52px] shrink-0 items-center justify-center rounded-[18px] bg-[#e3f1eb] text-[#156b55] shadow-[0_3px_10px_rgba(14,59,67,0.06)] active:scale-[0.97] dark:bg-surface dark:text-primary">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <button type="button" onClick={() => (isLast ? finish() : setStep((s) => s + 1))}
            className="flex h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-[#156b55] text-[16px] font-semibold text-white shadow-[0_8px_18px_rgba(11,104,79,0.25)] transition-transform hover:bg-[#0f5545] active:scale-[0.98] dark:bg-primary dark:text-[#04211c]">
            {isLast ? tr("continueAction") : tr("nextAction")}
            <ArrowRight className="h-5 w-5" />
          </button>
        </div>

        <div aria-hidden="true" className="min-h-3 flex-1" />
        <PhoneArtFooter art={slide.foot} plain={slide.footPlain} base={slide.base} english={en} />
      </div>
    </AuthLayout>
  );
}
