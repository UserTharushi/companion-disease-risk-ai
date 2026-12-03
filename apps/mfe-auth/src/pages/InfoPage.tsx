import type { ReactNode } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { hasStartedSession, markInfoSeen } from "../lib/session";
import { ArrowRight, ShieldCheck, Sparkles, Stethoscope, TriangleAlert, WandSparkles } from "lucide-react";
import { AuthLayout } from "../components/AuthLayout";
import { AuthBackLink } from "../components/BackButton";
import { PhoneArtFooter } from "../components/PhoneAuthFooter";
import { HeadingStroke } from "./RoleSelectionPage";
import { cn } from "../lib/utils";
import infoArt from "../assets/images/ob-info-art.webp";
import infoFoot from "../assets/images/ob-info-foot.webp";
import petsCutout from "../assets/images/pets-cutout.png";
import roleShieldArt from "../assets/images/role-shield-art.webp";
import { t, useLanguageStore } from "../lib/language";

/**
 * "Learn more about our approach" (from the role page, the welcome page's decision-support card and the sign-in
 * note). Laid out like the role page: the same artwork behind the header with the heading beside the pets, then the
 * three points as cards (decision support with the role page's shield, how it works, always consult a vet), a step
 * indicator and the green Continue. NFR1: the decision-support notice is shown in the reader's own language.
 */
export function InfoPage() {
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  if (!hasStartedSession()) return <Navigate to="/auth" replace />;
  const en = language === "en";
  const go = () => { markInfoSeen(); navigate("/auth/onboarding"); };

  const steps = (className?: string) => (
    <div className={cn("flex items-center gap-3", className)} aria-label={tr("infoStepLabel")}>
      <span className="shrink-0 text-[12px] font-semibold text-[#156b55] dark:text-primary">{tr("infoStepLabel")}</span>
      <span aria-hidden="true" className="grid flex-1 grid-cols-3 gap-1.5">
        {[0, 1, 2].map((i) => <span key={i} className={cn("h-1.5 rounded-full", i === 0 ? "bg-[#156b55] dark:bg-primary" : "bg-[#d8ece3] dark:bg-primary/15")} />)}
      </span>
    </div>
  );

  const point = (lead: ReactNode, title: string, body: string, tone: "white" | "amber" = "white", desk = false) => (
    <div className={cn("flex items-start rounded-[20px]", desk ? "gap-5 px-5 py-4" : "gap-3.5 px-3.5 py-3",
      tone === "amber" ? "bg-[#fff6e9] dark:bg-warning/10" : "bg-white shadow-[0_4px_18px_rgba(14,59,67,0.08)] dark:bg-surface")}>
      {lead}
      <span className={cn("min-w-0 flex-1", desk ? "pt-1" : "pt-0.5")}>
        <span className={cn("block font-bold", tone === "amber" ? "text-[#8a4b08] dark:text-warning-fg" : "text-[#13304a] dark:text-accent",
          desk ? "text-[17px]/[1.3]" : en ? "text-[15px]/[1.3]" : "text-[14px]/[1.35]")}>{title}</span>
        <span className={cn("mt-1 block", tone === "amber" ? "text-[#8a5a1f] dark:text-warning-fg" : "text-[#3a5468] dark:text-accent-muted",
          desk ? "text-[14px]/[1.45]" : "text-[12.5px]/[1.4]")}>{body}</span>
      </span>
    </div>
  );
  const disc = (icon: ReactNode, amber = false, desk = false) => (
    <span aria-hidden="true" className={cn("flex shrink-0 items-center justify-center rounded-full", desk ? "h-16 w-16" : "h-14 w-14",
      amber ? "bg-[#fde7c6] text-[#b45309] dark:bg-warning/20 dark:text-warning-fg" : "bg-[#d6f4e5] text-[#156b55] dark:bg-primary/20 dark:text-primary")}>{icon}</span>
  );

  return (
    <AuthLayout wide phoneMui="reset" fillMobile back="/auth" roundBack phoneLanguageOnly>
      {/* ─── Phones ("SathSuwā Pet Health Onboarding.png"): step and heading beside the design's dog, cat and shield,
          three cards (icon | green divider | title + text; the last one amber), the button and the footer waves. ─── */}
      <div className="relative flex flex-1 animate-slide-up flex-col lg:hidden">
        <div className="relative -mx-5 mt-1" style={{ aspectRatio: `${868 / 492}` }}>
          <img src={infoArt} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full select-none dark:hidden"
            style={{ WebkitMaskImage: "linear-gradient(to bottom, transparent, #000 4%)", maskImage: "linear-gradient(to bottom, transparent, #000 4%)" }} />
          <img src={petsCutout} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-1 right-1 hidden w-[50%] select-none dark:block" />
          <div className="absolute inset-y-0 left-[5%] w-[40%] pt-[2.4%]">
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#3a5468] dark:text-accent-muted">{tr("infoStepLabel")}</p>
            <div aria-hidden="true" className="mt-[1.6vw] h-[4px] w-[160%] max-w-[160%] overflow-hidden rounded-full bg-[#e2efea] dark:bg-primary/15"><div className="h-full w-1/3 rounded-full bg-[#156b55] dark:bg-primary" /></div>
            <h1 className={cn("mt-[6.5vw] font-bold tracking-[-0.02em] text-[#13304a] dark:text-accent", en ? "text-[min(7vw,28px)]/[1.1]" : language === "ta" ? "text-[min(4.1vw,17px)]/[1.35]" : "text-[min(4.6vw,19px)]/[1.35]")}>{tr("beforeYouBegin")}</h1>
            <p className={cn("mt-[2.2vw] text-[#3a5468] dark:text-accent-muted", en ? "text-[min(3.1vw,12.5px)]/[1.35]" : "line-clamp-5 text-[11px]/[1.4]")}>{tr("g1ObInfoSub")}</p>
            <svg aria-hidden="true" viewBox="0 0 120 10" className="mt-[2vw] h-2 w-[26vw] max-w-[110px] text-[#156b55] dark:text-primary">
              <path d="M2 8 C 30 2, 80 0.5, 118 4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
          </div>
        </div>

        <div className="mt-1 space-y-2.5">
          {([
            [ShieldCheck, "decisionSupportTitle", "decisionSupportBody", false],
            [WandSparkles, "howItWorksTitle", "howItWorksBody", false],
            [TriangleAlert, "alwaysConsultTitle", "alwaysConsultBody", true],
          ] as const).map(([Icon, title, body, amber]) => (
            <div key={title} className={cn("flex items-stretch gap-3 rounded-[18px] px-3 py-3", amber ? "border border-[#f3d79c] bg-[#fff6e1] dark:border-warning/30 dark:bg-warning/10" : "bg-white shadow-[0_4px_18px_rgba(14,59,67,0.07)] dark:bg-surface")}>
              <span aria-hidden="true" className={cn("flex h-[52px] w-[52px] shrink-0 items-center justify-center self-center rounded-full", amber ? "text-[#e0a21a] dark:text-warning-fg" : "bg-[#e4f5ed] text-[#156b55] dark:bg-primary/20 dark:text-primary")}>
                <Icon className={amber ? "h-9 w-9" : "h-7 w-7"} strokeWidth={amber ? 2.2 : 2} />
              </span>
              <span aria-hidden="true" className={cn("w-[2px] shrink-0 rounded-full", amber ? "bg-[#d98a1c]" : "bg-[#156b55] dark:bg-primary")} />
              <span className="min-w-0 flex-1 py-0.5">
                <span className={cn("block font-bold", amber ? "text-[#c15b0c] dark:text-warning-fg" : "text-[#13304a] dark:text-accent", en ? "text-[14px]/[1.3]" : "text-[13px]/[1.35]")}>{tr(title)}</span>
                <span className={cn("mt-1 block text-[12px]/[1.45]", amber ? "text-[#b5600f] dark:text-warning-fg" : "text-[#3a5468] dark:text-accent-muted")}>{tr(body)}</span>
              </span>
            </div>
          ))}
        </div>

        <button type="button" onClick={go} className="mt-4 flex min-h-[46px] w-full shrink-0 items-center justify-center gap-2.5 rounded-full bg-[#156b55] px-5 py-2 text-center text-[16px]/[1.25] font-semibold text-white shadow-[0_8px_18px_rgba(11,104,79,0.25)] transition-transform active:scale-[0.98] dark:bg-primary dark:text-[#04211c]">
          {tr("understandContinue")}
          <ArrowRight className="h-5 w-5 shrink-0" />
        </button>
        <div aria-hidden="true" className="min-h-3 flex-1" />
        <PhoneArtFooter art={infoFoot} plain={infoFoot} base="#0a745c" english={en} />
      </div>

      {/* ─── Desktop: the role page's desktop pattern ─── */}
      <div className="animate-slide-up max-lg:hidden">
        <AuthBackLink fallback="/auth" className="!absolute left-[5vw] top-[clamp(20px,1.9vw,34px)] !my-0 !min-h-10 rounded-full border border-[#e3ece9] bg-white !px-4 font-medium text-[#13304a] shadow-[0_2px_10px_rgba(14,59,67,0.06)] hover:bg-[#f2faf7] dark:border-border dark:bg-surface dark:text-accent" />
        {steps("mx-auto mb-5 max-w-[360px]")}
        <div className="text-center">
          <h1 className="text-[clamp(28px,2.2vw,36px)]/[1.15] font-bold tracking-tight text-[#13304a] dark:text-accent">{tr("beforeYouBegin")}</h1>
          <p className="mt-2 text-[clamp(14px,1.05vw,17px)] text-[#3a5468] dark:text-accent-muted">{tr("reviewGuidance")}</p>
          <HeadingStroke className="mx-auto mt-2.5 w-16" />
        </div>
        <div className="mt-5 space-y-3">
          {point(<img src={roleShieldArt} alt="" aria-hidden="true" className="h-16 w-16 shrink-0 select-none" />, tr("decisionSupportTitle"), tr("decisionSupportBody"), "white", true)}
          {point(disc(<Sparkles className="h-7 w-7" />, false, true), tr("howItWorksTitle"), tr("howItWorksBody"), "white", true)}
          {point(disc(<Stethoscope className="h-7 w-7" />, true, true), tr("alwaysConsultTitle"), tr("alwaysConsultBody"), "amber", true)}
        </div>
        <button type="button" onClick={go} className="mt-6 flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#156b55] text-[16px] font-semibold text-white shadow-[0_8px_20px_rgba(27,111,94,0.25)] transition-transform hover:bg-[#0f5545] active:scale-[0.98] dark:bg-primary dark:text-[#04211c]">
          {tr("understandContinue")}
          <ArrowRight className="h-5 w-5" />
        </button>
      </div>
    </AuthLayout>
  );
}
