const PET_SERVICE_URL = process.env.PET_SERVICE_URL || "http://localhost:4002";

export type Caller = { uid: string; role: string };
export type AllowedPet = { id: string; ownerId: string };
export type PetAccess = { pet: AllowedPet } | { status: number; message: string };

/**
 * The pet, if this caller may see it, else an HTTP status and message.
 *
 * pet-service already decides who may open a pet (its owner, a vet holding an
 * active grant, an admin), so the question is put to it under the caller's own
 * identity rather than answered a second time here. Fails closed: no answer
 * means no access.
 */
export async function petFor(caller: Caller, petId: unknown): Promise<PetAccess> {
  const id = String(petId ?? "");
  if (!/^[0-9a-f]{24}$/i.test(id)) return { status: 403, message: "You don't have access to this pet" };
  try {
    const response = await fetch(`${PET_SERVICE_URL}/api/pets/${id}`, {
      headers: { "x-user-id": caller.uid, "x-user-role": caller.role },
    });
    if (response.status === 403 || response.status === 404) return { status: 403, message: "You don't have access to this pet" };
    const body = (await response.json()) as { data?: AllowedPet };
    if (response.ok && body.data?.ownerId) return { pet: body.data };
  } catch (err) {
    console.warn("[vaccination-service] pet check failed; denying", err);
  }
  return { status: 503, message: "Could not check access to this pet. Please try again." };
}
