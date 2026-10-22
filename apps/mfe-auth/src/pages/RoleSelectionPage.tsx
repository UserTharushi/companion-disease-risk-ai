import { useState } from "react";
import { useNavigate, Navigate, Link } from "react-router-dom";
import { saveSelectedRole, hasStartedSession, markRoleStepDone } from "../lib/session";
import { PawPrint, Stethoscope, Check, ArrowRight, Info, ShieldCheck } from "lucide-react";
import { AuthLayout } from "../components/AuthLayout";
import { AuthBackLink } from "../components/BackButton";
import { SignupSteps } from "../components/SignupSteps";
import { Button } from "../components/ui/button";
import { cn } from "../lib/utils";
import petsCutout from "../assets/images/pets-cutout.png";
import { t, useLanguageStore } from "../lib/language";

const roles = [
  { id: "pet-owner", titleKey: "rolePetOwnerTitle", descKey: "rolePetOwnerDesc", icon: PawPrint },
  { id: "veterinarian", titleKey: "roleVetTitle", descKey: "roleVetDesc", icon: Stethoscope },
];

/**
 * First step of signing up (splash → role → form).
 *
 * The flow used to be splash → disclaimer page → three-slide carousel → role →
 * form: four screens before the form, with the carousel repeating the splash
 * page's feature list. The decision-support notice is mandatory, so it is kept
 * here in short form; the full introduction is one tap away ("How it works").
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

  return (
    <AuthLayout wide>
      <div className="relative animate-slide-up">
        {/* Phones: the retriever and cat beside the steps (design). */}
        <img src={petsCutout} alt="" aria-hidden="true" className="pointer-events-none absolute -right-4 -top-4 w-[48%] max-w-[220px] lg:hidden" />
        <AuthBackLink fallback="/auth" className="!mb-3 sm:!mb-5" />
        <SignupSteps step={1} label={tr("signupStep1")} uppercase />
        <h1 className="relative mt-4 text-[23px]/[1.2] font-bold tracking-tight text-[#0e3b43] dark:text-accent lg:mt-0 lg:text-[26px]/[1.2]">{tr("selectYourRole")}</h1>
        <p className="mt-1.5 text-[14px] text-accent-subtle sm:text-[15px]">{tr("roleChooseAccountType")}</p>

        <div role="radiogroup" aria-label={tr("selectYourRole")} className="mt-5 space-y-3">
          {roles.map((role) => {
            const active = selectedRole === role.id;
            return (
              <button
                key={role.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setSelectedRole(role.id)}
                className={cn(
                  "flex w-full items-center gap-3.5 rounded-[18px] border px-4 py-3.5 text-left transition-[colors,transform] active:scale-[0.99] sm:gap-5 sm:p-5",
                  active ? "border-2 border-primary bg-primary/[0.05] shadow-sm" : "border-border bg-surface hover:border-primary/40",
                )}
              >
                <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-full sm:h-14 sm:w-14", active ? "bg-primary text-white" : "bg-primary/10 text-primary")}>
                  <role.icon className={cn("h-6 w-6 sm:h-7 sm:w-7", active && role.icon === PawPrint && "fill-current")} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-semibold text-[#0e3b43] dark:text-accent sm:text-[17px]">{tr(role.titleKey)}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-accent-subtle sm:leading-relaxed">{tr(role.descKey)}</span>
                </span>
                <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full", active ? "bg-primary text-white" : "border-2 border-border-strong bg-surface")}>
                  {active && <Check className="h-4 w-4" strokeWidth={3} />}
                </span>
              </button>
            );
          })}
        </div>

        {vetSelected && (
          <div className="mt-3 flex items-start gap-3 rounded-2xl bg-info-light p-4 text-sm text-info-fg sm:text-[13px]">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{tr("vetSignupNeedsApproval")}</span>
          </div>
        )}

        {/* Mandatory decision-support notice, short form */}
        <div className="mt-3 flex items-start gap-3.5 rounded-[18px] bg-[#eef6f4] p-4 dark:bg-surface-tertiary sm:gap-4 sm:p-5 lg:mt-5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#d5efe4] text-primary dark:bg-primary/15 sm:h-12 sm:w-12"><ShieldCheck className="h-[22px] w-[22px]" /></span>
          <div className="text-[13px]">
            <p className="text-[15px] font-semibold text-[#0e3b43] dark:text-accent">{tr("decisionSupportTitle")}</p>
            <p className="mt-1 leading-snug text-accent-subtle sm:leading-relaxed">{tr("decisionSupportBody")}</p>
            <Link to="/auth/info" className="mt-2 inline-flex items-center gap-1 py-1 font-semibold text-primary hover:underline">{tr("howItWorksLink")}<ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>

        <Button size="xl" className="mt-5 h-[46px] w-full rounded-full text-[15px] shadow-[0_6px_16px_rgba(17,115,101,0.22)] transition-transform active:scale-[0.98] sm:h-12 sm:shadow-none lg:mt-6" onClick={handleContinue}>
          {tr("continueAction")}
          <ArrowRight className="h-5 w-5" />
        </Button>

        <p className="mt-3 text-center text-[13.5px] text-accent-subtle sm:mt-5 sm:text-sm">
          {tr("alreadyHaveAccount")}{" "}
          <Link to="/auth/login" className="inline-block py-2 font-semibold text-primary hover:underline">{tr("signIn")}</Link>
        </p>
      </div>
    </AuthLayout>
  );
}
