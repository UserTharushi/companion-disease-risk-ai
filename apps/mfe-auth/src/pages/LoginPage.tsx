import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useDocumentTitle } from "../components/AppStatus";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Heart, Loader2, Lock, LogIn, Mail, PawPrint } from "lucide-react";
import { AuthError, loginUser } from "../lib/auth-api";
import { toast } from "../lib/use-toast";
import {
  getAccessToken, saveAccessToken, saveProfileName, getVerifiedRole,
  saveSelectedRole, syncServerRole, normalizeUserRole,
} from "../lib/session";
import petsCutout from "../assets/images/pets-cutout.png";
import { AuthLayout } from "../components/AuthLayout";
import { AuthBackLink } from "../components/BackButton";
import { redirectToPets } from "../lib/post-auth-redirect";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Alert } from "../components/ui/alert";
import { AlertTriangle, Clock } from "lucide-react";
import { getAppLanguage, t, useLanguageStore } from "../lib/language";
import { FieldError } from "../components/ui/field";

// Messages are translation keys, resolved at render so validation errors
// follow the reader's language instead of being fixed at module load.
const loginSchema = z.object({
  email: z.string().email("errEmailInvalid"),
  password: z.string().min(6, "errPasswordMin6"),
});

type LoginForm = z.infer<typeof loginSchema>;

// auth-service error code -> translation key
const ACCOUNT_STATE_MESSAGES: Record<string, string> = {
  account_pending: "accountPendingApproval",
  account_rejected: "accountRejected",
  account_inactive: "accountDeactivated",
  invalid_credentials: "errInvalidCredentials",
};

export function LoginPage() {
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  const verifiedRole = getVerifiedRole();
  const [searchParams] = useSearchParams();
  const sessionExpired = searchParams.get("expired") === "1";
  useDocumentTitle(tr("signIn"));

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  if (getAccessToken()) {
    const path = verifiedRole === "veterinarian" ? "/vet-dashboard" : verifiedRole === "admin" ? "/admin-dashboard" : "/pets";
    return <Navigate to={path} replace />;
  }

  const onSubmit = handleSubmit(async (values) => {
    try {
      setErrorMessage(null);
      setIsSubmitting(true);

      const { token, displayName, role, mustChangePassword } = await loginUser({ email: values.email, password: values.password });
      // The server is the source of truth for the account's role — route by it
      const authenticatedRole = normalizeUserRole(role);
      if (!authenticatedRole) {
        setErrorMessage(tr("unsupportedRole"));
        return;
      }

      syncServerRole(values.email, authenticatedRole);
      saveSelectedRole(authenticatedRole);
      saveProfileName(displayName || values.email.split("@")[0], authenticatedRole);
      saveAccessToken(token);

      // Sync the locally chosen language to the profile so backend agents
      // (monitoring notifications) use it too
      void import("../lib/auth-api")
        .then(({ updateMyProfile }) => updateMyProfile(token, { preferredLanguage: getAppLanguage() }))
        .catch(() => undefined);

      toast({ title: tr("signedInToast"), variant: "success" });
      if (mustChangePassword) {
        // Admin-provisioned account with a temporary password — force a change
        navigate("/auth/change-password", { replace: true });
        return;
      }
      redirectToPets(navigate);
    } catch (error: unknown) {
      // Account-state refusals come with a code so they read in the user's
      // language; anything else falls back to the server's message.
      const codeKey = error instanceof AuthError && error.code ? ACCOUNT_STATE_MESSAGES[error.code] : undefined;
      const msg = codeKey ? tr(codeKey) : error instanceof Error ? error.message : tr("authFailed");
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  });

  const iconTile = "mt-[24px] flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e9f5f0] text-primary max-lg:dark:bg-primary/15 [&>svg]:h-[18px] [&>svg]:w-[18px] lg:mt-6 lg:h-11 lg:w-11 lg:bg-surface lg:shadow-sm lg:ring-1 lg:ring-border";
  const inputCls = "h-11 rounded-xl bg-surface";

  return (
    <AuthLayout wide>
      <div className="animate-slide-up">
        {/* Phones: the heading on the left, the retriever and cat on the right (design). */}
        <div className="relative">
          <img src={petsCutout} alt="" aria-hidden="true" className="pointer-events-none absolute -right-4 -top-2 w-[48%] max-w-[220px] lg:hidden" />
          <div className="relative max-lg:min-h-[92px]">
            <AuthBackLink fallback="/auth" className="!mb-3 sm:!mb-5" />
            <p className="text-[13px] font-medium text-primary">{tr("welcomeBackLabel")}</p>
            <h1 className="mt-1 text-[21px]/[1.2] font-bold tracking-tight text-[#0e3b43] dark:text-accent lg:text-[26px]/[1.2]">{tr("signIn")}</h1>
          </div>
          <p className="relative mt-1 text-[13px] text-accent-subtle sm:text-[15px]">{tr("enterCredentials")}</p>
        </div>

        {/* Phones: form, divider, sign-up link and the note sit in one white card. */}
        <div className="max-lg:mt-5 max-lg:rounded-[22px] max-lg:border max-lg:border-[#e3efea] max-lg:bg-surface max-lg:p-4 max-lg:shadow-[0_8px_26px_rgba(14,59,67,0.07)] max-lg:dark:border-border">

        {sessionExpired && !errorMessage ? (
          <Alert variant="info" className="mt-5">
            <Clock />
            <span>{tr("sessionExpired")}</span>
          </Alert>
        ) : null}

        <form onSubmit={onSubmit} className="space-y-4 max-sm:[&_label]:text-[13px] max-sm:[&_input]:h-10 max-sm:[&_input::placeholder]:text-[13.5px] lg:mt-6">
          <div className="flex items-start gap-3">
            <span className={iconTile}><Mail className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1 space-y-1.5">
              <Label htmlFor="email">{tr("emailAddressLabel")}</Label>
              <Input
                {...register("email")} aria-invalid={errors.email ? true : undefined}
                id="email"
                type="email"
                autoComplete="email"
                placeholder={tr("emailPlaceholder")}
                className={inputCls}
              />
              <FieldError>{errors.email ? tr(errors.email.message ?? "") : null}</FieldError>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className={iconTile}><Lock className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">{tr("password")}</Label>
                <Link to="/auth/forgot-password" className="-my-2 inline-block py-2 text-[13px] font-medium text-primary hover:underline">
                  {tr("forgotPasswordQ")}
                </Link>
              </div>
              <div className="relative">
                <Input
                  {...register("password")} aria-invalid={errors.password ? true : undefined}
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
            <Alert variant="danger" className="ml-14 w-auto animate-slide-up">
              <AlertTriangle />
              <span>{errorMessage}</span>
            </Alert>
          )}

          {/* Lined up with the input boxes, not the icons beside them (icon 44px + gap 12px). */}
          <Button type="submit" size="xl" className="!mt-5 h-11 w-full rounded-full text-[15px] shadow-[0_6px_16px_rgba(17,115,101,0.22)] lg:h-12 transition-transform active:scale-[0.98] lg:ml-14 lg:w-[calc(100%-3.5rem)] lg:shadow-none" disabled={isSubmitting}>
            {isSubmitting ? <><Loader2 className="h-4 w-4 animate-spin" /> {tr("signIn")}...</> : <><LogIn />{tr("signIn")}</>}
          </Button>
        </form>

        <div className="my-5 flex items-center gap-3 text-xs text-accent-faint lg:my-6">
          <span className="h-px flex-1 bg-border" />{tr("orDivider")}<span className="h-px flex-1 bg-border" />
        </div>

        <p className="text-center text-[13.5px] text-accent-subtle lg:text-sm">
          {tr("noAccountYet")}{" "}
          <Link to="/auth/register" className="inline-block py-2 font-semibold text-primary hover:underline">
            {tr("createAccount")}
          </Link>
        </p>

        <div className="relative isolate mt-5 overflow-hidden rounded-2xl bg-[#eef6f4] p-4 dark:bg-surface-tertiary lg:mt-6 lg:p-5">
          <PawPrint aria-hidden="true" className="absolute -bottom-2 right-4 -z-10 h-12 w-12 -rotate-12 fill-current text-primary/10" />
          <Heart aria-hidden="true" className="absolute right-4 top-4 h-5 w-5 text-primary" />
          <div className="flex gap-4 pr-8">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-white shadow-sm"><PawPrint className="h-6 w-6 fill-current" /></span>
            <div>
              <p className="text-[14px] font-semibold text-primary sm:text-[15px]">{tr("petHealthMatters")}</p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-accent-subtle sm:text-[13px]">{tr("petHealthMattersDesc")}</p>
            </div>
          </div>
        </div>
        </div>
      </div>
    </AuthLayout>
  );
}
