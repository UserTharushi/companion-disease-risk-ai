import { useEffect, useState } from "react";
import type React from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { emailSchema, newPasswordSchema, passwordChecks } from "../lib/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, ChevronRight, Eye, EyeOff, Loader2, Check, AlertTriangle, Info, BadgeCheck, FileImage, Lock, LockKeyhole, Mail, PawPrint, PhoneCall, Stethoscope, User, UserCog, UserPlus, X } from "lucide-react";
import { AuthError, checkVcsl, registerUser, type VcslCheck } from "../lib/auth-api";
import { resizeImageFile } from "../lib/image";
import { toast } from "../lib/use-toast";
import { getAccessToken, getSelectedRole, saveUserCredentials, saveProfileName } from "../lib/session";
import { AuthLayout } from "../components/AuthLayout";
import { AuthBackLink } from "../components/BackButton";
import { SignupSteps } from "../components/SignupSteps";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Alert } from "../components/ui/alert";
import { cn } from "../lib/utils";
import { t, useLanguageStore } from "../lib/language";
import { FieldError } from "../components/ui/field";
import { PhoneField, isValidPhone } from "../components/ui/phone-field";
import { nameCaseOnInput } from "../lib/name-case";
import signupHeroArt from "../assets/images/signup-hero-mui.webp";
import { PhoneAuthFooter } from "../components/PhoneAuthFooter";
import { GoogleSignInButton } from "../components/GoogleSignInButton";
import { useSignIn } from "../lib/use-sign-in";
import { HeadingStroke } from "./RoleSelectionPage";
import { useIsPhone } from "../lib/use-phone";
import { SolidPaw } from "../components/ui/solid-paw";

// Messages are translation keys, resolved at render so validation errors
// follow the reader's language instead of being fixed at module load.
const registerSchema = z.object({
  displayName: z.string().min(2, "errNameMin2"),
  email: emailSchema,
  // Stored in international form (+94712345678); valid for the chosen country.
  phoneNumber: z.string().trim().refine(isValidPhone, "errPhoneInvalid"),
  password: newPasswordSchema,
  confirmPassword: z.string().min(1, "errConfirmPassword"),
  // Admin accounts are created by an existing admin, not by public sign-up.
  role: z.enum(["pet-owner", "veterinarian"]),
  // Veterinarian sign-up only: what the approving administrator verifies.
  doctorRegistrationNumber: z.string().trim().optional(),
  specialization: z.string().trim().optional(),
})
  .refine((d) => d.password === d.confirmPassword, { message: "errPasswordsNoMatch", path: ["confirmPassword"] })
  .refine((d) => d.role !== "veterinarian" || Boolean(d.doctorRegistrationNumber), {
    message: "errVetRegNoRequired",
    path: ["doctorRegistrationNumber"],
  });

type RegisterForm = z.infer<typeof registerSchema>;
/** auth-service checks the same rules; its codes map to the same messages. */
const SERVER_CODES: Record<string, string> = { password_weak: "errPasswordRules", email_invalid: "errEmailInvalid", phone_invalid: "errPhoneInvalid" };

export function RegisterPage() {
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  const isPhone = useIsPhone();
  // Phones use the design's Title Case labels ("SathSuwā Pet Care Account Setup MUI.png").
  const lbl = (phoneKey: string, key: string) => tr(isPhone ? phoneKey : key);

  const { onGoogle, errorMessage, setErrorMessage, isSubmitting, setIsSubmitting } = useSignIn();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [certificate, setCertificate] = useState<string | null>(null);

  const savedRole = getSelectedRole();
  const defaultRole: RegisterForm["role"] =
    savedRole === "pet-owner" || savedRole === "veterinarian" ? savedRole : "pet-owner";

  const { register, handleSubmit, watch, setValue, getValues, formState: { errors } } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    mode: "onTouched",
    defaultValues: { role: defaultRole, phoneNumber: "" },
  });

  if (getAccessToken()) return <Navigate to="/pets" replace />;

  const password = watch("password", "");
  const isVet = watch("role") === "veterinarian";
  register("role");
  register("phoneNumber");
  const phone = watch("phoneNumber", "");

  // Live VCSL check: once a number and a name are typed, ask the server (after a
  // short pause) whether they match the register, so the vet knows before
  // sending whether the account opens at once or waits for an administrator.
  const regNoValue = watch("doctorRegistrationNumber", "") ?? "";
  const nameValue = watch("displayName", "") ?? "";
  const [autoSpec, setAutoSpec] = useState("");
  const [vcsl, setVcsl] = useState<{ state: "idle" | "checking" | "done" | "error"; result?: VcslCheck }>({ state: "idle" });
  useEffect(() => {
    const regNo = regNoValue.replace(/\D/g, "");
    if (!isVet || regNo.length < 2 || nameValue.trim().length < 2) { setVcsl({ state: "idle" }); return; }
    const ctrl = new AbortController();
    setVcsl({ state: "checking" });
    const timer = window.setTimeout(() => {
      checkVcsl(regNo, nameValue.trim(), ctrl.signal)
        .then((result) => {
          setVcsl({ state: "done", result });
          // A match fills an empty specialization with the registered qualification.
          if (result.status === "match" && result.qualification && !getValues("specialization")) { setValue("specialization", result.qualification); setAutoSpec(result.qualification); }
          // A later non-match takes back only what the check filled in, never the vet's own text.
          else if (result.status !== "match" && autoSpec && getValues("specialization") === autoSpec) { setValue("specialization", ""); setAutoSpec(""); }
        })
        .catch((err) => { if ((err as Error).name !== "AbortError") setVcsl({ state: "error" }); });
    }, 600);
    return () => { window.clearTimeout(timer); ctrl.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVet, regNoValue, nameValue]);
  const checks = passwordChecks(password);
  const strength = checks.filter((c) => c.ok).length;

  const onSubmit = handleSubmit(async (values) => {
    if (!agreedToTerms) {
      setErrorMessage(tr("agreeTermsFirst"));
      return;
    }
    try {
      setErrorMessage(null);
      setIsSubmitting(true);
      const result = await registerUser({
        email: values.email,
        password: values.password,
        displayName: values.displayName,
        phoneNumber: values.phoneNumber,
        role: values.role,
        ...(values.role === "veterinarian"
          ? { doctorRegistrationNumber: values.doctorRegistrationNumber, specialization: values.specialization || undefined, vcslCertificate: certificate || undefined }
          : {}),
      });
      saveUserCredentials(values.email, values.role);
      saveProfileName(values.displayName, values.role);
      if (result.vcslVerified) {
        // Number and name matched the VCSL register: the account is ready.
        toast({ title: tr("vcslVerifiedToast"), description: tr("vcslVerifiedDesc"), variant: "success" });
      } else if (result.status === "pending") {
        // Vet sign-up: nothing to sign in to until an administrator approves.
        toast({ title: tr("vetSignupSubmittedToast"), description: tr("vetSignupSubmittedDesc"), variant: "success" });
      } else {
        toast({ title: tr("accountCreatedToast"), description: tr("signInToContinue"), variant: "success" });
      }
      navigate("/auth/login", { replace: true });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : tr("registrationFailed");
      if (error instanceof AuthError && error.code === "vcsl_number_in_use") setErrorMessage(tr("errVcslNumberInUse"));
      else if (error instanceof AuthError && error.code === "email_in_use") setErrorMessage(tr("errEmailInUse"));
      else if (error instanceof AuthError && error.code && SERVER_CODES[error.code]) setErrorMessage(tr(SERVER_CODES[error.code]));
      else setErrorMessage(msg === "role_already_assigned_for_email" ? tr("emailDifferentRole") : msg);
    } finally {
      setIsSubmitting(false);
    }
  });

  const iconTile = "mt-[26px] flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e9f5f0] text-primary max-lg:mt-1.5 max-lg:h-[42px] max-lg:w-[42px] max-lg:bg-[#daf5e7] max-lg:!text-[#156b55] max-lg:dark:bg-primary/15 max-lg:dark:!text-primary [&>svg]:h-5 [&>svg]:w-5 max-lg:[&>svg]:h-[22px] max-lg:[&>svg]:w-[22px] lg:mt-6 lg:bg-surface lg:shadow-sm lg:ring-1 lg:ring-border";
  // Phones: each field is its own white card (design).
  const field = (icon: React.ReactNode, children: React.ReactNode, className = "") => (
    <div className={cn("flex items-start gap-3 max-lg:gap-4 max-lg:rounded-[18px] max-lg:bg-white max-lg:py-1.5 max-lg:pl-3 max-lg:pr-3 max-lg:shadow-[0_3px_12px_rgba(14,59,67,0.07)] max-lg:dark:bg-surface", className)}>
      <span className={iconTile}>{icon}</span>
      <div className="min-w-0 flex-1 space-y-1.5 max-lg:space-y-0.5">{children}</div>
    </div>
  );
  const inputCls = "h-11 rounded-xl bg-surface max-lg:h-9 max-lg:rounded-full max-lg:!border-[#d3d8dc] max-lg:px-3.5 max-lg:text-[13.5px] max-lg:shadow-none max-lg:dark:!border-border";
  const req = <span className="text-accent-subtle max-lg:text-current"> *</span>;

  return (
    <AuthLayout wide heroSubtitleKey="signupHeroSubtitle" back="/auth/role" phoneArt={signupHeroArt} roundBack phoneLanguageOnly phoneMui="signup" fillMobile>
      <div className="animate-slide-up max-lg:relative max-lg:flex max-lg:flex-1 max-lg:flex-col">
        {/* Phones: the retriever and cat beside the title (design); the back
            arrow moves into the top bar. */}
        <AuthBackLink fallback="/auth/role" labelKey="back" className="!absolute left-[5vw] top-[clamp(20px,1.9vw,34px)] !my-0 !min-h-10 rounded-full border border-[#e3ece9] bg-white !px-4 font-medium text-[#13304a] shadow-[0_2px_10px_rgba(14,59,67,0.06)] hover:bg-[#f2faf7] dark:border-border dark:bg-surface dark:text-accent max-lg:hidden" />
        <div className="max-lg:hidden"><SignupSteps step={2} label={tr("signupStep2")} /></div>
        {/* Phones: lined up with the artwork — heading left of the dog and cat, steps on the wave. */}
        <div className="min-h-[calc(46.2vw-53px)] pr-[46%] pt-[5vw] lg:hidden">
          <h1 className={cn("-mr-3 font-brand font-bold text-[#156b55] dark:text-accent", language === "en" ? "whitespace-nowrap text-[clamp(16px,5.1vw,42px)]/[1.2] tracking-[-0.02em]" : "text-[clamp(14px,4vw,30px)]/[1.3] [text-wrap:balance]")}>{tr("rgCreateTitle")}</h1>
          <p className="mt-[1.4vw] max-w-[41vw] text-[clamp(12px,3.1vw,22px)]/[1.33] text-[#3a5468] dark:text-accent-muted">{tr("rgJoin")}</p>
          {language === "en" && <HeadingStroke className="mt-1 w-[65px]" />}
        </div>
        <div className="text-center max-lg:hidden">
          <h1 className="text-[clamp(28px,2.2vw,36px)]/[1.15] font-bold tracking-tight text-[#13304a] dark:text-accent">{tr("createAccount")}</h1>
          <p className="mt-1 text-[clamp(14px,1.05vw,17px)] text-[#3a5468] dark:text-accent-muted">
            {tr("alreadyHaveAccount")}{" "}
            <Link to="/auth/login" className="inline-block py-1 font-semibold text-[#156b55] hover:underline dark:text-primary">{tr("signIn")}</Link>
          </p>
          <HeadingStroke className="mx-auto mt-1.5 w-16" />
        </div>
        {/* Phones: labelled steps. Step 1 (role) is done; this form is step 2. */}
        <ol aria-label={tr("signupStep2")} className={cn("relative mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 font-medium text-[#156b55] dark:text-accent lg:hidden", language === "en" ? "text-[12.5px]" : "text-xs")}>
          <li className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#156b55] text-white dark:bg-primary"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>
            {tr("rgChooseRole")}
          </li>
          <li aria-hidden="true" className="h-px w-7 bg-[#156b55] max-[359px]:w-3 dark:bg-primary" />
          <li aria-current="step" className="flex items-center gap-2">
            <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full bg-[#156b55] text-[12.5px] font-semibold text-white dark:bg-primary">2</span>
            {tr("rgYourDetails")}
          </li>
        </ol>

        <form onSubmit={onSubmit} className="relative mt-2.5 space-y-4 max-lg:mt-3 max-lg:space-y-2 lg:mt-5">
          <div className="space-y-4 max-lg:space-y-[7px] max-lg:[&_label[for]]:text-[13px] max-lg:[&_label[for]]:font-medium max-lg:[&_label[for]]:!text-[#13304a] max-lg:dark:[&_label[for]]:!text-accent max-lg:[&_input::placeholder]:text-[13.5px]">
          {/* Name + role (Sinhala/Tamil labels and choices need the full row on the narrower desktop panel) */}
          <div className={cn("grid gap-4 max-lg:gap-[7px] sm:grid-cols-2", language !== "en" && "lg:grid-cols-1")}>
            {field(<User className="h-5 w-5" />, <>
              <Label htmlFor="displayName">{lbl("rgFullName", "fullNameLabel")}{req}</Label>
              <Input {...register("displayName")} onInput={nameCaseOnInput} aria-invalid={errors.displayName ? true : undefined} id="displayName" autoComplete="name" placeholder={lbl("rgNamePh", "fullNamePlaceholder")} className={inputCls} />
              <FieldError>{errors.displayName ? tr(errors.displayName.message ?? "") : null}</FieldError>
            </>)}
            {field(isPhone && isVet ? <Stethoscope /> : isPhone ? <SolidPaw className="!h-[30px] !w-[30px]" /> : <UserCog className="h-5 w-5" />, <>
              {/* The role was chosen on the step before; shown here, changed there. */}
              <Label htmlFor="role">{tr("v1SigningUpAs")}</Label>
              <div id="role" className="flex h-11 items-center justify-between gap-2 rounded-xl border border-border bg-surface-secondary px-3.5 text-sm font-semibold text-accent max-lg:!h-9 max-lg:rounded-full max-lg:text-[13.5px]">
                <span className="inline-flex min-w-0 items-center gap-2">
                  {isVet ? <Stethoscope className="h-4 w-4 shrink-0 text-primary" /> : <PawPrint className="h-4 w-4 shrink-0 text-primary" />}
                  <span className="[overflow-wrap:anywhere]">{isVet ? lbl("rgVet", "vetOption") : lbl("rgPetOwner", "petOwnerOption")}</span>
                </span>
                <Link to="/auth/role" className="shrink-0 py-2 text-[13px] font-semibold text-primary hover:underline">{tr("v1ChangeRole")}</Link>
              </div>
            </>)}
          </div>
          {isVet && (
            <p className="-mt-1 flex items-start gap-2.5 rounded-xl bg-[#eef6f4] max-lg:mt-0 px-3.5 py-3 text-[12.5px] leading-snug text-[#3a5468] dark:bg-surface-tertiary dark:text-accent-muted sm:ml-14">
              <Info className="mt-px h-4 w-4 shrink-0 text-primary" />{tr("vetApprovalHint")}
            </p>
          )}

          {/* Veterinarian details — what the approving administrator checks */}
          {isVet && (
            <div className="grid gap-4 max-lg:gap-[7px] sm:grid-cols-2">
              {field(<BadgeCheck className="h-5 w-5" />, <>
                <Label htmlFor="doctorRegistrationNumber">{tr("vetRegNoLabel")}{req}</Label>
                <Input {...register("doctorRegistrationNumber")} aria-invalid={errors.doctorRegistrationNumber ? true : undefined} id="doctorRegistrationNumber" placeholder={tr("vetRegNoPlaceholder")} className={inputCls} />
                <FieldError>{errors.doctorRegistrationNumber ? tr(errors.doctorRegistrationNumber.message ?? "") : null}</FieldError>
                {!errors.doctorRegistrationNumber && vcsl.state === "idle" && <p className="text-xs text-accent-subtle">{tr("vcslRegNoHint")}</p>}
                {!errors.doctorRegistrationNumber && vcsl.state === "checking" && <p className="flex items-center gap-1.5 text-xs text-accent-subtle"><Loader2 className="h-3.5 w-3.5 animate-spin" />{tr("vcslChecking")}</p>}
                {!errors.doctorRegistrationNumber && vcsl.state === "done" && vcsl.result && (
                  <p role="status" className={cn("flex items-start gap-1.5 rounded-lg px-2.5 py-2 text-xs leading-snug",
                    vcsl.result.status === "match" ? "bg-success-light text-success-fg" : vcsl.result.status === "in_use" ? "bg-danger-light text-danger-fg" : "bg-warning-light text-warning-fg")}>
                    {vcsl.result.status === "match" ? <BadgeCheck className="mt-px h-4 w-4 shrink-0" /> : <Info className="mt-px h-4 w-4 shrink-0" />}
                    {tr({ match: "vcslMatch", name_mismatch: "vcslNameMismatch", not_found: "vcslNotFound", in_use: "errVcslNumberInUse" }[vcsl.result.status])}
                  </p>
                )}
              </>)}
              {field(<Stethoscope className="h-5 w-5" />, <>
                <Label htmlFor="specialization">{tr("specializationOptionalLabel")}</Label>
                <Input {...register("specialization")} id="specialization" placeholder={tr("specializationPlaceholder")} className={inputCls} />
              </>)}
              {field(<FileImage className="h-5 w-5" />, <>
                <Label htmlFor="vcslCertificate">{tr("vcslCertLabel")}</Label>
                {certificate ? (
                  <div className="flex items-center gap-3 rounded-xl border border-border bg-surface p-2">
                    <img src={certificate} alt={tr("vcslCertLabel")} className="h-12 w-16 rounded-lg object-cover" />
                    <span className="min-w-0 flex-1 truncate text-sm text-accent-muted">{tr("vcslCertAttached")}</span>
                    <Button type="button" size="sm" variant="dangerGhost" aria-label={tr("removeImage")} onClick={() => setCertificate(null)}><X /></Button>
                  </div>
                ) : (
                  <label htmlFor="vcslCertificate" className="flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-border-strong bg-surface px-3 text-sm text-accent-subtle hover:border-primary hover:text-primary">
                    <FileImage className="h-4 w-4" />{tr("vcslCertAttach")}
                  </label>
                )}
                <input
                  id="vcslCertificate"
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    try { setCertificate(await resizeImageFile(file, 1600, 0.8)); } catch { setErrorMessage(tr("vcslCertUnreadable")); }
                  }}
                />
                <p className="text-xs text-accent-subtle">{tr("vcslCertHint")}</p>
              </>, "sm:col-span-2")}
            </div>
          )}

          {field(<Mail className="h-5 w-5" />, <>
            <Label htmlFor="email">{lbl("rgEmail", "emailAddressLabel")}{req}</Label>
            <Input {...register("email")} aria-invalid={errors.email ? true : undefined} id="email" type="email" autoComplete="email" placeholder={tr("emailPlaceholder")} className={inputCls} />
            <FieldError>{errors.email ? tr(errors.email.message ?? "") : null}</FieldError>
          </>)}

          {field(<PhoneCall className="h-5 w-5" />, <>
            <Label htmlFor="phoneNumber">{lbl("rgPhone", "phoneNumberLabel")}{req}</Label>
            <PhoneField
              id="phoneNumber"
              className="max-sm:[&>div:first-child]:h-11 max-lg:[&>div:first-child]:!h-9 max-lg:[&>div:first-child]:rounded-full max-lg:[&>div:first-child]:!border-[#d3d8dc] max-lg:[&>div:first-child]:shadow-none max-lg:[&>div:first-child>button]:pl-3.5 max-[359px]:[&>div:first-child>button]:px-2.5 max-[359px]:[&_input]:px-2 max-lg:dark:[&>div:first-child]:!border-border"
              value={phone}
              onChange={(v) => setValue("phoneNumber", v, { shouldValidate: Boolean(errors.phoneNumber) })}
              aria-invalid={errors.phoneNumber ? true : undefined}
            />
            <FieldError>{errors.phoneNumber ? tr(errors.phoneNumber.message ?? "") : null}</FieldError>
          </>)}

          {/* Passwords */}
          <div className={cn("grid gap-4 max-lg:gap-[7px] sm:grid-cols-2", language !== "en" && "lg:grid-cols-1")}>
            {field(isPhone ? <LockKeyhole /> : <Lock className="h-5 w-5" />, <>
              <Label htmlFor="password">{tr("password")}{req}</Label>
              <div className="relative">
                <Input
                  {...register("password")} aria-invalid={errors.password ? true : undefined}
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder={tr("createPasswordPlaceholder")}
                  className={cn(inputCls, "pr-10 max-lg:pr-11")}
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={tr(showPassword ? "hidePassword" : "showPassword")} className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-accent-subtle hover:text-accent max-lg:[&>svg]:h-[18px] max-lg:[&>svg]:w-[18px]" tabIndex={-1}>
                  {showPassword ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
              </div>
              <FieldError>{errors.password ? tr(errors.password.message ?? "") : null}</FieldError>
            </>)}
            {field(isPhone ? <LockKeyhole /> : <Lock className="h-5 w-5" />, <>
              <Label htmlFor="confirmPassword">{lbl("rgConfirm", "confirmPasswordLabel")}{req}</Label>
              <div className="relative">
                <Input {...register("confirmPassword")} aria-invalid={errors.confirmPassword ? true : undefined} id="confirmPassword" type={showConfirm ? "text" : "password"} autoComplete="new-password" placeholder={lbl("rgConfirmPh", "reenterPasswordPlaceholder")} className={cn(inputCls, "pr-10 max-lg:pr-11")} />
                <button type="button" onClick={() => setShowConfirm(!showConfirm)} aria-label={tr(showConfirm ? "hidePassword" : "showPassword")} className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-accent-subtle hover:text-accent max-lg:[&>svg]:h-[18px] max-lg:[&>svg]:w-[18px]" tabIndex={-1}>
                  {showConfirm ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
              </div>
              <FieldError>{errors.confirmPassword ? tr(errors.confirmPassword.message ?? "") : null}</FieldError>
            </>)}
          </div>

          {password.length > 0 && (
            <div className="space-y-1.5 pl-14 max-lg:pl-3">
              <div className="flex gap-1">
                {checks.map((_, idx) => idx + 1).map((i) => (
                  <div key={i} className={cn("h-1 flex-1 rounded-full transition-all", i <= strength ? "bg-primary" : "bg-surface-tertiary")} />
                ))}
              </div>
              <div className="flex flex-wrap gap-3">
                {checks.map((c) => (
                  <span key={c.key} className={cn("inline-flex items-center gap-1 text-xs", c.ok ? "text-accent-muted" : "text-accent-faint")}>
                    <Check className={cn("h-3 w-3", c.ok ? "opacity-100" : "opacity-0")} />
                    {tr(c.key)}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Terms */}
          <label className="flex cursor-pointer items-center gap-2.5 pt-1 lg:pl-[52px] max-lg:min-h-8 max-lg:px-3 max-lg:py-0.5">
            <input
              type="checkbox"
              checked={agreedToTerms}
              onChange={(e) => setAgreedToTerms(e.target.checked)}
              className="h-4 w-4 rounded border-border-strong accent-[rgb(var(--color-primary))]"
            />
            <span className="text-[13px] text-accent-subtle">
              {tr("termsAgreePrefix")} <span className="font-medium text-primary">{tr("termsOfService")}</span>{" "}
              {tr("termsAnd")} <span className="font-medium text-primary">{tr("privacyPolicy")}</span>
            </span>
          </label>
          </div>

          {errorMessage && (
            <Alert variant="danger" className="animate-slide-up">
              <AlertTriangle />
              <span>{errorMessage}</span>
            </Alert>
          )}

          {/* Phones keep the button active and say "agree to the terms first" on tap (design shows it enabled). */}
          <Button type="submit" size="xl" className="h-12 w-full rounded-full text-[15px] transition-transform active:scale-[0.98] lg:!mt-6 lg:h-14 lg:text-[16px] lg:font-semibold lg:enabled:bg-[#156b55] lg:enabled:shadow-[0_8px_20px_rgba(27,111,94,0.25)] lg:enabled:hover:bg-[#0f5545] lg:dark:enabled:bg-primary max-lg:h-11 max-lg:!bg-[#156b55] max-lg:text-[15.5px] max-lg:font-semibold max-lg:shadow-[0_6px_14px_rgba(11,104,79,0.22)] max-lg:dark:!bg-primary" disabled={isSubmitting || (!isPhone && !agreedToTerms)}>
            {isSubmitting ? <><Loader2 className="h-4 w-4 animate-spin" /> {tr("createAccount")}...</> : isPhone ? <>{tr("rgCreateTitle")}<ArrowRight className="h-5 w-5" /></> : <><UserPlus />{tr("createAccount")}</>}
          </Button>
        </form>

        {/* Phones: "or" and Continue with Google (design). Google only opens pet-owner accounts, so vets don't get it. */}
        {isPhone && (
          <div className="mx-auto mt-2 w-[88%]">
            {!isVet && (
              <div className={cn(isSubmitting && "pointer-events-none opacity-60")}>
                <GoogleSignInButton className="!h-10 [&>button]:gap-2.5 [&>button]:px-2 [&>button]:whitespace-nowrap max-[379px]:[&>button]:text-[13.5px] [&>button]:!ring-[#156b55] dark:[&>button]:!ring-primary" language={language} label={tr("gContinue")} onToken={onGoogle} onFail={() => setErrorMessage(tr("gErrFailed"))}
                  divider={<p className="mb-2 flex items-center gap-3 text-xs text-[#3a5468] dark:text-accent-subtle"><span className="h-px flex-1 bg-[#cdd4d8] dark:bg-border" />{tr("orDivider")}<span className="h-px flex-1 bg-[#cdd4d8] dark:bg-border" /></p>} />
              </div>
            )}
            <p className="text-center text-[12.5px] text-[#3a5468] dark:text-accent-subtle">
              {tr("alreadyHaveAccount")}{" "}
              <Link to="/auth/login" className="inline-block py-2.5 pl-1 font-semibold text-[#156b55] dark:text-primary">{tr("signIn")}</Link>
            </p>
          </div>
        )}
        <PhoneAuthFooter kind="signup" />

        <Link to="/auth/info" className="group relative mt-6 flex items-center gap-4 overflow-hidden rounded-[20px] bg-[#eaf5f1] p-4 transition-colors hover:bg-[#e1f1eb] dark:bg-surface-tertiary max-lg:hidden">
          <SolidPaw className="pointer-events-none absolute -bottom-3 right-2 h-12 w-12 -rotate-12 text-[#156b55]/10" />
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#d2efe1] dark:bg-primary/15"><SolidPaw className="h-6 w-6 text-[#156b55] dark:text-primary" /></span>
          <span className="relative min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-[#156b55] dark:text-primary">{tr("petHealthMatters")}</span>
            <span className="mt-0.5 block text-[13.5px] leading-snug text-[#3a5468] dark:text-accent-muted">{tr("petHealthMattersDesc")}</span>
          </span>
          <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#156b55] shadow-sm transition-transform group-hover:translate-x-0.5 dark:bg-surface dark:text-primary"><ChevronRight className="h-5 w-5" /></span>
        </Link>
      </div>
    </AuthLayout>
  );
}
