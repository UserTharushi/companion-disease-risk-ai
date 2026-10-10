import { listVaccinations, type VaccinationRecord } from "../../lib/vaccination-api";

/**
 * A pet's vaccination records for boarding checks.
 *
 * The vaccine an owner typed on the add-pet form is stored on the pet itself,
 * not in vaccination-service, so it is added here (unless the same vaccine is
 * already recorded) — otherwise a pet with a perfectly valid rabies shot would
 * be reported as "no record" (the pet profile's history does the same).
 */
export async function loadPetVaccinations(pet: {
  id: string;
  vaccinationName?: string;
  vaccinationDate?: string;
  nextVaccinationDate?: string;
}): Promise<VaccinationRecord[]> {
  const records = await listVaccinations(pet.id).catch(() => [] as VaccinationRecord[]);
  const name = pet.vaccinationName?.trim();
  if (name && !records.some((r) => r.vaccineName.trim().toLowerCase() === name.toLowerCase())) {
    records.push({
      id: `pet-form-${pet.id}`,
      petId: pet.id,
      vaccineName: name,
      administeredAt: pet.vaccinationDate || "",
      nextDueAt: pet.nextVaccinationDate || "",
    });
  }
  return records;
}
