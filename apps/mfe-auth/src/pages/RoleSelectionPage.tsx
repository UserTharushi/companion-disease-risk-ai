import { useState } from "react";
import { useNavigate, Navigate, Link } from "react-router-dom";
import { saveSelectedRole, hasStartedSession, markRoleStepDone } from "../lib/session";
import { PawPrint, Stethoscope, Check, ArrowRight, Info } from "lucide-react";
import { AuthLayout } from "../components/AuthLayout";
import { AuthBackLink } from "../components/BackButton";
import { SignupSteps } from "../components/SignupSteps";
import { Button } from "../components/ui/button";
import { cn } from "../lib/utils";
import { SolidPaw } from "../components/ui/solid-paw";
import roleHeroArt from "../assets/images/role-hero-design.webp";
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
 * Phones follow "SathSuwā Role Selection Screen.png": the design's own artwork
 * (mint swooshes, the dog and cat over a wave) behind the top bar and heading,
 * then the two role cards and the decision-support card in the same card style.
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
      <span>{tr("vetSignupNeedsApproval")}</span>
    </div>
  );

  return (
    <AuthLayout wide back="/auth" phoneArt={roleHeroArt} phoneLanguageOnly snugPhone fillMobile>
      {/* ─── Phones ─── */}
      <div className="relative flex flex-1 animate-slide-up flex-col lg:hidden">
        {/* Lined up with the artwork: the heading sits left of the dog and cat, the cards start under the wave. */}
        <div className="min-h-[calc(50.4vw-74px)] pb-3 pr-[46%]">
          <h1 className={cn("mt-6 font-bold tracking-tight text-[#0b4034] [text-wrap:balance] dark:text-accent", language === "en" ? "text-[18px]/[1.2]" : "text-[16px]/[1.3]")}>{tr("rgChooseTitle")}</h1>
          <p className="mt-1 max-w-[44vw] text-[12.5px]/[1.35] text-[#3a4a6b] dark:text-accent-muted">{tr("rgChooseSub")}</p>
          <HeadingStroke className="mt-1" />
        </div>

        <div role="radiogroup" aria-label={tr("rgChooseTitle")} className="space-y-3">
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
                  "relative flex w-full items-center gap-3 overflow-hidden rounded-[18px] py-3 pl-3 pr-3.5 text-left transition-[colors,transform] active:scale-[0.99]",
                  active
                    ? "border-2 border-[#248c60] bg-gradient-to-r from-[#eaf8f1] to-[#f3fbf7] dark:border-primary dark:from-primary/10 dark:to-primary/5"
                    : "border-2 border-transparent bg-white shadow-[0_4px_18px_rgba(14,59,67,0.07)] dark:bg-surface",
                )}
              >
                {active && <SolidPaw className="pointer-events-none absolute right-[19%] top-2.5 h-6 w-6 rotate-12 text-[#d3efe2] dark:text-primary/20" />}
                {vet ? (
                  <img src={roleVetArt} alt="" aria-hidden="true" className="h-[54px] w-[54px] shrink-0 select-none" />
                ) : (
                  <span className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full bg-[#d6f4e5] dark:bg-primary/15">
                    <SolidPaw className="h-8 w-8 text-[#03643d] dark:text-primary" />
                  </span>
                )}
                <span className="relative min-w-0 flex-1">
                  <span className={cn("block text-[15px] font-semibold", active ? "text-[#053d31]" : "text-[#0d2a4a]", "dark:text-accent")}>{tr(role.titleKey)}</span>
                  <span className="mt-0.5 block text-[12.5px]/[1.35] text-[#3a4a6b] dark:text-accent-muted">{tr(role.id === "veterinarian" ? "rgVetDesc" : "rgOwnerDesc")}</span>
                </span>
                <span className={cn("relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full", active ? "bg-[#087f4d] text-white dark:bg-primary" : "border-2 border-[#a6adc1] bg-white dark:border-border-strong dark:bg-surface")}>
                  {active && <Check className="h-4 w-4" strokeWidth={3} />}
                </span>
              </button>
            );
          })}

          {/* Mandatory decision-support notice — the design's third card (information, so no radio). */}
          <div className="flex items-start gap-3 rounded-[18px] bg-white py-3 pl-3 pr-3.5 shadow-[0_4px_18px_rgba(14,59,67,0.07)] dark:bg-surface">
            <img src={roleShieldArt} alt="" aria-hidden="true" className="h-[54px] w-[54px] shrink-0 select-none" />
            <div className="min-w-0">
              <p className="text-[14.5px] font-semibold text-[#0d2a4a] dark:text-accent">{tr("decisionSupportTitle")}</p>
              <p className={cn("mt-0.5 text-[12.5px]/[1.4] text-[#3a4a6b] dark:text-accent-muted", language === "en" ? "line-clamp-3" : "line-clamp-2")}>{tr("decisionSupportBody")}</p>
              <Link to="/auth/info" className="inline-flex items-center gap-1 py-1.5 text-[13px] font-semibold text-[#086338] underline underline-offset-2 dark:text-primary">{tr("howItWorksLink")}<ArrowRight className="h-4 w-4" /></Link>
            </div>
          </div>
        </div>

        {vetNote}

                <button type="button" onClick={handleContinue} className="mt-5 flex h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#1b6f5e] text-[15px] font-semibold text-white shadow-[0_6px_14px_rgba(27,111,94,0.25)] transition-transform active:scale-[0.98] dark:bg-primary">
          {tr("continueAction")}
          <ArrowRight className="h-5 w-5" />
        </button>

        <p className="mt-2 text-center text-[13.5px] text-[#283469] dark:text-accent-subtle">
          {tr("alreadyHaveAccount")}{" "}
          <Link to="/auth/login" className="inline-block py-2 pl-1 font-semibold text-[#0b653c] dark:text-primary">{tr("signIn")}</Link>
        </p>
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
                  <span className={cn("flex h-16 w-16 shrink-0 items-center justify-center rounded-full", active ? "bg-[#1b6f5e] text-white" : "bg-[#d6f4e5] text-[#03643d]", "dark:bg-primary/20 dark:text-primary")}>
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

        <Button className="mt-5 h-[52px] w-full rounded-full bg-[#1b6f5e] text-[16px] font-semibold shadow-[0_8px_20px_rgba(27,111,94,0.25)] transition-transform hover:bg-[#155a4c] active:scale-[0.98] dark:bg-primary" onClick={handleContinue}>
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
