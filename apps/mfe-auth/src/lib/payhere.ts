import { API_BASE_URL } from "./api-base";
import { getAccessToken } from "./session";
import { getMyProfile } from "./auth-api";

/**
 * PayHere hosted checkout (Sri Lanka). The server builds and signs the form
 * (clinic-service services/payhere.ts); the browser only posts it to PayHere,
 * so card details never pass through SathSuwā. The order is marked paid by
 * PayHere's own notify call to the server, never by this page.
 */
export type PayhereCheckout = { action: string; fields: Record<string, string> };

/** Where PayHere sends the owner back (this app) and calls the server (the API). */
export function payhereBases() {
  const app = window.location.origin;
  return { returnBase: app, notifyBase: API_BASE_URL || app };
}

/** PayHere needs the customer's email; it is the signed-in account's. */
export async function payhereEmail(): Promise<string> {
  const token = getAccessToken();
  if (!token) throw new Error("Not signed in");
  const profile = await getMyProfile(token);
  return profile.email;
}

/** Leave for PayHere's payment page. */
export function goToPayhere(checkout: PayhereCheckout) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = checkout.action;
  for (const [name, value] of Object.entries(checkout.fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}
