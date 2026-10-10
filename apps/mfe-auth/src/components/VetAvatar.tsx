import { useEffect, useState } from "react";
import { getVetPhotos } from "../lib/access-api";
import { cn } from "../lib/utils";

// Photos already fetched this session, by vet account id ("" = has none).
// Clinic lists re-render and poll, so each id is asked for only once.
const photoCache = new Map<string, string>();
const listeners = new Set<() => void>();

async function loadPhotos(ids: string[]) {
  const missing = ids.filter((id) => !photoCache.has(id));
  if (!missing.length) return;
  missing.forEach((id) => photoCache.set(id, "")); // mark as in flight
  try {
    const rows = await getVetPhotos(missing);
    rows.forEach((row) => photoCache.set(row.id, row.photoURL));
    listeners.forEach((notify) => notify());
  } catch {
    // Not fatal: the avatar keeps its initials. Allow a retry later.
    missing.forEach((id) => photoCache.delete(id));
  }
}

/**
 * Loads the profile photos of the vet accounts linked to the surgeons on
 * screen and returns a lookup by account id.
 */
export function useVetPhotos(userIds: Array<string | undefined>): Map<string, string> {
  const [, setVersion] = useState(0);
  const ids = Array.from(new Set(userIds.filter((id): id is string => Boolean(id)))).sort();
  const key = ids.join(",");
  useEffect(() => {
    const notify = () => setVersion((v) => v + 1);
    listeners.add(notify);
    void loadPhotos(ids);
    return () => { listeners.delete(notify); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return photoCache;
}

/** A vet's photo, or their initials on the teal gradient when there is none. */
export function VetAvatar({ name, photoUrl, className }: { name: string; photoUrl?: string; className?: string }) {
  const initials = name.replace(/^dr\.?\s+/i, "").split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase() || "?";
  return photoUrl ? (
    <img src={photoUrl} alt={name} className={cn("h-11 w-11 shrink-0 rounded-full object-cover ring-2 ring-surface shadow-sm", className)} />
  ) : (
    <span aria-hidden="true" className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#3aa892] to-[#117365] text-sm font-bold text-white shadow-sm", className)}>
      {initials}
    </span>
  );
}
