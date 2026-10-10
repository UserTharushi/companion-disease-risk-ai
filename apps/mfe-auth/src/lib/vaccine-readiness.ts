import type { BoardingVaccine } from "./boarding-api";
import type { VaccinationRecord } from "./vaccination-api";

/**
 * "Is my pet ready for this boarding place?"
 *
 * Boarding places ask for proof of certain vaccinations. Vaccine names in the
 * records are free text ("Rabies Vaccine", "DHPPi", "Parvo virus"), so each
 * requirement is matched by the names it is commonly given. A record counts
 * if its next due date is after the pet is collected — a vaccine that lapses
 * mid-stay is flagged, because that is exactly when the place will ask.
 */

const PATTERNS: Record<BoardingVaccine, RegExp> = {
  rabies: /rabies/i,
  dhpp: /dhpp|dapp|da2pp|dhlpp|distemper|parvo|\b[5-9][- ]?in[- ]?1\b|canine core/i,
  kennel_cough: /kennel|bordetella/i,
  fvrcp: /fvrcp|rhinotracheitis|calici|panleu|tricat|feline core|\b[34][- ]?in[- ]?1\b/i,
};

/** Which requirements apply to which species (DHPP is a dog vaccine, FVRCP a cat one). */
const APPLIES_TO: Record<BoardingVaccine, Array<"dog" | "cat">> = {
  rabies: ["dog", "cat"],
  dhpp: ["dog"],
  kennel_cough: ["dog"],
  fvrcp: ["cat"],
};

export type VaccineCheck = {
  vaccine: BoardingVaccine;
  status: "ok" | "due" | "missing";
  /** The matching record's name and next due date, when there is one. */
  recordName?: string;
  dueDate?: string;
};

export type Readiness = { ready: boolean; checks: VaccineCheck[] };

export function requirementsFor(required: BoardingVaccine[], species: "dog" | "cat"): BoardingVaccine[] {
  return required.filter((vaccine) => APPLIES_TO[vaccine].includes(species));
}

/**
 * @param until the last day the pet must be covered (pick-up day; today when
 *              no stay is planned yet).
 */
export function checkReadiness(
  required: BoardingVaccine[],
  species: "dog" | "cat",
  records: VaccinationRecord[],
  until: string,
): Readiness {
  const checks = requirementsFor(required, species).map<VaccineCheck>((vaccine) => {
    const matches = records
      .filter((record) => PATTERNS[vaccine].test(record.vaccineName))
      .sort((a, b) => String(b.administeredAt).localeCompare(String(a.administeredAt)));
    const latest = matches[0];
    if (!latest) return { vaccine, status: "missing" };
    const due = latest.nextDueAt ? String(latest.nextDueAt).slice(0, 10) : undefined;
    return {
      vaccine,
      status: due && due <= until ? "due" : "ok",
      recordName: latest.vaccineName,
      dueDate: due,
    };
  });
  return { ready: checks.every((check) => check.status === "ok"), checks };
}
