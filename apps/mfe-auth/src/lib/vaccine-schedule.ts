/**
 * Usual gap before the next dose, so the "next due" date can be filled in for
 * the owner (they can still change it). Boosters are yearly for the core
 * vaccines; worming and flea/tick treatment are routine, not yearly. These are
 * general defaults — a vet's own date always wins.
 */
const RULES: Array<{ match: RegExp; months: number }> = [
  { match: /flea|tick/i, months: 1 },
  { match: /worm|deworm/i, months: 3 },
  { match: /rabies|dhpp|dapp|da2pp|distemper|parvo|lepto|bordetella|kennel|fvrcp|felv|leukemia|calici|panleuk/i, months: 12 },
];

/** Months until the next dose for a vaccine name; 12 when unknown. */
export function monthsUntilNext(vaccineName: string): number {
  return RULES.find((r) => r.match.test(vaccineName))?.months ?? 12;
}

export type FrequencyUnit = "weeks" | "months" | "years";

/**
 * The add-pet form's frequency, read back: "Annual", "Every 6 months", or an owner's own
 * "Every {n} weeks|months|years" (the Custom choice). Stored as that plain English string;
 * shown through `frequencyLabel`. Null when it can't be read (old "Custom" rows).
 */
export function parseFrequency(frequency: string): { n: number; unit: FrequencyUnit } | null {
  if (frequency === "Annual") return { n: 1, unit: "years" };
  const m = /^Every (\d{1,3}) (week|month|year)s?$/.exec(frequency.trim());
  if (!m || Number(m[1]) < 1) return null;
  return { n: Number(m[1]), unit: `${m[2]}s` as FrequencyUnit };
}

export function frequencyValue(n: number, unit: FrequencyUnit): string {
  return `Every ${n} ${n === 1 ? unit.slice(0, -1) : unit}`;
}

/** Months for a frequency (years count as 12); null for weeks or an unreadable value. */
export function monthsForFrequency(frequency: string): number | null {
  const f = parseFrequency(frequency);
  if (!f || f.unit === "weeks") return null;
  return f.unit === "years" ? f.n * 12 : f.n;
}

/** The next dose after `dateKey` for a frequency; "" when either is missing. */
export function nextDueFromFrequency(dateKey: string, frequency: string): string {
  const f = parseFrequency(frequency);
  if (!dateKey || !f) return "";
  if (f.unit !== "weeks") return addMonths(dateKey, f.unit === "years" ? f.n * 12 : f.n);
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return "";
  const t = new Date(y, m - 1, d + f.n * 7);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}

/** A frequency in the reader's language ("Annual" and "Every 6 months" keep their own words). */
export function frequencyLabel(frequency: string, tr: (key: string) => string): string {
  if (frequency === "Annual") return tr("annual");
  if (frequency === "Every 6 months") return tr("everySixMonths");
  const f = parseFrequency(frequency);
  return f ? tr(`freqEveryN_${f.unit}`).replace("{n}", String(f.n)) : frequency === "Custom" ? tr("custom") : frequency;
}

/** "YYYY-MM-DD" plus whole months (end-of-month safe: 31 Jan + 1 → 28/29 Feb). */
export function addMonths(dateKey: string, months: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return "";
  const target = new Date(y, m - 1 + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d, lastDay));
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}-${String(target.getDate()).padStart(2, "0")}`;
}
