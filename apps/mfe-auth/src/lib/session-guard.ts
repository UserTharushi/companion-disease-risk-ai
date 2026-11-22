import { API_BASE_URL } from "./api-base";
import { getAccessToken, logout } from "./session";

/**
 * Sends the user back to sign-in when their session is no longer valid.
 *
 * The API answers 401 once a token expires or is revoked. Each screen handled
 * that on its own (usually as a generic "failed to load" toast), so an expired
 * session looked like the app breaking piece by piece. This watches every API
 * response in one place: on a 401 for a signed-in user it clears the session
 * and opens the sign-in page with an explanation.
 *
 * Sign-in / sign-up / password calls are excluded — a 401 there means wrong
 * credentials, which those forms already explain.
 */
const CREDENTIAL_ENDPOINTS = /\/api\/auth\/(login|register|google|forgot-password|reset-password|change-password)/;

let installed = false;

export function installSessionGuard() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const response = await originalFetch(input, init);
    if (response.status === 401) {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.startsWith(API_BASE_URL) && !CREDENTIAL_ENDPOINTS.test(url) && getAccessToken()) {
        logout();
        if (!window.location.pathname.startsWith("/auth/login")) {
          window.location.assign("/auth/login?expired=1");
        }
      }
    }
    return response;
  };
}
