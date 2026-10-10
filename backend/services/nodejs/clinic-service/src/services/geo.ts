/**
 * Location helpers shared by the vet-clinic finder and the pet-boarding finder:
 * distance, free-text place search (Nominatim) and live map listings (Overpass).
 * Both OpenStreetMap services are free and keyless; both require an identifying
 * User-Agent under their usage policies.
 */

export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * earthRadiusKm * Math.asin(Math.sqrt(h));
}

// ── Real-world discovery: OpenStreetMap POIs (free, no API key) ──
// External results are display-only and merged into the "nearby" lists.

export type OsmPoiKind = "veterinary" | "animal_boarding";

export interface OsmPoi {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  phone?: string;
  website?: string;
}

const FALLBACK_NAME: Record<OsmPoiKind, string> = {
  veterinary: "Veterinary clinic",
  animal_boarding: "Pet boarding",
};

const osmCache = new Map<string, { at: number; data: OsmPoi[] }>();
const OSM_CACHE_MS = 10 * 60 * 1000;

/** Never throws: when Overpass is down or slow the registry results still work. */
export async function fetchOsmPois(kind: OsmPoiKind, lat: number, lng: number, radiusKm: number): Promise<OsmPoi[]> {
  const cacheKey = `${kind}:${lat.toFixed(2)},${lng.toFixed(2)},${Math.round(radiusKm)}`;
  const cached = osmCache.get(cacheKey);
  if (cached && Date.now() - cached.at < OSM_CACHE_MS) return cached.data;

  try {
    const radiusM = Math.min(radiusKm, 50) * 1000;
    const query = `[out:json][timeout:12];(node["amenity"="${kind}"](around:${radiusM},${lat},${lng});way["amenity"="${kind}"](around:${radiusM},${lat},${lng}););out center 25;`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 13000);
    const response = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        // Overpass usage policy requires an identifying User-Agent (406 otherwise)
        "User-Agent": "CompanionDiseaseRiskAI/1.0 (academic FYP; vet and pet-boarding discovery)",
        Accept: "application/json",
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!response.ok) return [];
    const body = (await response.json()) as { elements?: Array<Record<string, any>> };
    const results: OsmPoi[] = (body.elements ?? [])
      .map((el) => {
        const elLat = typeof el.lat === "number" ? el.lat : el.center?.lat;
        const elLng = typeof el.lon === "number" ? el.lon : el.center?.lon;
        if (typeof elLat !== "number" || typeof elLng !== "number") return null;
        const tags = el.tags ?? {};
        const addressParts = [tags["addr:housenumber"], tags["addr:street"], tags["addr:city"]].filter(Boolean);
        return {
          id: `osm-${el.type}-${el.id}`,
          name: tags.name || FALLBACK_NAME[kind],
          address: addressParts.join(", ") || tags["addr:full"] || "",
          latitude: elLat,
          longitude: elLng,
          phone: tags.phone || tags["contact:phone"] || undefined,
          website: tags.website || tags["contact:website"] || undefined,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
    osmCache.set(cacheKey, { at: Date.now(), data: results });
    return results;
  } catch {
    return [];
  }
}

export type GeocodeMatch = { label: string; latitude: number; longitude: number };

const geocodeCache = new Map<string, { at: number; data: GeocodeMatch[] }>();
const GEOCODE_CACHE_MS = 60 * 60 * 1000;

// Nominatim's usage policy allows one request per second. The address
// fallback below can make several in a row, so requests are spaced out here.
let nextNominatimSlot = 0;
async function nominatimTurn(): Promise<void> {
  const now = Date.now();
  const wait = Math.max(0, nextNominatimSlot - now);
  nextNominatimSlot = Math.max(now, nextNominatimSlot) + 1100;
  if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
}

/** Ask Nominatim for places in Sri Lanka matching a free-text query. Never throws. */
export async function nominatimSearch(query: string): Promise<GeocodeMatch[]> {
  const key = query.trim().toLowerCase();
  if (key.length < 3) return [];

  const cached = geocodeCache.get(key);
  if (cached && Date.now() - cached.at < GEOCODE_CACHE_MS) return cached.data;

  const url =
    "https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=lk&q=" +
    encodeURIComponent(query);

  await nominatimTurn();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  let results: GeocodeMatch[] = [];
  let answered = false;
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        // Nominatim's usage policy requires an identifying User-Agent.
        "User-Agent": "CompanionDiseaseRiskAI/1.0 (academic FYP; clinic geocoding)",
        "Accept-Language": "en",
      },
    });
    if (response.ok) {
      answered = true;
      const body = (await response.json()) as Array<Record<string, unknown>>;
      results = body.map((row) => ({
        label: String(row.display_name ?? ""),
        latitude: Number(row.lat),
        longitude: Number(row.lon),
      }));
    }
  } catch (err) {
    console.warn("[clinic-service] geocode lookup failed", err);
  } finally {
    clearTimeout(timer);
  }

  // Cache real answers, including "no such place". A timeout or error is not
  // an answer: caching it as "no matches" hid a valid address for an hour.
  if (answered) geocodeCache.set(key, { at: Date.now(), data: results });
  return results;
}

/**
 * Less and less specific versions of an address, most specific first:
 *   "No. 8, Lewis Place, Negombo" -> "Lewis Place, Negombo" -> "Negombo"
 * House numbers ("No. 8", "45/2", "156/A") are almost never in OpenStreetMap
 * for Sri Lanka, and a street missing from the map should still find its town.
 */
export function addressFallbacks(address: string): { exact: string[]; broader: string[] } {
  const parts = address.split(",").map((p) => p.trim()).filter(Boolean);
  const isHouseNumber = (p: string) => /^(no\.?\s*)?\d+[a-z]?([/-]\d*[a-z]?)*$/i.test(p);
  const stripNumber = (p: string) => p.replace(/^(no\.?\s*)?\d+[a-z]?([/-]\d*[a-z]?)*\s+/i, "");
  const cleaned = parts.filter((p) => !isHouseNumber(p)).map(stripNumber).filter(Boolean);
  const valid = (q: string) => q.length >= 3;
  // The full address, with and without its house number, counts as exact.
  const exact = [...new Set([address.trim(), cleaned.join(", ")])].filter(valid);
  const broader: string[] = [];
  for (let i = 1; i < cleaned.length; i += 1) {
    const q = cleaned.slice(i).join(", ");
    if (valid(q) && !exact.includes(q) && !broader.includes(q)) broader.push(q);
  }
  return { exact, broader };
}

export type LocatedAddress = {
  matches: GeocodeMatch[];
  /** The version of the address that was found. */
  matchedText: string;
  /** True when only part of the address was found (e.g. just the town). */
  approximate: boolean;
};

/** Find an address, falling back to its street and then its town. */
export async function locateAddress(address: string): Promise<LocatedAddress | null> {
  const { exact, broader } = addressFallbacks(address);
  for (const [list, approximate] of [[exact, false], [broader, true]] as const) {
    for (const query of list) {
      const matches = await nominatimSearch(query);
      if (matches.length) return { matches, matchedText: query, approximate };
    }
  }
  return null;
}
