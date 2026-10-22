import type { FormEvent } from "react";

/**
 * "tHARUSHI rANASINGHE" → "Tharushi Ranasinghe": each word starts with a
 * capital and the rest is lower case (also after "-" and "'", e.g. Mary-Jane,
 * O'Neil). Sinhala and Tamil have no letter case and pass through unchanged.
 */
export function toNameCase(value: string): string {
  return value.toLocaleLowerCase("en").replace(/(^|[\s\-'])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toLocaleUpperCase("en"));
}

/**
 * onInput handler for name fields. It rewrites the field before React's
 * onChange (and react-hook-form's register) read it, and keeps the cursor
 * where it was, so editing the middle of a name doesn't jump to the end.
 */
export function nameCaseOnInput(e: FormEvent<HTMLInputElement>) {
  const el = e.currentTarget;
  const next = toNameCase(el.value);
  if (next === el.value) return;
  const start = el.selectionStart;
  const end = el.selectionEnd;
  el.value = next;
  if (start !== null && end !== null) el.setSelectionRange(start, end);
}
