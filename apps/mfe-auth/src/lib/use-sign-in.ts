import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AuthError, googleLogin } from "./auth-api";
import { getAppLanguage, t, useLanguageStore } from "./language";
import { redirectToPets } from "./post-auth-redirect";
import { getSelectedRole, normalizeUserRole, saveAccessToken, saveProfileName, saveSelectedRole, syncServerRole } from "./session";
import { toast } from "./use-toast";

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

/** Signing in, shared by the password form and "Continue with Google" on the sign-in and sign-up pages. */
export function useSignIn() {
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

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
      // Notifications are offered once, right after this sign-in (PushLoginPrompt), and nowhere else.
      try { sessionStorage.setItem("sathsuwa_push_ask", "1"); } catch { /* private mode */ }

      // Sync the locally chosen language to the profile so backend agents
      // (monitoring notifications) use it too
      void import("./auth-api")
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
      let msg = codeKey ? tr(codeKey) : error instanceof Error ? error.message : tr("authFailed");
      // A rejected vet sign-up carries the administrator's reason, when one was given.
      if (error instanceof AuthError && error.code === "account_rejected" && error.detail) msg = `${msg} ${tr("k1RejectedBecause").replace("{reason}", error.detail)}`;
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  }

  const onGoogle = (idToken: string) => signIn(() => googleLogin(idToken, getSelectedRole() ?? undefined, getAppLanguage()));
  return { signIn, onGoogle, errorMessage, setErrorMessage, isSubmitting, setIsSubmitting };
}
