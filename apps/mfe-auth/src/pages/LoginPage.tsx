import { useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useDocumentTitle } from "../components/AppStatus";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { emailSchema } from "../lib/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, ChevronRight, Eye, EyeOff, Loader2, Lock, LogIn, Mail } from "lucide-react";
import { loginUser } from "../lib/auth-api";
import { useSignIn } from "../lib/use-sign-in";
import { GoogleSignInButton } from "../components/GoogleSignInButton";
import { getAccessToken, getVerifiedRole } from "../lib/session";
import signinHeroArt from "../assets/images/signin-hero-design.webp";
import signinHeroD2 from "../assets/images/signin-hero-d4.webp";
import signinFootD2 from "../assets/images/signin-foot-d2.webp";
import signinFootPlainD2 from "../assets/images/signin-foot-plain-d2.webp";
import { PhoneArtFooter } from "../components/PhoneAuthFooter";
import { useIsPhone } from "../lib/use-phone";
import { SolidPaw } from "../components/ui/solid-paw";
import { AuthLayout, AuthPawMark } from "../components/AuthLayout";
import { AuthBackLink } from "../components/BackButton";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Alert } from "../components/ui/alert";
import { AlertTriangle, Clock } from "lucide-react";
import { t, useLanguageStore } from "../lib/language";
import { FieldError } from "../components/ui/field";
import { cn } from "../lib/utils";

// Messages are translation keys, resolved at render so validation errors
// follow the reader's language instead of being fixed at module load.
const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "errPasswordRequired"),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  const verifiedRole = getVerifiedRole();
  const [searchParams] = useSearchParams();
  const sessionExpired = searchParams.get("expired") === "1";
  useDocumentTitle(tr("signIn"));

  const { signIn, onGoogle, errorMessage, setErrorMessage, isSubmitting } = useSignIn();
  const [showPassword, setShowPassword] = useState(false);
  const isPhone = useIsPhone();

  const { register, handleSubmit, formState: { errors } } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    mode: "onTouched",
    defaultValues: { email: "", password: "" },
  });

  if (getAccessToken()) {
    const path = verifiedRole === "veterinarian" ? "/vet-dashboard" : verifiedRole === "admin" ? "/admin-dashboard" : "/pets";
    return <Navigate to={path} replace />;
  }

  const onSubmit = handleSubmit((values) => signIn(async () => ({ ...(await loginUser({ email: values.email, password: values.password })), email: values.email })));

  // Phones ("SathSuwā Pet Health Sign-In.png"): mint icon circles beside soft blue-grey pill fields.
  const iconTile = "mt-[24px] max-lg:mt-[22px] flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e3f5ec] text-[#0f5545] max-lg:dark:bg-primary/15 max-lg:dark:text-primary [&>svg]:h-[22px] [&>svg]:w-[22px] lg:mt-[26px] lg:bg-surface lg:text-primary lg:shadow-sm lg:ring-1 lg:ring-border lg:[&>svg]:h-5 lg:[&>svg]:w-5";
  const inputCls = "h-11 rounded-xl bg-surface lg:h-12 max-lg:rounded-[16px] max-lg:!border-[#d6deea] max-lg:!bg-[#f2f6fc] max-lg:h-[42px] max-lg:px-3.5 max-lg:text-[13.5px] max-lg:dark:!border-border max-lg:dark:!bg-surface-secondary";
  const failed = Boolean(errorMessage);

  if (isPhone) {
    // Phones ("Pawsitive Pet Care Sign-In.png"): the design's own top picture (dog, cat, paws, heart, stroke) with
    // "Welcome Back!" set beside the pets, both fields in one white card, Sign In, Google, the "no account yet"
    // card and the design's footer. Every picture is drawn at its own shape: words are sized to fit, never on top.
    const en = language === "en";
    const field = "h-[42px] rounded-full !border-[#dfe4ee] !bg-[#f1f4f9] px-4 text-[14px] shadow-none placeholder:text-[#8a94a6] dark:!border-border dark:!bg-surface-secondary";
    const disc = "flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-[#e3f5ec] text-[#156b55] dark:bg-primary/15 dark:text-primary [&>svg]:h-6 [&>svg]:w-6";
    const label = "whitespace-nowrap text-[14.5px] font-semibold leading-tight !text-[#13304a] dark:!text-accent";
    return (
      <AuthLayout back="/auth" phoneArt={signinHeroD2} roundBack phoneLanguageOnly phoneMui="signin" fillMobile>
        <div className="flex flex-1 animate-slide-up flex-col">
          {/* Words in the space left of the pets; the card starts where the picture's wave ends. */}
          <div className={cn("min-h-[calc(70.4vw-58px)] pr-[53%]", en ? "pt-[calc(33vw-66px)]" : "pt-[calc(33vw-84px)]")}>
            <h1 className={cn("font-brand font-extrabold text-[#0f5545] dark:text-accent", en ? "text-[min(8.4vw,36px)]/[1.08] tracking-[-0.015em]" : "text-[min(4.9vw,19px)]/[1.25]")}>
              {tr("siTitle")}{en && <SolidPaw aria-hidden="true" className="ml-1.5 inline-block h-[0.62em] w-[0.62em] -translate-y-[0.06em] rotate-12 text-[#156b55]" />}
            </h1>
            <p className={cn("mt-2 text-[#13304a] dark:text-accent-muted", en ? "text-[min(3.5vw,14px)]/[1.4]" : "line-clamp-3 text-[11.5px]/[1.35]")}>{tr("siSub")}</p>
          </div>

          {sessionExpired && !errorMessage ? <Alert variant="info" className="mb-3"><Clock /><span>{tr("sessionExpired")}</span></Alert> : null}
          {errorMessage && <Alert variant="danger" className="mb-3 animate-slide-up" role="alert"><AlertTriangle /><span>{errorMessage}</span></Alert>}

          <form onSubmit={onSubmit} className="[&_input]:!bg-[#eef2f7] dark:[&_input]:!bg-[rgb(var(--color-surface-secondary))]">
            <div className="-mx-1 space-y-4 rounded-[24px] bg-white px-4 pb-4 pt-5 shadow-[0_8px_26px_rgba(14,59,67,0.08)] dark:bg-surface">
              <div className="flex items-center gap-3.5">
                <span className={disc}><Mail /></span>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Label htmlFor="email" className={label}>{tr("rgEmail")}<span aria-hidden="true"> *</span></Label>
                  <Input {...register("email")} aria-invalid={errors.email || failed ? true : undefined} id="email" type="email" autoComplete="email" placeholder={tr("emailPlaceholder")} className={field} />
                </div>
              </div>
              {errors.email ? <FieldError className="-mt-2 pl-[66px]">{tr(errors.email.message ?? "")}</FieldError> : null}
              <div className="flex items-center gap-3.5">
                <span className={disc}><Lock /></span>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-2">
                    <Label htmlFor="password" className={label}>{tr("password")}<span aria-hidden="true"> *</span></Label>
                    <Link to="/auth/forgot-password" className="-my-2 ml-auto inline-block py-2 text-right text-[12px] font-semibold text-[#156b55] underline underline-offset-2 dark:text-primary">{tr("forgotPasswordQ")}</Link>
                  </div>
                  <div className="relative">
                    <Input {...register("password")} aria-invalid={errors.password || failed ? true : undefined} id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder={tr("passwordPlaceholder")} className={cn(field, "pr-11")} />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={tr(showPassword ? "hidePassword" : "showPassword")} tabIndex={-1} className="absolute right-0.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-[#13304a] dark:text-accent-subtle">
                      {showPassword ? <Eye className="h-[18px] w-[18px]" /> : <EyeOff className="h-[18px] w-[18px]" />}
                    </button>
                  </div>
                </div>
              </div>
              {errors.password ? <FieldError className="-mt-2 pl-[66px]">{tr(errors.password.message ?? "")}</FieldError> : null}
            </div>
            <button type="submit" disabled={isSubmitting} className="mt-4 flex h-[50px] w-full items-center justify-center gap-3 rounded-full bg-[#156b55] px-4 text-[18px] font-semibold text-white shadow-[0_8px_18px_rgba(21,107,85,0.25)] transition-transform active:scale-[0.98] disabled:opacity-70 dark:bg-primary dark:text-[#04211c]">
              {isSubmitting ? <><Loader2 className="h-5 w-5 animate-spin" />{tr("signIn")}...</> : <><LogIn className="h-[22px] w-[22px]" />{tr("signIn")}</>}
            </button>
          </form>

          <div className={cn("mt-3", isSubmitting && "pointer-events-none opacity-60")}>
            <GoogleSignInButton className="!h-[46px] [&>button]:gap-3 [&>button]:whitespace-nowrap [&>button]:text-[15px] [&>button]:font-semibold [&>button]:!text-[#13304a] dark:[&>button]:!text-accent [&>button_svg]:h-6 [&>button_svg]:w-6 [&>button]:!ring-[#e3e8ee] [&>button]:shadow-[0_4px_14px_rgba(14,59,67,0.08)] dark:[&>button]:!ring-border" language={language} label={tr("gContinue")} onToken={onGoogle} onFail={() => setErrorMessage(tr("gErrFailed"))}
              divider={<p className="mb-3 flex items-center gap-5 px-4 text-[12.5px] font-medium uppercase text-[#13304a] dark:text-accent-subtle"><span className="h-px flex-1 bg-[#cfd6df] dark:bg-border" />{tr("orDivider")}<span className="h-px flex-1 bg-[#cfd6df] dark:bg-border" /></p>} />
          </div>

          <Link to="/auth/register" className="relative mx-1 mt-4 flex min-h-[64px] items-center gap-3 overflow-hidden rounded-[22px] bg-[#e2f4ea] py-2.5 pl-3 pr-4 dark:bg-surface">
            <SolidPaw className="pointer-events-none absolute right-[16%] top-[22%] h-8 w-8 -rotate-12 text-[#c5e8d4] dark:text-primary/15" />
            <SolidPaw className="pointer-events-none absolute bottom-[14%] right-[6%] h-6 w-6 rotate-12 text-[#c5e8d4] dark:text-primary/15" />
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#cbeedb] dark:bg-primary/15"><SolidPaw className="h-6 w-6 text-[#0f5545] dark:text-primary" /></span>
            <span aria-hidden="true" className="h-9 w-[1.5px] shrink-0 bg-[#156b55] dark:bg-primary/40" />
            <span className="relative min-w-0">
              <span className="block text-[13px] font-medium text-[#13304a] dark:text-accent-muted">{tr("noAccountYet")}</span>
              <span className="mt-0.5 inline-flex items-center gap-1.5 text-[15.5px] font-bold text-[#156b55] underline underline-offset-2 dark:text-primary">{tr("createAccount")}<ArrowRight className="h-4 w-4 shrink-0" /></span>
            </span>
          </Link>
          <div aria-hidden="true" className="min-h-3 flex-1" />
          <PhoneArtFooter art={signinFootD2} plain={signinFootPlainD2} base="#037a62" english={en} />
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout wide back="/auth" phoneArt={signinHeroArt} phoneNoControls snugPhone>
      <div className="animate-slide-up">
        {/* Phones: the heading over the design's artwork, left of the dog and cat; the card starts under the wave. */}
        {/* Desktop: "Go back" as a pill up in the header row, then a centred heading under the paw mark (welcome / role designs). */}
        <div className="max-lg:relative max-lg:min-h-[calc(47.4vw-74px)] max-lg:pb-3 lg:text-center">
          <span className="block lg:[&_button]:!absolute lg:[&_button]:left-[5vw] lg:[&_button]:top-[clamp(20px,1.9vw,34px)] lg:[&_button]:!my-0 lg:[&_button]:!min-h-10 lg:[&_button]:rounded-full lg:[&_button]:border lg:[&_button]:border-[#e3ece9] lg:[&_button]:bg-white lg:[&_button]:!px-4 lg:[&_button]:font-medium lg:[&_button]:text-[#13304a] lg:[&_button]:shadow-[0_2px_10px_rgba(14,59,67,0.06)] lg:[&_button:hover]:bg-[#f2faf7] lg:dark:[&_button]:border-border lg:dark:[&_button]:bg-surface lg:dark:[&_button]:text-accent max-lg:[&_button]:!text-[14px] max-lg:[&_button]:!text-[#3a5468] max-lg:dark:[&_button]:!text-accent-muted max-lg:[&_svg]:h-4 max-lg:[&_svg]:w-4">
            <AuthBackLink fallback="/auth" className="!mb-3 sm:!mb-5 max-lg:!mb-0" />
          </span>
          <AuthPawMark className="mb-3 !h-[clamp(52px,8.6vh,88px)] max-lg:hidden" />
          <p className="flex items-center gap-1.5 text-[13px] font-medium text-primary lg:justify-center lg:text-[15px] lg:font-semibold lg:text-[#156b55] lg:dark:text-primary max-lg:mt-2 max-lg:max-w-[58%] max-lg:text-[14px] max-lg:font-semibold max-lg:!text-[#156b55] max-lg:dark:!text-primary">
            {tr("welcomeBackLabel")}
          </p>
          <h1 className="mt-1 text-[22px]/[1.2] font-bold tracking-tight text-[#13304a] dark:text-accent lg:text-[clamp(26px,1.95vw,34px)]/[1.2] max-lg:mt-0.5 max-lg:text-[24px]/[1.2] max-lg:text-[#0b1b3d]">{tr("signIn")}</h1>
          <p className="relative mt-1 text-[13px] text-accent-subtle sm:text-[15px] lg:mt-1.5 lg:text-[clamp(14px,1.05vw,16px)] lg:!text-[#3a5468] lg:dark:!text-accent-muted max-lg:mt-1.5 max-lg:max-w-[64%] max-lg:text-[13px]/[1.35] max-lg:!text-[#3a5468] max-lg:dark:!text-accent-muted">{tr("enterCredentials")}</p>
        </div>

        {/* Phones: the form, divider and sign-up link sit in one white card; the note follows it. */}
        <div className="max-lg:mt-1 max-lg:rounded-[22px] max-lg:bg-surface max-lg:px-3.5 max-lg:pb-3 max-lg:pt-3.5 max-lg:shadow-[0_8px_28px_rgba(14,59,67,0.08)]">

        {sessionExpired && !errorMessage ? (
          <Alert variant="info" className="mt-5">
            <Clock />
            <span>{tr("sessionExpired")}</span>
          </Alert>
        ) : null}

        {errorMessage && (
          <Alert variant="danger" className="mb-4 animate-slide-up lg:hidden" role="alert">
            <AlertTriangle />
            <span>{errorMessage}</span>
          </Alert>
        )}

        <form onSubmit={onSubmit} className="space-y-4 max-lg:space-y-3 max-lg:[&_label]:text-[13px] max-lg:[&_label]:font-medium max-lg:[&_label]:!text-[#3a5468] max-lg:dark:[&_label]:!text-accent max-sm:[&_input::placeholder]:text-[13.5px] lg:mt-6">
          <div className="flex items-start gap-3">
            <span className={iconTile}><Mail className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1 space-y-1.5">
              <Label htmlFor="email">{tr("emailAddressLabel")}</Label>
              <div className="relative">
                <Input
                  {...register("email")} aria-invalid={errors.email || failed ? true : undefined}
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder={tr("emailPlaceholder")}
                  className={inputCls}
                />
              </div>
              <FieldError>{errors.email ? tr(errors.email.message ?? "") : null}</FieldError>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className={iconTile}><Lock className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">{tr("password")}</Label>
                <Link to="/auth/forgot-password" className="-my-2 inline-block py-2 text-[13px] font-medium text-primary hover:underline max-lg:font-semibold max-lg:!text-[#156b55] max-lg:dark:!text-primary">
                  {tr("forgotPasswordQ")}
                </Link>
              </div>
              <div className="relative">
                <Input
                  {...register("password")} aria-invalid={errors.password || failed ? true : undefined}
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder={tr("passwordPlaceholder")}
                  className={`${inputCls} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={tr(showPassword ? "hidePassword" : "showPassword")}
                  className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-accent-subtle hover:text-accent"
                  tabIndex={-1}
                >
                  {showPassword ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
              </div>
              <FieldError>{errors.password ? tr(errors.password.message ?? "") : null}</FieldError>
            </div>
          </div>

          {errorMessage && (
            <Alert variant="danger" className="ml-14 w-auto animate-slide-up max-lg:hidden">
              <AlertTriangle />
              <span>{errorMessage}</span>
            </Alert>
          )}

          {/* Lined up with the input boxes, not the icons beside them (icon 44px + gap 12px). */}
          <Button type="submit" size="xl" className="!mt-5 h-11 w-full rounded-full text-[15px] shadow-[0_6px_16px_rgba(17,115,101,0.22)] transition-transform active:scale-[0.98] lg:!mt-7 lg:ml-14 lg:h-14 lg:w-[calc(100%-3.5rem)] lg:bg-[#156b55] lg:text-[16px] lg:font-semibold lg:shadow-[0_8px_20px_rgba(27,111,94,0.25)] lg:hover:bg-[#0f5545] lg:dark:bg-primary max-lg:!mt-4 max-lg:h-11 max-lg:bg-[#156b55] max-lg:text-[15px] max-lg:shadow-[0_6px_14px_rgba(27,111,94,0.25)]" disabled={isSubmitting}>
            {isSubmitting ? <><Loader2 className="h-4 w-4 animate-spin" /> {tr("signIn")}...</> : <><LogIn />{tr("signIn")}</>}
          </Button>
        </form>

        <div className="my-5 flex items-center gap-3 text-xs text-accent-faint lg:my-6 max-lg:my-2.5 max-lg:text-[13px] max-lg:!text-[#3a5468] max-lg:dark:!text-accent-subtle">
          <span className="h-px flex-1 bg-border max-lg:!bg-[#d5dde8] max-lg:dark:!bg-border" />{tr("orDivider")}<span className="h-px flex-1 bg-border max-lg:!bg-[#d5dde8] max-lg:dark:!bg-border" />
        </div>

        <div className={cn("mb-3", isSubmitting && "pointer-events-none opacity-60")}>
          <GoogleSignInButton className="lg:ml-14 lg:h-14 lg:w-[calc(100%-3.5rem)]" language={language} label={tr("gContinue")} onToken={onGoogle} onFail={() => setErrorMessage(tr("gErrFailed"))} />
        </div>

        <p className="text-center text-[13.5px] text-accent-subtle lg:text-sm max-lg:text-[13.5px] max-lg:!text-[#3a5468] max-lg:dark:!text-accent-subtle">
          {tr("noAccountYet")}{" "}
          <Link to="/auth/register" className="inline-block py-2 pl-1 font-semibold text-primary hover:underline max-lg:!text-[#156b55] max-lg:dark:!text-primary">
            {tr("createAccount")}
          </Link>
        </p>

        <Link to="/auth/info" className="group relative mt-6 flex items-center gap-4 overflow-hidden rounded-[20px] bg-[#eaf5f1] py-4 pl-4 pr-4 transition-colors hover:bg-[#e1f1eb] dark:bg-surface-tertiary max-lg:hidden">
          <SolidPaw className="pointer-events-none absolute -bottom-3 right-2 h-12 w-12 -rotate-12 text-[#156b55]/10" />
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#d2efe1] dark:bg-primary/15"><SolidPaw className="h-6 w-6 text-[#156b55] dark:text-primary" /></span>
          <span className="relative min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-[#156b55] dark:text-primary">{tr("petHealthMatters")}</span>
            <span className="mt-0.5 block text-[13.5px] leading-snug text-[#3a5468] dark:text-accent-muted">{tr("petHealthMattersDesc")}</span>
          </span>
          <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#156b55] shadow-sm transition-transform group-hover:translate-x-0.5 dark:bg-surface dark:text-primary"><ChevronRight className="h-5 w-5" /></span>
        </Link>
        </div>

        {/* Phones: "Your pet's health matters" as its own tinted card under the form (design), opening how SathSuwā works. */}
        <Link to="/auth/info" className="relative mt-3 flex items-center gap-3 overflow-hidden rounded-[22px] bg-gradient-to-r from-[#e8f8ef] to-[#ddf3e8] py-3 pl-3 pr-2.5 shadow-[0_4px_16px_rgba(14,59,67,0.05)] dark:from-surface dark:to-surface-secondary lg:hidden">
          <SolidPaw className="pointer-events-none absolute right-[13%] top-2 h-7 w-7 rotate-12 text-[#bfe8d3] dark:text-primary/20" />
          <span className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full bg-[#c8eedb] dark:bg-primary/15"><SolidPaw className="h-7 w-7 text-[#0f5545] dark:text-primary" /></span>
          <span className="relative min-w-0 flex-1">
            <span className="block text-[14.5px] font-semibold text-[#156b55] dark:text-primary">{tr("petHealthMatters")}</span>
            <span className="mt-0.5 block text-[12.5px]/[1.4] text-[#3a5468] dark:text-accent-muted">{tr("petHealthMattersDesc")}</span>
          </span>
          <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#163a6b] shadow-sm dark:bg-surface dark:text-accent"><ChevronRight className="h-5 w-5" /></span>
        </Link>
      </div>
    </AuthLayout>
  );
}
