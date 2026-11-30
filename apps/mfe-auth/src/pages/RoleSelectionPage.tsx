import { useState } from "react";
import { useNavigate, Navigate, Link } from "react-router-dom";
import { saveSelectedRole, hasStartedSession, markRoleStepDone } from "../lib/session";
import { PawPrint, Stethoscope, Check, ArrowRight, Info } from "lucide-react";
import { AuthLayout } from "../components/AuthLayout";
import { AuthBackLink } from "../components/BackButton";
import { SignupSteps } from "../components/SignupSteps";
import { Button } from "../components/ui/button";
import { cn } from "../lib/utils";
import { PhoneAuthFooter } from "../components/PhoneAuthFooter";
import { SolidPaw } from "../components/ui/solid-paw";
import roleHeroArt from "../assets/images/role-hero-mui.webp";
import vetMui from "../assets/images/role-vet-mui.webp";
import shieldMui from "../assets/images/role-shield-mui.webp";
import roleVetArt from "../assets/images/role-vet-art.webp";
import roleShieldArt from "../assets/images/role-shield-art.webp";
import { t, useLanguageStore } from "../lib/language";

const roles = [
  { id: "pet-owner", titleKey: "rolePetOwnerTitle", descKey: "rolePetOwnerDesc", icon: PawPrint },
  { id: "veterinarian", titleKey: "roleVetTitle", descKey: "roleVetDesc", icon: Stethoscope },
];

/** The short green brush stroke under the phone headings (designs). */
export function HeadingStroke({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 120 10" className={cn("h-2 w-[64px] text-[#0f8a52] dark:text-primary", className)}>
      <path d="M2 7 C 30 1.5, 75 0.5, 118 5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * First step of signing up (splash → role → form).
 *
 * The flow used to be splash → disclaimer page → three-slide carousel → role →
 * form: four screens before the form, with the carousel repeating the splash
 * page's feature list. The decision-support notice is mandatory, so it is kept
 * here in short form; the full introduction is one tap away ("How it works").
 *
 * Phones follow "SathSuwā Pet Role Selection MUI.png": the design's own artwork
 * behind the top bar and heading, the two role cards, the decision-support card
 * (its ring opens the explanation; it isn't a role that can be picked), Continue
 * and the green waves.
 */
export function RoleSelectionPage() {
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  const [selectedRole, setSelectedRole] = useState("pet-owner");
  if (!hasStartedSession()) return <Navigate to="/auth" replace />;

  const vetSelected = selectedRole === "veterinarian";

  function handleContinue() {
    saveSelectedRole(selectedRole);
    markRoleStepDone();
    navigate("/auth/register");
  }

  const vetNote = vetSelected && (
    <div className="mt-3 flex items-start gap-3 rounded-2xl bg-info-light p-4 text-sm text-info-fg sm:text-[13px]">
      <Info className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{tr("vetSignupNeedsApproval")} <Link to="/auth/login" className="inline-block py-1 font-semibold underline underline-offset-2 lg:hidden">{tr("signIn")}</Link></span>
    </div>
  );

  return (
    <AuthLayout wide phoneArt={roleHeroArt} phoneMui="role" fillMobile>
      {/* ─── Phones ─── */}
      <div className="relative flex flex-1 animate-slide-up flex-col lg:hidden">
        {/* Lined up with the artwork: the heading sits left of the dog and cat, the cards start under the wave. */}
        <div className="min-h-[calc(68vw-63px)] pb-3 pr-[46%] pt-[10.6vw]">
          <h1 className={cn("font-brand font-bold text-[#07503c] dark:text-accent", language === "en" ? "whitespace-pre-line text-[clamp(22px,6.9vw,56px)]/[1.1] tracking-[-0.02em]" : language === "ta" ? "text-[clamp(15px,4.3vw,34px)]/[1.35]" : "text-[clamp(15px,4.6vw,34px)]/[1.35] [text-wrap:balance]")}>{tr("rgChooseTitle")}</h1>
          <p className="mt-[2.4vw] max-w-[39vw] text-[clamp(12px,3.3vw,22px)]/[1.33] text-[#55596f] dark:text-accent-muted">{tr("rgChooseSub")}</p>
          <span aria-hidden="true" className="mt-[2vw] block h-[3.5px] w-9 rounded-full bg-[#1f9a63] dark:bg-primary" />
        </div>

        <div role="radiogroup" aria-label={tr("rgChooseTitle").replace("\n", " ")} className="space-y-[clamp(12px,1.9vh,18px)]">
          {roles.map((role) => {
            const active = selectedRole === role.id;
            const vet = role.id === "veterinarian";
            return (
              <button
                key={role.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setSelectedRole(role.id)}
                className={cn(
                  "relative flex min-h-[91px] w-full items-center gap-3.5 rounded-[20px] border-[1.5px] px-3.5 py-2.5 text-left transition-[colors,transform] active:scale-[0.99]",
                  active
                    ? "border-[#0a7d50] bg-[#ecf9f1] dark:border-primary dark:bg-primary/10"
                    : "border-transparent bg-white shadow-[0_4px_18px_rgba(14,59,67,0.08)] dark:bg-surface",
                )}
              >
                {vet ? (
                  <img src={vetMui} alt="" aria-hidden="true" className="h-16 w-16 shrink-0 select-none" />
                ) : (
                  <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#d7f4e3] dark:bg-primary/15">
                    <SolidPaw className="h-10 w-10 text-[#156b55] dark:text-primary" />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className={cn("block font-bold text-[#17232c] dark:text-accent", language === "en" ? "text-[16.5px]/[1.25]" : "text-[15px]/[1.3]")}>{tr(role.titleKey)}</span>
                  <span className="mt-1 block pr-3 text-[13px]/[1.32] text-[#55596f] dark:text-accent-muted">{tr(vet ? "rgVetDesc" : "rgOwnerDesc")}</span>
                </span>
                <span className={cn("flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full", active ? "bg-[#087a4b] text-white dark:bg-primary" : "border-[1.5px] border-[#6a7086] dark:border-border-strong")}>
                  {active && <Check className="h-4 w-4" strokeWidth={3} />}
                </span>
              </button>
            );
          })}

          {/* Mandatory decision-support notice — the design's third card. */}
          <Link to="/auth/info" className="block rounded-[20px] bg-white px-3.5 py-2.5 shadow-[0_4px_18px_rgba(14,59,67,0.08)] dark:bg-surface">
            <span className="flex items-start gap-3.5">
              <img src={shieldMui} alt="" aria-hidden="true" className="h-16 w-16 shrink-0 select-none" />
              <span className="min-w-0 flex-1 pt-1">
                <span className={cn("block font-bold text-[#17232c] dark:text-accent", language === "en" ? "text-[13.5px]/[1.3]" : "text-[13px]/[1.35]")}>{tr("decisionSupportTitle")}.</span>
                <span className="mt-1 block text-[12.5px]/[1.3] text-[#55596f] dark:text-accent-muted">{tr("rgDecisionSub")}</span>
              </span>
              <span aria-hidden="true" className="mt-[18px] flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#6a7086] text-[#6a7086] dark:border-border-strong dark:text-accent-subtle"><Info className="h-3.5 w-3.5 [&>circle]:hidden" strokeWidth={2.6} /></span>
            </span>
            {/* Its own row under the text, running to the card's edge, so the link stays on one line (EN) as drawn. */}
            <span className={cn("mt-1.5 flex items-center gap-1.5 pb-1 pl-[78px] text-[12px] font-medium text-[#0b6a3f] dark:text-primary", language === "en" && "whitespace-nowrap")}>
              <span className="underline underline-offset-2">{tr("rgLearnMore")}</span><ArrowRight className="h-4 w-4 shrink-0" />
            </span>
          </Link>
        </div>

        {vetNote}

        <div aria-hidden="true" className="max-h-10 min-h-3 flex-1" />
        <button type="button" onClick={handleContinue} className="flex h-[49px] w-full shrink-0 items-center justify-center gap-3 rounded-full bg-[#156b55] text-[17px] font-semibold text-white shadow-[0_8px_18px_rgba(11,104,79,0.25)] transition-transform active:scale-[0.98] dark:bg-primary dark:text-[#04211c]">
          {tr("continueAction")}
          <ArrowRight className="h-5 w-5" />
        </button>
        <div aria-hidden="true" className="max-h-10 min-h-3 flex-1" />
        <PhoneAuthFooter kind="role" />
      </div>

      {/* ─── Desktop ("SathSuwā Pet Care Role Selection.png") ─── */}
      {/* not `relative`: "Go back" sits up in the header row, beside the language pill's row (design) */}
      <div className="animate-slide-up max-lg:hidden">
        <AuthBackLink fallback="/auth" className="!absolute left-[5vw] top-[clamp(20px,1.9vw,34px)] !my-0 !min-h-10 rounded-full border border-[#e3ece9] bg-white !px-4 font-medium text-[#0e3b43] shadow-[0_2px_10px_rgba(14,59,67,0.06)] hover:bg-[#f2faf7] dark:border-border dark:bg-surface dark:text-accent" />
        <SignupSteps step={1} label={tr("signupStep1")} />
        <div className="text-center">
          <h1 className="text-[clamp(28px,2.2vw,36px)]/[1.15] font-bold tracking-tight text-[#0e3b43] dark:text-accent">{tr("selectYourRole")}</h1>
          <p className="mt-2 text-[clamp(14px,1.05vw,17px)] text-[#3a5466] dark:text-accent-muted">{tr("roleChooseAccountType")}</p>
          <HeadingStroke className="mx-auto mt-2.5 w-16" />
        </div>

        <div role="radiogroup" aria-label={tr("selectYourRole")} className="mt-5 space-y-3">
          {roles.map((role) => {
            const active = selectedRole === role.id;
            const vet = role.id === "veterinarian";
            return (
              <button
                key={role.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setSelectedRole(role.id)}
                className={cn(
                  "relative flex w-full items-center gap-5 overflow-hidden rounded-[20px] px-5 py-3.5 text-left transition-[colors,transform] active:scale-[0.99]",
                  active
                    ? "border-2 border-[#248c60] bg-gradient-to-r from-[#eaf8f1] to-[#f5fbf8] shadow-[0_6px_20px_rgba(27,111,94,0.10)] dark:border-primary dark:from-primary/10 dark:to-primary/5"
                    : "border-2 border-transparent bg-white shadow-[0_4px_18px_rgba(14,59,67,0.07)] hover:border-[#bfe3d2] dark:bg-surface",
                )}
              >
                {active && <SolidPaw className="pointer-events-none absolute right-[15%] top-1/2 h-9 w-9 -translate-y-1/2 rotate-12 text-[#d3efe2] dark:text-primary/20" />}
                {vet ? (
                  <img src={roleVetArt} alt="" aria-hidden="true" className="h-16 w-16 shrink-0 select-none" />
                ) : (
                  <span className={cn("flex h-16 w-16 shrink-0 items-center justify-center rounded-full", active ? "bg-[#156b55] text-white" : "bg-[#d6f4e5] text-[#03643d]", "dark:bg-primary/20 dark:text-primary")}>
                    <SolidPaw className="h-8 w-8" />
                  </span>
                )}
                <span className="relative min-w-0 flex-1">
                  <span className="block text-[17px] font-semibold text-[#0d2a4a] dark:text-accent">{tr(role.titleKey)}</span>
                  <span className="mt-1 block text-[14px] leading-snug text-[#3a4a6b] dark:text-accent-muted">{tr(role.descKey)}</span>
                </span>
                <span className={cn("relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full", active ? "bg-[#087f4d] text-white dark:bg-primary" : "border-2 border-[#a6adc1] bg-white dark:border-border-strong dark:bg-surface")}>
                  {active && <Check className="h-[18px] w-[18px]" strokeWidth={3} />}
                </span>
              </button>
            );
          })}
        </div>

        {vetNote}

        {/* Mandatory decision-support notice: information, not a role, so no radio (the design draws one). */}
        <div className="mt-3 flex items-start gap-5 rounded-[20px] bg-[#eef6f3] px-5 py-3.5 dark:bg-surface-tertiary">
          <img src={roleShieldArt} alt="" aria-hidden="true" className="h-16 w-16 shrink-0 select-none" />
          <div className="min-w-0 text-[14px]">
            <p className="text-[17px] font-semibold text-[#0d2a4a] dark:text-accent">{tr("decisionSupportTitle")}</p>
            <p className="mt-1 leading-snug text-[#3a4a6b] dark:text-accent-muted">{tr("decisionSupportBody")}</p>
            <Link to="/auth/info" className="mt-1 inline-flex items-center gap-1 py-1 font-semibold text-[#086338] hover:underline dark:text-primary">{tr("howItWorksLink")}<ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>

        <Button className="mt-5 h-[52px] w-full rounded-full bg-[#156b55] text-[16px] font-semibold shadow-[0_8px_20px_rgba(27,111,94,0.25)] transition-transform hover:bg-[#0f5545] active:scale-[0.98] dark:bg-primary" onClick={handleContinue}>
          {tr("continueAction")}
          <ArrowRight className="h-5 w-5" />
        </Button>

        <p className="mt-2 text-center text-[15px] text-[#3a4a6b] dark:text-accent-subtle">
          {tr("alreadyHaveAccount")}{" "}
          <Link to="/auth/login" className="inline-block py-2 font-semibold text-[#0b653c] hover:underline dark:text-primary">{tr("signIn")}</Link>
        </p>
      </div>
    </AuthLayout>
  );
}
