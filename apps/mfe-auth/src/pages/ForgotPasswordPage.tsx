import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { emailSchema } from "../lib/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Loader2, CheckCircle2, AlertTriangle, Info, Mail, Send } from "lucide-react";
import { useIsPhone } from "../lib/use-phone";
import { PhoneArtFooter } from "../components/PhoneAuthFooter";
import { cn } from "../lib/utils";
import resetHeroD2 from "../assets/images/reset-hero-d2.webp";
import resetFootD2 from "../assets/images/reset-foot-d2.webp";
import resetFootPlainD2 from "../assets/images/reset-foot-plain-d2.webp";
import { AuthLayout } from "../components/AuthLayout";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Alert } from "../components/ui/alert";
import { forgotPassword } from "../lib/auth-api";
import { t, useLanguageStore } from "../lib/language";
import { FieldError } from "../components/ui/field";

// The schema is defined once at module scope, so it stores translation KEYS
// rather than sentences; the key is resolved at render time in the reader's
// current language. Without this, validation errors would always be English.
const schema = z.object({
  email: emailSchema,
});

type FormData = z.infer<typeof schema>;

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState(false);

  const { register, handleSubmit, formState: { errors }, getValues } = useForm<FormData>({
    resolver: zodResolver(schema),
    mode: "onTouched",
  });
  const isPhone = useIsPhone();

  const onSubmit = handleSubmit(async (values) => {
    try {
      setErrorMessage(null);
      setIsSubmitting(true);
      await forgotPassword({ email: values.email });
      setEmailSent(true);
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : tr("errSomethingWrong"));
    } finally {
      setIsSubmitting(false);
    }
  });

  if (isPhone) {
    // Phones ("SathSuwā Pet Password Reset.png"): the design's own top picture (dog, cat, lock bubble, paws) with the
    // heading beside the pets, one white card (email + the "we'll send a link" note), Send Reset Link, Back to Login
    // and the design's footer.
    const en = language === "en";
    const disc = "flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-[#e3f5ec] text-[#156b55] dark:bg-primary/15 dark:text-primary [&>svg]:h-6 [&>svg]:w-6";
    const backToLogin = (
      <p className="mt-4 flex items-center gap-4 px-2">
        <span aria-hidden="true" className="h-px flex-1 bg-[#cfd6df] dark:bg-border" />
        <Link to="/auth/login" className="inline-flex min-h-10 items-center gap-2 text-[15px] font-semibold text-[#156b55] dark:text-primary"><ArrowLeft className="h-[18px] w-[18px]" />{tr("d2BackToLogin")}</Link>
        <span aria-hidden="true" className="h-px flex-1 bg-[#cfd6df] dark:bg-border" />
      </p>
    );
    return (
      <AuthLayout back="/auth/login" phoneArt={resetHeroD2} roundBack phoneNoControls phoneMui="reset" fillMobile>
        <div className="flex flex-1 animate-slide-up flex-col">
          <div className={cn("min-h-[calc(71.6vw-58px)] pr-[52%]", en ? "pt-[calc(31.5vw-70px)]" : "pt-[calc(31.5vw-84px)]")}>
            <h1 className={cn("font-brand font-extrabold text-[#13304a] dark:text-accent", en ? "text-[min(7.3vw,31px)]/[1.12] tracking-[-0.015em]" : "text-[min(4.9vw,19px)]/[1.25]")}>
              {tr(emailSent ? "checkYourEmail" : "d2ForgotTitle")}
            </h1>
            <p className={cn("mt-2 text-[#13304a] dark:text-accent-muted", en ? "text-[min(3.6vw,14.5px)]/[1.38]" : "line-clamp-3 text-[11.5px]/[1.35]")}>{tr(emailSent ? "d2ResetSentSub" : "d2ForgotSub")}</p>
          </div>

          {emailSent ? (
            <>
              <div className="-mx-1 rounded-[24px] bg-white px-4 py-5 shadow-[0_8px_26px_rgba(14,59,67,0.08)] dark:bg-surface">
                <div className="flex items-center gap-3.5">
                  <span className={cn(disc, "bg-success-light text-success-fg")}><CheckCircle2 /></span>
                  <p className="min-w-0 text-[13.5px]/[1.45] text-[#13304a] dark:text-accent-muted">
                    {tr("resetSentPrefix")} <span className="break-all font-semibold text-[#13304a] dark:text-accent">{getValues("email")}</span> {tr("resetSentSuffix")}
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setEmailSent(false)} className="mt-4 flex h-[50px] w-full items-center justify-center gap-2.5 rounded-full bg-[#156b55] px-4 text-[16px] font-semibold text-white shadow-[0_8px_18px_rgba(21,107,85,0.25)] active:scale-[0.98] dark:bg-primary dark:text-[#04211c]">
                <Mail className="h-5 w-5" />{tr("tryDifferentEmail")}
              </button>
              {backToLogin}
            </>
          ) : (
            <form onSubmit={onSubmit}>
              <div className="-mx-1 rounded-[24px] bg-white px-4 pb-4 pt-5 shadow-[0_8px_26px_rgba(14,59,67,0.08)] dark:bg-surface">
                <div className="flex items-center gap-3.5">
                  <span className={disc}><Mail /></span>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Label htmlFor="email" className="whitespace-nowrap text-[15px] font-bold leading-tight !text-[#13304a] dark:!text-accent">{tr("rgEmail")}<span aria-hidden="true" className="text-danger"> *</span></Label>
                    <div className="relative">
                      <Mail aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#13304a] dark:text-accent-subtle" />
                      <Input {...register("email")} aria-invalid={errors.email ? true : undefined} id="email" type="email" autoComplete="email" placeholder={tr("d2EnterEmail")}
                        className="h-[44px] rounded-[14px] !border-[#d8def0] !bg-[#f2f4fb] pl-10 text-[14px] shadow-none placeholder:text-[#7d879a] dark:!border-border dark:!bg-surface-secondary" />
                    </div>
                  </div>
                </div>
                {errors.email ? <FieldError className="mt-1 pl-[66px]">{tr(errors.email.message ?? "")}</FieldError> : null}
                <div className="mt-4 flex items-center gap-3 rounded-[18px] bg-[#e6f5ee] px-4 py-3.5 dark:bg-primary/10">
                  <Info aria-hidden="true" className="h-6 w-6 shrink-0 text-[#156b55] dark:text-primary" />
                  <span aria-hidden="true" className="h-9 w-[1.5px] shrink-0 bg-[#156b55]/60 dark:bg-primary/40" />
                  <p className="min-w-0 text-[13px]/[1.45] text-[#13304a] dark:text-accent-muted">{tr("d2ResetInfo")}</p>
                </div>
              </div>

              {errorMessage && <Alert variant="danger" className="mt-3 animate-slide-up"><AlertTriangle /><span>{errorMessage}</span></Alert>}

              <button type="submit" disabled={isSubmitting} className="mt-5 flex h-[50px] w-full items-center justify-center gap-3 rounded-full bg-[#156b55] px-4 text-[17px] font-semibold text-white shadow-[0_8px_18px_rgba(21,107,85,0.25)] active:scale-[0.98] disabled:opacity-70 dark:bg-primary dark:text-[#04211c]">
                {isSubmitting ? <><Loader2 className="h-5 w-5 animate-spin" />{tr("sendingAction")}</> : <><Send className="h-5 w-5" />{tr("d2SendResetLink")}</>}
              </button>
              {backToLogin}
            </form>
          )}
          <div aria-hidden="true" className="min-h-3 flex-1" />
          <PhoneArtFooter art={resetFootD2} plain={resetFootPlainD2} base="#067d63" english={en} />
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <div className="animate-slide-up">
        <button
          type="button"
          onClick={() => navigate("/auth/login")}
          className="-my-2 mb-4 inline-flex min-h-[40px] items-center gap-1.5 py-2 pr-3 text-sm text-accent-subtle transition hover:text-accent"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {tr("backToSignIn")}
        </button>

        {emailSent ? (
          <div>
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-success-light">
              <CheckCircle2 className="h-5 w-5 text-success-fg" />
            </div>
            <h1 className="text-[22px] font-bold tracking-tight text-accent">{tr("checkYourEmail")}</h1>
            <p className="mt-1.5 text-sm text-accent-subtle">
              {tr("resetSentPrefix")} <span className="font-medium text-accent-muted">{getValues("email")}</span>{" "}
              {tr("resetSentSuffix")}
            </p>

            <div className="mt-8 space-y-2">
              <Button variant="secondary" size="lg" className="w-full" onClick={() => setEmailSent(false)}>
                {tr("tryDifferentEmail")}
              </Button>
              <Button variant="ghost" size="lg" className="w-full" asChild>
                <Link to="/auth/login">{tr("returnToSignIn")}</Link>
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <h1 className="text-[22px] font-bold tracking-tight text-accent">{tr("resetPasswordTitle")}</h1>
            <p className="mt-1.5 text-sm text-accent-subtle">
              {tr("resetPasswordSubtitle")}
            </p>

            <form onSubmit={onSubmit} className="mt-6 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">{tr("email")}</Label>
                <Input {...register("email")} aria-invalid={errors.email ? true : undefined} id="email" type="email" autoComplete="email" placeholder={tr("emailPlaceholder")} />
                <FieldError>{errors.email ? tr(errors.email.message ?? "") : null}</FieldError>
              </div>

              {errorMessage && (
                <Alert variant="danger" className="animate-slide-up">
                  <AlertTriangle />
                  <span>{errorMessage}</span>
                </Alert>
              )}

              <Button type="submit" size="xl" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? <><Loader2 className="h-4 w-4 animate-spin" /> {tr("sendingAction")}</> : tr("sendResetLink")}
              </Button>
            </form>

            <p className="mt-6 text-center text-sm text-accent-subtle">
              {tr("rememberPassword")}{" "}
              <Link to="/auth/login" className="inline-block py-2 font-semibold text-primary hover:underline">{tr("signIn")}</Link>
            </p>
          </div>
        )}
      </div>
    </AuthLayout>
  );
}
