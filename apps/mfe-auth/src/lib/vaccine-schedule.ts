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

/** Months for the add-pet form's frequency choice; null for "Custom". */
export function monthsForFrequency(frequency: string): number | null {
  if (frequency === "Annual") return 12;
  if (frequency === "Every 6 months") return 6;
  return null;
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
