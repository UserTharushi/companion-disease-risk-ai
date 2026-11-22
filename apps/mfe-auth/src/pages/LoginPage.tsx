import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useDocumentTitle } from "../components/AppStatus";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronRight, Eye, EyeOff, Loader2, Lock, LogIn, Mail } from "lucide-react";
import { AuthError, googleLogin, loginUser } from "../lib/auth-api";
import { googleClientId, renderGoogleButton } from "../lib/google-signin";
import { toast } from "../lib/use-toast";
import {
  getAccessToken, saveAccessToken, saveProfileName, getVerifiedRole,
  saveSelectedRole, syncServerRole, normalizeUserRole, getSelectedRole,
} from "../lib/session";
import signinHeroArt from "../assets/images/signin-hero-design.webp";
import { SolidPaw } from "../components/ui/solid-paw";
import { AuthLayout, AuthPawMark } from "../components/AuthLayout";
import { AuthBackLink } from "../components/BackButton";
import { redirectToPets } from "../lib/post-auth-redirect";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Alert } from "../components/ui/alert";
import { AlertTriangle, Clock } from "lucide-react";
import { getAppLanguage, t, useLanguageStore } from "../lib/language";
import { FieldError } from "../components/ui/field";
import { cn } from "../lib/utils";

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
  google_account_mismatch: "gErrMismatch",
  google_vet_signup: "gErrVetSignup",
  google_email_unverified: "gErrUnverified",
  google_invalid: "gErrFailed",
  google_unavailable: "gErrFailed",
  google_not_configured: "gErrFailed",
};

/**
 * Google's own "Continue with Google" button (Google Identity Services), shown
 * only when auth-service has a Google OAuth client ID configured.
 */
function GoogleSignInButton({ language, onToken }: { language: string; onToken: (idToken: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const handler = useRef(onToken);
  handler.current = onToken;
  const [clientId, setClientId] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => { void googleClientId().then(setClientId); }, []);
  useEffect(() => {
    if (!clientId || !ref.current) return;
    renderGoogleButton(ref.current, clientId, language, (token) => handler.current(token)).catch(() => setBroken(true));
  }, [clientId, language]);
  if (!clientId || broken) return null;
  return <div ref={ref} className="flex min-h-11 w-full justify-center" />;
}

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

  // Shared by the password form and "Continue with Google".
  async function signIn(request: () => Promise<{ token: string; displayName: string; role: string; email: string; mustChangePassword?: boolean; created?: boolean }>) {
    try {
      setErrorMessage(null);
      setIsSubmitting(true);

      const { token, displayName, role, email, mustChangePassword, created } = await request();
      // The server is the source of truth for the account's role — route by it
      const authenticatedRole = normalizeUserRole(role);
      if (!authenticatedRole) {
        setErrorMessage(tr("unsupportedRole"));
        return;
      }

      syncServerRole(email, authenticatedRole);
      saveSelectedRole(authenticatedRole);
      saveProfileName(displayName || email.split("@")[0], authenticatedRole);
      saveAccessToken(token);

      // Sync the locally chosen language to the profile so backend agents
      // (monitoring notifications) use it too
      void import("../lib/auth-api")
        .then(({ updateMyProfile }) => updateMyProfile(token, { preferredLanguage: getAppLanguage() }))
        .catch(() => undefined);

      toast({ title: tr(created ? "gCreated" : "signedInToast"), variant: "success" });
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
  }

  const onSubmit = handleSubmit((values) => signIn(async () => ({ ...(await loginUser({ email: values.email, password: values.password })), email: values.email })));
  const onGoogle = (idToken: string) => signIn(() => googleLogin(idToken, getSelectedRole() ?? undefined, getAppLanguage()));

  // Phones ("SathSuwā Pet Health Sign-In.png"): mint icon circles beside soft blue-grey pill fields.
  const iconTile = "mt-[24px] max-lg:mt-[22px] flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e3f5ec] text-[#0f5a3f] max-lg:dark:bg-primary/15 max-lg:dark:text-primary [&>svg]:h-[22px] [&>svg]:w-[22px] lg:mt-[26px] lg:bg-surface lg:text-primary lg:shadow-sm lg:ring-1 lg:ring-border lg:[&>svg]:h-5 lg:[&>svg]:w-5";
  const inputCls = "h-11 rounded-xl bg-surface lg:h-12 max-lg:rounded-[16px] max-lg:!border-[#d6deea] max-lg:!bg-[#f2f6fc] max-lg:h-[42px] max-lg:px-3.5 max-lg:text-[13.5px] max-lg:dark:!border-border max-lg:dark:!bg-surface-secondary";
  const failed = Boolean(errorMessage);

  return (
    <AuthLayout wide back="/auth" phoneArt={signinHeroArt} phoneNoControls snugPhone>
      <div className="animate-slide-up">
        {/* Phones: the heading over the design's artwork, left of the dog and cat; the card starts under the wave. */}
        {/* Desktop: "Go back" as a pill up in the header row, then a centred heading under the paw mark (welcome / role designs). */}
        <div className="max-lg:relative max-lg:min-h-[calc(47.4vw-74px)] max-lg:pb-3 lg:text-center">
          <span className="block lg:[&_button]:!absolute lg:[&_button]:left-[5vw] lg:[&_button]:top-[clamp(20px,1.9vw,34px)] lg:[&_button]:!my-0 lg:[&_button]:!min-h-10 lg:[&_button]:rounded-full lg:[&_button]:border lg:[&_button]:border-[#e3ece9] lg:[&_button]:bg-white lg:[&_button]:!px-4 lg:[&_button]:font-medium lg:[&_button]:text-[#0e3b43] lg:[&_button]:shadow-[0_2px_10px_rgba(14,59,67,0.06)] lg:[&_button:hover]:bg-[#f2faf7] lg:dark:[&_button]:border-border lg:dark:[&_button]:bg-surface lg:dark:[&_button]:text-accent max-lg:[&_button]:!text-[14px] max-lg:[&_button]:!text-[#2d3b55] max-lg:dark:[&_button]:!text-accent-muted max-lg:[&_svg]:h-4 max-lg:[&_svg]:w-4">
            <AuthBackLink fallback="/auth" className="!mb-3 sm:!mb-5 max-lg:!mb-0" />
          </span>
          <AuthPawMark className="mb-3 !h-[clamp(52px,8.6vh,88px)] max-lg:hidden" />
          <p className="flex items-center gap-1.5 text-[13px] font-medium text-primary lg:justify-center lg:text-[15px] lg:font-semibold lg:text-[#1b6f5e] lg:dark:text-primary max-lg:mt-2 max-lg:max-w-[58%] max-lg:text-[14px] max-lg:font-semibold max-lg:!text-[#0f7a4f] max-lg:dark:!text-primary">
            {tr("welcomeBackLabel")}
          </p>
          <h1 className="mt-1 text-[22px]/[1.2] font-bold tracking-tight text-[#0e3b43] dark:text-accent lg:text-[clamp(26px,1.95vw,34px)]/[1.2] max-lg:mt-0.5 max-lg:text-[24px]/[1.2] max-lg:text-[#0b1b3d]">{tr("signIn")}</h1>
          <p className="relative mt-1 text-[13px] text-accent-subtle sm:text-[15px] lg:mt-1.5 lg:text-[clamp(14px,1.05vw,16px)] lg:!text-[#4a6274] lg:dark:!text-accent-muted max-lg:mt-1.5 max-lg:max-w-[64%] max-lg:text-[13px]/[1.35] max-lg:!text-[#3a4a63] max-lg:dark:!text-accent-muted">{tr("enterCredentials")}</p>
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

        <form onSubmit={onSubmit} className="space-y-4 max-lg:space-y-3 max-lg:[&_label]:text-[13px] max-lg:[&_label]:font-medium max-lg:[&_label]:!text-[#2c3a55] max-lg:dark:[&_label]:!text-accent max-sm:[&_input::placeholder]:text-[13.5px] lg:mt-6">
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
                <Link to="/auth/forgot-password" className="-my-2 inline-block py-2 text-[13px] font-medium text-primary hover:underline max-lg:font-semibold max-lg:!text-[#0f7a4f] max-lg:dark:!text-primary">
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
          <Button type="submit" size="xl" className="!mt-5 h-11 w-full rounded-full text-[15px] shadow-[0_6px_16px_rgba(17,115,101,0.22)] transition-transform active:scale-[0.98] lg:!mt-7 lg:ml-14 lg:h-14 lg:w-[calc(100%-3.5rem)] lg:bg-[#1b6f5e] lg:text-[16px] lg:font-semibold lg:shadow-[0_8px_20px_rgba(27,111,94,0.25)] lg:hover:bg-[#155a4c] lg:dark:bg-primary max-lg:!mt-4 max-lg:h-11 max-lg:bg-[#1b6f5e] max-lg:text-[15px] max-lg:shadow-[0_6px_14px_rgba(27,111,94,0.25)]" disabled={isSubmitting}>
            {isSubmitting ? <><Loader2 className="h-4 w-4 animate-spin" /> {tr("signIn")}...</> : <><LogIn />{tr("signIn")}</>}
          </Button>
        </form>

        <div className="my-5 flex items-center gap-3 text-xs text-accent-faint lg:my-6 max-lg:my-2.5 max-lg:text-[13px] max-lg:!text-[#3a4a63] max-lg:dark:!text-accent-subtle">
          <span className="h-px flex-1 bg-border max-lg:!bg-[#d5dde8] max-lg:dark:!bg-border" />{tr("orDivider")}<span className="h-px flex-1 bg-border max-lg:!bg-[#d5dde8] max-lg:dark:!bg-border" />
        </div>

        <div className={cn("mb-3", isSubmitting && "pointer-events-none opacity-60")}>
          <GoogleSignInButton language={language} onToken={onGoogle} />
        </div>

        <p className="text-center text-[13.5px] text-accent-subtle lg:text-sm max-lg:text-[13.5px] max-lg:!text-[#2d3b55] max-lg:dark:!text-accent-subtle">
          {tr("noAccountYet")}{" "}
          <Link to="/auth/register" className="inline-block py-2 pl-1 font-semibold text-primary hover:underline max-lg:!text-[#0f7a4f] max-lg:dark:!text-primary">
            {tr("createAccount")}
          </Link>
        </p>

        <Link to="/auth/info" className="group relative mt-6 flex items-center gap-4 overflow-hidden rounded-[20px] bg-[#eaf5f1] py-4 pl-4 pr-4 transition-colors hover:bg-[#e1f1eb] dark:bg-surface-tertiary max-lg:hidden">
          <SolidPaw className="pointer-events-none absolute -bottom-3 right-2 h-12 w-12 -rotate-12 text-[#1b6f5e]/10" />
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#d2efe1] dark:bg-primary/15"><SolidPaw className="h-6 w-6 text-[#14614f] dark:text-primary" /></span>
          <span className="relative min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-[#14614f] dark:text-primary">{tr("petHealthMatters")}</span>
            <span className="mt-0.5 block text-[13.5px] leading-snug text-[#2a5a5c] dark:text-accent-muted">{tr("petHealthMattersDesc")}</span>
          </span>
          <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#14614f] shadow-sm transition-transform group-hover:translate-x-0.5 dark:bg-surface dark:text-primary"><ChevronRight className="h-5 w-5" /></span>
        </Link>
        </div>

        {/* Phones: "Your pet's health matters" as its own tinted card under the form (design), opening how SathSuwā works. */}
        <Link to="/auth/info" className="relative mt-3 flex items-center gap-3 overflow-hidden rounded-[22px] bg-gradient-to-r from-[#e8f8ef] to-[#ddf3e8] py-3 pl-3 pr-2.5 shadow-[0_4px_16px_rgba(14,59,67,0.05)] dark:from-surface dark:to-surface-secondary lg:hidden">
          <SolidPaw className="pointer-events-none absolute right-[13%] top-2 h-7 w-7 rotate-12 text-[#bfe8d3] dark:text-primary/20" />
          <span className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full bg-[#c8eedb] dark:bg-primary/15"><SolidPaw className="h-7 w-7 text-[#0b5a3a] dark:text-primary" /></span>
          <span className="relative min-w-0 flex-1">
            <span className="block text-[14.5px] font-semibold text-[#0f7a4f] dark:text-primary">{tr("petHealthMatters")}</span>
            <span className="mt-0.5 block text-[12.5px]/[1.4] text-[#3a4a63] dark:text-accent-muted">{tr("petHealthMattersDesc")}</span>
          </span>
          <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#163a6b] shadow-sm dark:bg-surface dark:text-accent"><ChevronRight className="h-5 w-5" /></span>
        </Link>
      </div>
    </AuthLayout>
  );
}
