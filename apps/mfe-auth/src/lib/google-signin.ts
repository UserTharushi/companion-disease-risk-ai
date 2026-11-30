import { API_BASE_URL } from "./api-base";

/**
 * "Continue with Google" via Google Identity Services. Google draws its own
 * button (its brand rules require that), returns a signed ID token for our
 * OAuth client, and auth-service verifies it before signing the person in.
 * The client ID comes from auth-service (GOOGLE_OAUTH_CLIENT_ID), so turning
 * Google on needs no front-end rebuild; without it the button is not shown.
 */

type GoogleButtonOptions = {
  type: "standard";
  theme: "outline";
  size: "large";
  shape: "pill";
  text: "continue_with";
  logo_alignment: "center";
  width: number;
  locale: string;
};
type GoogleId = {
  initialize: (config: { client_id: string; callback: (r: { credential?: string }) => void; ux_mode: "popup"; auto_select: false; cancel_on_tap_outside: true }) => void;
  renderButton: (el: HTMLElement, options: GoogleButtonOptions) => void;
  disableAutoSelect: () => void;
};
declare global {
  interface Window { google?: { accounts?: { id?: GoogleId } } }
}

let configPromise: Promise<string | null> | null = null;
/** The OAuth client ID, or null when Google sign-in isn't set up. A null answer isn't kept, so it can be asked again. */
export function googleClientId(): Promise<string | null> {
  configPromise ??= fetch(`${API_BASE_URL}/api/auth/google/config`)
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => (d?.data?.clientId as string | null) ?? null)
    .catch(() => null)
    .then((id) => { if (!id) configPromise = null; return id; });
  return configPromise;
}

let scriptPromise: Promise<GoogleId> | null = null;
function loadGis(): Promise<GoogleId> {
  scriptPromise ??= new Promise<GoogleId>((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve(window.google.accounts.id);
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.defer = true;
    s.onload = () => (window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error("gis")));
    s.onerror = () => { scriptPromise = null; reject(new Error("gis")); };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

/** Draws Google's "Continue with Google" button into `el`; `onToken` gets the ID token. */
export async function renderGoogleButton(el: HTMLElement, clientId: string, language: string, onToken: (idToken: string) => void): Promise<void> {
  const gis = await loadGis();
  gis.initialize({
    client_id: clientId,
    callback: (r) => { if (r.credential) onToken(r.credential); },
    ux_mode: "popup",
    auto_select: false,
    cancel_on_tap_outside: true,
  });
  el.innerHTML = "";
  gis.renderButton(el, {
    type: "standard",
    theme: "outline",
    size: "large",
    shape: "pill",
    text: "continue_with",
    logo_alignment: "center",
    // Google's button is 200–400px wide; match the form.
    width: Math.max(200, Math.min(400, Math.round(el.clientWidth || 320))),
    locale: language === "si" ? "si" : language === "ta" ? "ta" : "en",
  });
}
