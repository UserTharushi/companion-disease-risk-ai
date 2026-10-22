import { useState } from "react";
import type React from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Loader2, Check, AlertTriangle, ShieldCheck, Info, BadgeCheck, FileImage, Heart, Lock, Mail, PawPrint, PhoneCall, Stethoscope, User, UserCog, UserPlus, X } from "lucide-react";
import { AuthError, registerUser } from "../lib/auth-api";
import { resizeImageFile } from "../lib/image";
import { toast } from "../lib/use-toast";
import { getAccessToken, getSelectedRole, saveUserCredentials, saveProfileName } from "../lib/session";
import { AuthLayout } from "../components/AuthLayout";
import { AuthBackLink } from "../components/BackButton";
import { SignupSteps } from "../components/SignupSteps";
import { SelectField } from "../components/ui/select-field";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Alert } from "../components/ui/alert";
import { cn } from "../lib/utils";
import { t, useLanguageStore } from "../lib/language";
import { FieldError } from "../components/ui/field";
import { PhoneField, isValidPhone } from "../components/ui/phone-field";
import { nameCaseOnInput } from "../lib/name-case";
import petsCutout from "../assets/images/pets-cutout.png";

// Messages are translation keys, resolved at render so validation errors
// follow the reader's language instead of being fixed at module load.
const registerSchema = z.object({
  displayName: z.string().min(2, "errNameMin2"),
  email: z.string().trim().email("errEmailInvalid"),
  // Stored in international form (+94712345678); valid for the chosen country.
  phoneNumber: z.string().trim().refine(isValidPhone, "errPhoneInvalid"),
  password: z.string().min(9, "errPasswordMin9"),
  confirmPassword: z.string().min(9, "errConfirmPassword"),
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

export function RegisterPage() {
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [certificate, setCertificate] = useState<string | null>(null);

  const savedRole = getSelectedRole();
  const defaultRole: RegisterForm["role"] =
    savedRole === "pet-owner" || savedRole === "veterinarian" ? savedRole : "pet-owner";

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { role: defaultRole, phoneNumber: "" },
  });

  if (getAccessToken()) return <Navigate to="/pets" replace />;

  const password = watch("password", "");
  const isVet = watch("role") === "veterinarian";
  register("role");
  register("phoneNumber");
  const phone = watch("phoneNumber", "");
  const checks = [
    { key: "pwCheckLength", ok: password.length >= 9 },
    { key: "pwCheckUpper", ok: /[A-Z]/.test(password) },
    { key: "pwCheckNumber", ok: /\d/.test(password) },
  ];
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
      else setErrorMessage(msg === "role_already_assigned_for_email" ? tr("emailDifferentRole") : msg);
    } finally {
      setIsSubmitting(false);
    }
  });

  const iconTile = "mt-[26px] flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e9f5f0] text-primary max-lg:dark:bg-primary/15 [&>svg]:h-5 [&>svg]:w-5 lg:mt-6 lg:bg-surface lg:shadow-sm lg:ring-1 lg:ring-border";
  const field = (icon: React.ReactNode, children: React.ReactNode, className = "") => (
    <div className={cn("flex items-start gap-3", className)}>
      <span className={iconTile}>{icon}</span>
      <div className="min-w-0 flex-1 space-y-1.5">{children}</div>
    </div>
  );
  const inputCls = "h-11 rounded-xl bg-surface";
  const req = <span className="text-accent-subtle"> *</span>;

  return (
    <AuthLayout wide heroSubtitleKey="signupHeroSubtitle" back="/auth/role">
      <div className="relative animate-slide-up">
        {/* Phones: the retriever and cat beside the title (design); the back
            arrow moves into the top bar. */}
        <AuthBackLink fallback="/auth/role" labelKey="back" className="!mb-5 max-lg:hidden" />
        <div className="max-lg:hidden"><SignupSteps step={2} label={tr("signupStep2")} /></div>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="relative text-[23px]/[1.2] font-bold tracking-tight text-[#0e3b43] dark:text-accent lg:text-[26px]/[1.2]">{tr("createAccount")}</h1>
            <p className="relative mt-1 whitespace-nowrap text-[13.5px] text-accent-subtle sm:text-[15px]">
              {tr("alreadyHaveAccount")}{" "}
              <Link to="/auth/login" className="inline-block py-2 font-semibold text-primary hover:underline">{tr("signIn")}</Link>
            </p>
          </div>
          <img src={petsCutout} alt="" aria-hidden="true" className="pointer-events-none -mr-3 w-[36%] max-w-[180px] shrink-0 lg:hidden" />
        </div>
        {/* Phones: labelled steps. Step 1 (role) is done; this form is step 2. */}
        <ol aria-label={tr("signupStep2")} className="relative mt-3 flex items-center gap-2 text-[13px] lg:hidden">
          <li className="flex items-center gap-1.5 font-medium text-primary">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-white"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>
            {tr("mwStepRole")}
          </li>
          <li aria-hidden="true" className="h-0.5 w-10 rounded-full bg-primary" />
          <li aria-current="step" className="flex items-center gap-1.5 font-semibold text-[#0e3b43] dark:text-accent">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-white">2</span>
            {tr("mwStepDetails")}
          </li>
        </ol>

        <form onSubmit={onSubmit} className="relative mt-5 space-y-4 max-lg:rounded-[22px] max-lg:border max-lg:border-[#e3efea] max-lg:bg-surface max-lg:p-4 max-sm:[&_label]:text-[13.5px] max-sm:[&_input::placeholder]:text-[14px] max-lg:shadow-[0_8px_26px_rgba(14,59,67,0.07)] sm:space-y-4 max-lg:shadow-[0_4px_18px_rgba(14,59,67,0.06)] max-lg:dark:border-border lg:mt-6">
          {/* Name + role */}
          <div className="grid gap-4 sm:grid-cols-2">
            {field(<User className="h-5 w-5" />, <>
              <Label htmlFor="displayName">{tr("fullNameLabel")}{req}</Label>
              <Input {...register("displayName")} onInput={nameCaseOnInput} aria-invalid={errors.displayName ? true : undefined} id="displayName" autoComplete="name" placeholder={tr("fullNamePlaceholder")} className={inputCls} />
              <FieldError>{errors.displayName ? tr(errors.displayName.message ?? "") : null}</FieldError>
            </>)}
            {field(<UserCog className="h-5 w-5" />, <>
              <Label htmlFor="role">{tr("role")}{req}</Label>
              <SelectField
                id="role"
                size="lg"
                triggerClassName="max-sm:h-11"
                value={watch("role")}
                onValueChange={(v) => {
                  setValue("role", v as RegisterForm["role"], { shouldValidate: true });
                  localStorage.setItem("companion_ai_selected_role", v);
                }}
                options={[{ value: "pet-owner", label: tr("petOwnerOption"), icon: PawPrint }, { value: "veterinarian", label: tr("vetOption"), icon: Stethoscope }]}
              />
            </>)}
          </div>
          {isVet && (
            <p className="-mt-1 flex items-start gap-2.5 rounded-xl bg-[#eef6f4] px-3.5 py-3 text-[12.5px] leading-snug text-[#2a6466] dark:bg-surface-tertiary dark:text-accent-muted sm:ml-14">
              <Info className="mt-px h-4 w-4 shrink-0 text-primary" />{tr("vetApprovalHint")}
            </p>
          )}

          {/* Veterinarian details — what the approving administrator checks */}
          {isVet && (
            <div className="grid gap-4 sm:grid-cols-2">
              {field(<BadgeCheck className="h-5 w-5" />, <>
                <Label htmlFor="doctorRegistrationNumber">{tr("vetRegNoLabel")}{req}</Label>
                <Input {...register("doctorRegistrationNumber")} aria-invalid={errors.doctorRegistrationNumber ? true : undefined} id="doctorRegistrationNumber" placeholder={tr("vetRegNoPlaceholder")} className={inputCls} />
                <FieldError>{errors.doctorRegistrationNumber ? tr(errors.doctorRegistrationNumber.message ?? "") : null}</FieldError>
                {!errors.doctorRegistrationNumber && <p className="text-xs text-accent-subtle">{tr("vcslRegNoHint")}</p>}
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
            <Label htmlFor="email">{tr("emailAddressLabel")}{req}</Label>
            <Input {...register("email")} aria-invalid={errors.email ? true : undefined} id="email" type="email" autoComplete="email" placeholder={tr("emailPlaceholder")} className={inputCls} />
            <FieldError>{errors.email ? tr(errors.email.message ?? "") : null}</FieldError>
          </>)}

          {field(<PhoneCall className="h-5 w-5" />, <>
            <Label htmlFor="phoneNumber">{tr("phoneNumberLabel")}{req}</Label>
            <PhoneField
              id="phoneNumber"
              className="max-sm:[&>div:first-child]:h-11"
              value={phone}
              onChange={(v) => setValue("phoneNumber", v, { shouldValidate: Boolean(errors.phoneNumber) })}
              aria-invalid={errors.phoneNumber ? true : undefined}
            />
            <FieldError>{errors.phoneNumber ? tr(errors.phoneNumber.message ?? "") : null}</FieldError>
          </>)}

          {/* Passwords */}
          <div className="grid gap-4 sm:grid-cols-2">
            {field(<Lock className="h-5 w-5" />, <>
              <Label htmlFor="password">{tr("password")}{req}</Label>
              <div className="relative">
                <Input
                  {...register("password")} aria-invalid={errors.password ? true : undefined}
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder={tr("createPasswordPlaceholder")}
                  className={cn(inputCls, "pr-10")}
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={tr(showPassword ? "hidePassword" : "showPassword")} className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-accent-subtle hover:text-accent" tabIndex={-1}>
                  {showPassword ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
              </div>
              <FieldError>{errors.password ? tr(errors.password.message ?? "") : null}</FieldError>
            </>)}
            {field(<Lock className="h-5 w-5" />, <>
              <Label htmlFor="confirmPassword">{tr("confirmPasswordLabel")}{req}</Label>
              <div className="relative">
                <Input {...register("confirmPassword")} aria-invalid={errors.confirmPassword ? true : undefined} id="confirmPassword" type={showConfirm ? "text" : "password"} autoComplete="new-password" placeholder={tr("reenterPasswordPlaceholder")} className={cn(inputCls, "pr-10")} />
                <button type="button" onClick={() => setShowConfirm(!showConfirm)} aria-label={tr(showConfirm ? "hidePassword" : "showPassword")} className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-accent-subtle hover:text-accent" tabIndex={-1}>
                  {showConfirm ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
              </div>
              <FieldError>{errors.confirmPassword ? tr(errors.confirmPassword.message ?? "") : null}</FieldError>
            </>)}
          </div>

          {password.length > 0 && (
            <div className="space-y-1.5 pl-14">
              <div className="flex gap-1">
                {[1, 2, 3].map((i) => (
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
          <label className="flex cursor-pointer items-center gap-2.5 pt-1">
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

          {errorMessage && (
            <Alert variant="danger" className="animate-slide-up">
              <AlertTriangle />
              <span>{errorMessage}</span>
            </Alert>
          )}

          <Button type="submit" size="xl" className="h-12 w-full rounded-full text-[15px] max-lg:h-[46px] max-lg:rounded-xl max-lg:text-[15px] transition-transform active:scale-[0.98]" disabled={isSubmitting || !agreedToTerms}>
            {isSubmitting ? <><Loader2 className="h-4 w-4 animate-spin" /> {tr("createAccount")}...</> : <><UserPlus />{tr("createAccount")}</>}
          </Button>
          <p className="flex items-center justify-center gap-1.5 text-[13px] text-accent-subtle lg:hidden">
            <ShieldCheck className="h-[18px] w-[18px] text-primary" />{tr("mwInfoSafe")}
          </p>
        </form>

        <div className="relative isolate mt-6 overflow-hidden rounded-2xl bg-[#eef6f4] p-5 dark:bg-surface-tertiary max-lg:hidden">
          <PawPrint aria-hidden="true" className="absolute -bottom-2 right-4 -z-10 h-12 w-12 -rotate-12 fill-current text-primary/10" />
          <Heart aria-hidden="true" className="absolute right-4 top-4 h-5 w-5 text-primary" />
          <div className="flex gap-4 pr-8">
            <PawPrint className="mt-0.5 h-8 w-8 shrink-0 fill-current text-primary" />
            <div>
              <p className="text-[15px] font-semibold text-primary">{tr("petHealthMatters")}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-accent-subtle">{tr("petHealthMattersDesc")}</p>
            </div>
          </div>
        </div>
      </div>
    </AuthLayout>
  );
}
