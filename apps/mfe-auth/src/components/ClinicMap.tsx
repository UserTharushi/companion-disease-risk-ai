import { useEffect } from "react";
import { MapContainer, TileLayer, CircleMarker, Marker, Popup, ZoomControl, useMap } from "react-leaflet";
import L, { type LatLngExpression } from "leaflet";
import "leaflet/dist/leaflet.css";
import { t, useLanguageStore } from "../lib/language";

export type MapClinic = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  distanceKm?: number;
  external?: boolean;
};

// Fit the view to all markers once they're known (and fix Leaflet sizing when
// the map mounts inside a tab that was previously hidden).
function FitToMarkers({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
    if (points.length === 1) {
      map.setView(points[0], 13);
    } else if (points.length > 1) {
      map.fitBounds(points, { padding: [30, 30], maxZoom: 14 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, JSON.stringify(points)]);
  return null;
}

// The phone design's marker: a teardrop pin with a white plus (green = registered clinic,
// amber = OpenStreetMap listing). Drawn as an inline SVG so no image files are needed.
const pinCache = new Map<string, L.DivIcon>();
const PAW_GLYPH = `<g fill="#fff"><ellipse cx="9.6" cy="12.3" rx="1.7" ry="2.2" transform="rotate(-20 9.6 12.3)"/><ellipse cx="13" cy="9.3" rx="1.8" ry="2.3"/><ellipse cx="17" cy="9.3" rx="1.8" ry="2.3"/><ellipse cx="20.4" cy="12.3" rx="1.7" ry="2.2" transform="rotate(20 20.4 12.3)"/><path d="M15 13.2c-2.2 0-4.6 2.8-4.6 4.8 0 1.3 1 2.2 2.4 2.2 1 0 1.5-.5 2.2-.5s1.2.5 2.2.5c1.4 0 2.4-.9 2.4-2.2 0-2-2.4-4.8-4.6-4.8z"/></g>`;

function pinIcon(fill: string, glyph: "plus" | "paw" = "plus", large = false) {
  const cacheKey = `${fill}-${glyph}-${large}`;
  const [w, h] = large ? [42, 53] : [30, 38];
  const hit = pinCache.get(cacheKey);
  if (hit) return hit;
  const icon = L.divIcon({
    className: "",
    iconSize: [w, h],
    iconAnchor: [w / 2, h - 1],
    popupAnchor: [0, 6 - h],
    html: `<svg width="${w}" height="${h}" viewBox="0 0 30 38" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 2px 3px rgba(0,0,0,.25))"><path d="M15 1C7.3 1 1 7.1 1 14.6c0 9.7 12.3 21 13.3 21.9a1 1 0 0 0 1.4 0C16.7 35.6 29 24.3 29 14.6 29 7.1 22.7 1 15 1z" fill="${fill}" stroke="#fff" stroke-width="${large ? 2.6 : 2}"/>${glyph === "paw" ? PAW_GLYPH : `<circle cx="15" cy="14.5" r="7.5" fill="#fff"/><path d="M15 10.5v8M11 14.5h8" stroke="${fill}" stroke-width="2.6" stroke-linecap="round"/>`}</svg>`,
  });
  pinCache.set(cacheKey, icon);
  return icon;
}

// Leaflet map showing the owner's location and nearby clinics as coloured
// circle markers (green = registered clinic, amber = OpenStreetMap listing).
// Uses free OpenStreetMap tiles — no API key required.
export function ClinicMap({
  userLocation,
  clinics,
  className = "h-[320px]",
  pins = false,
  pinGlyph = "plus",
  desk = false,
}: {
  userLocation: { latitude: number; longitude: number } | null;
  clinics: MapClinic[];
  /** Height (and any other box classes) of the map. */
  className?: string;
  /** Phones: clinics as teardrop pins and the owner as a blue dot with a soft halo. */
  pins?: boolean;
  /** What the pins show: a plus (clinics) or a paw (Pet Boarding design). */
  pinGlyph?: "plus" | "paw";
  /** Desktop clinic finder: larger pins and the design's rounded zoom buttons at the bottom right. */
  desk?: boolean;
}) {
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  const points: [number, number][] = [];
  if (userLocation) points.push([userLocation.latitude, userLocation.longitude]);
  clinics.forEach((c) => points.push([c.latitude, c.longitude]));
  if (points.length === 0) return null;

  const center: LatLngExpression = points[0];

  return (
    <div className={`isolate overflow-hidden rounded-xl border border-border/80 dark:border-neutral-800 ${desk ? "map-desk" : ""} ${className}`}>
      <MapContainer center={center} zoom={12} scrollWheelZoom={false} zoomControl={!desk} style={{ height: "100%", width: "100%" }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {desk && <ZoomControl position="bottomright" />}
        <FitToMarkers points={points} />

        {userLocation && pins && (
          <CircleMarker
            center={[userLocation.latitude, userLocation.longitude]}
            radius={desk ? 36 : 22}
            interactive={false}
            pathOptions={{ color: "#3b82f6", weight: 1, opacity: 0.35, fillColor: "#3b82f6", fillOpacity: 0.18 }}
          />
        )}
        {userLocation && (
          <CircleMarker
            center={[userLocation.latitude, userLocation.longitude]}
            radius={desk ? 11 : 8}
            pathOptions={pins ? { color: "#ffffff", fillColor: "#1a6dff", fillOpacity: 1, weight: 3 } : { color: "#1d4ed8", fillColor: "#3b82f6", fillOpacity: 0.9, weight: 2 }}
          >
            <Popup>{tr("youAreHere")}</Popup>
          </CircleMarker>
        )}

        {clinics.map((c) => {
          const popup = (
            <Popup>
              <div style={{ minWidth: 140 }}>
                <strong>{c.name}</strong>
                {typeof c.distanceKm === "number" && <div>{c.distanceKm.toFixed(1)} {tr("kmAway")}</div>}
                {c.external && <div style={{ color: "#b45309" }}>{tr("osmListing")}</div>}
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${c.latitude},${c.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {tr("directions")}
                </a>
              </div>
            </Popup>
          );
          return pins ? (
            <Marker key={c.id} position={[c.latitude, c.longitude]} icon={pinIcon(c.external ? "#d97706" : pinGlyph === "paw" ? "#1b7a5c" : "#1f9d55", pinGlyph, desk)}>{popup}</Marker>
          ) : (
            <CircleMarker
              key={c.id}
              center={[c.latitude, c.longitude]}
              radius={7}
              pathOptions={{
                color: c.external ? "#b45309" : "#3c8732",
                fillColor: c.external ? "#f59e0b" : "#6cb35a",
                fillOpacity: 0.85,
                weight: 2,
              }}
            >
              {popup}
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
}
