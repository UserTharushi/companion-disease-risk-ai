/**
 * One set of rules for the whole app, so sign-up, reset, change password, the
 * admin's "Add veterinarian", and the profile forms all agree (phone numbers: components/ui/phone-field.tsx) (and
 * auth-service checks the same ones on the server).
 */
import { z } from "zod";

/** name@domain.tld — an "@", something before it and a dotted domain after it. */
export const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-zA-Z]{2,}$/;
export const isValidEmail = (v: string) => EMAIL_RE.test(v.trim());

/** Passwords: at least 8 characters with a capital letter, a small letter and a number. */
export const PASSWORD_MIN = 8;
export const passwordChecks = (pw: string) => [
  { key: "pwCheckLength", ok: pw.length >= PASSWORD_MIN },
  { key: "pwCheckUpper", ok: /[A-Z]/.test(pw) },
  { key: "pwCheckLower", ok: /[a-z]/.test(pw) },
  { key: "pwCheckNumber", ok: /\d/.test(pw) },
];
export const isStrongPassword = (pw: string) => passwordChecks(pw).every((c) => c.ok);
/** The translation key of the first rule a password breaks, or null. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < PASSWORD_MIN) return "errPasswordMin8";
  if (!isStrongPassword(pw)) return "errPasswordRules";
  return null;
}

/** The email key to show, or null: empty → required, no "@" → say so, else the format. */
export function emailProblem(v: string): string | null {
  const s = v.trim();
  if (!s) return "errEmailRequired";
  if (!s.includes("@")) return "errEmailNoAt";
  return isValidEmail(s) ? null : "errEmailInvalid";
}

/** Same email rules for react-hook-form + zod forms (messages are translation keys). */
export const emailSchema = z.string().trim().superRefine((v, ctx) => {
  const key = emailProblem(v);
  if (key) ctx.addIssue({ code: z.ZodIssueCode.custom, message: key });
});
/** A new password (sign-up, reset): the same rules as `passwordProblem`. */
export const newPasswordSchema = z.string().superRefine((v, ctx) => {
  const key = passwordProblem(v);
  if (key) ctx.addIssue({ code: z.ZodIssueCode.custom, message: key });
});
