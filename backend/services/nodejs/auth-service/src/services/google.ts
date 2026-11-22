import jwt, { type JwtPayload } from "jsonwebtoken";

/**
 * "Continue with Google" (Google Identity Services).
 *
 * The browser gets a Google-signed ID token for this app's OAuth client and
 * sends it here; nothing about the person is trusted until the token's RS256
 * signature checks out against Google's published certificates, its audience
 * is our client ID, its issuer is Google and its email is verified. Only then
 * does auth-service sign the person in with its own JWT — the Google token is
 * never stored or used again.
 *
 * Configured by one setting, GOOGLE_OAUTH_CLIENT_ID (a public identifier, not
 * a secret). Unset ⇒ the sign-in page hides the button.
 */

const CERTS_URL = "https://www.googleapis.com/oauth2/v1/certs";
const ISSUERS: [string, ...string[]] = ["accounts.google.com", "https://accounts.google.com"];

export type GoogleIdentity = { sub: string; email: string; name: string };

export function googleClientId(): string | null {
  const id = (process.env.GOOGLE_OAUTH_CLIENT_ID || "").trim();
  return id && id.endsWith(".apps.googleusercontent.com") ? id : null;
}

function fail(message: string, statusCode: number, code: string): Error {
  const err = new Error(message) as Error & { statusCode?: number; code?: string };
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

let certCache: { certs: Record<string, string>; expires: number } | null = null;

async function googleCerts(force = false): Promise<Record<string, string>> {
  if (!force && certCache && certCache.expires > Date.now()) return certCache.certs;
  const res = await fetch(CERTS_URL, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw fail("Could not reach Google to check the sign-in", 503, "google_unavailable");
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get("cache-control") || "")?.[1] || 3600);
  certCache = { certs: (await res.json()) as Record<string, string>, expires: Date.now() + maxAge * 1000 };
  return certCache.certs;
}

export async function verifyGoogleIdToken(idToken: unknown): Promise<GoogleIdentity> {
  const clientId = googleClientId();
  if (!clientId) throw fail("Google sign-in is not set up", 503, "google_not_configured");
  if (typeof idToken !== "string" || idToken.length > 4096 || idToken.split(".").length !== 3) {
    throw fail("Invalid Google sign-in", 401, "google_invalid");
  }
  const header = jwt.decode(idToken, { complete: true })?.header;
  if (!header?.kid || header.alg !== "RS256") throw fail("Invalid Google sign-in", 401, "google_invalid");

  // Google rotates its keys; a kid we haven't seen means fetch them again once.
  let cert = (await googleCerts())[header.kid];
  if (!cert) cert = (await googleCerts(true))[header.kid];
  if (!cert) throw fail("Invalid Google sign-in", 401, "google_invalid");

  let payload: JwtPayload;
  try {
    payload = jwt.verify(idToken, cert, { algorithms: ["RS256"], audience: clientId, issuer: ISSUERS }) as JwtPayload;
  } catch {
    throw fail("Invalid or expired Google sign-in", 401, "google_invalid");
  }
  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const verified = payload.email_verified === true || payload.email_verified === "true";
  if (!payload.sub || !email) throw fail("Invalid Google sign-in", 401, "google_invalid");
  if (!verified) throw fail("This Google account's email is not verified", 401, "google_email_unverified");
  const name = typeof payload.name === "string" && payload.name.trim() ? payload.name.trim().slice(0, 100) : email.split("@")[0];
  return { sub: String(payload.sub), email, name };
}
