import { useEffect, useMemo } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export type LatLng = { latitude: number; longitude: number };

const SRI_LANKA: [number, number] = [7.87, 80.77];

/**
 * A pin drawn in HTML/CSS. Leaflet's default marker loads its image files by
 * URL, which the bundler does not ship, so it would render as a broken image.
 */
const PIN = L.divIcon({
  className: "",
  iconSize: [32, 42],
  iconAnchor: [16, 40],
  html: `<svg width="32" height="42" viewBox="0 0 32 42" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 2px 3px rgb(15 23 42 / .35))">
    <path d="M16 1C8.3 1 2 7.2 2 14.9 2 25.6 16 41 16 41s14-15.4 14-26.1C30 7.2 23.7 1 16 1z" fill="#156b55" stroke="#fff" stroke-width="2"/>
    <circle cx="16" cy="15" r="5.5" fill="#fff"/></svg>`,
});

/** Re-centre when the pin is moved from outside the map (e.g. "Find on map"). */
function FollowPin({ value, zoom }: { value: LatLng | null; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
    if (value) map.setView([value.latitude, value.longitude], Math.max(map.getZoom(), zoom));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.latitude, value?.longitude]);
  return null;
}

/**
 * Leaflet measures its box once, when it mounts. Inside a dialog that is still
 * animating open that size is wrong and only part of the map loads, so measure
 * again whenever the container's size changes.
 */
function KeepSized() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container);
    const timer = setTimeout(() => map.invalidateSize(), 350);
    return () => { observer.disconnect(); clearTimeout(timer); };
  }, [map]);
  return null;
}

function ClickToPlace({ onChange }: { onChange: (v: LatLng) => void }) {
  useMapEvents({ click: (e) => onChange({ latitude: e.latlng.lat, longitude: e.latlng.lng }) });
  return null;
}

/** Map with a draggable pin; tapping the map also moves the pin there. */
export function LocationPicker({ value, onChange, focusZoom = 16, height = 260 }: {
  value: LatLng | null;
  onChange: (v: LatLng) => void;
  /** Zoom used when the pin is set from outside (lower for a town-level guess). */
  focusZoom?: number;
  height?: number;
}) {
  const handlers = useMemo(() => ({
    dragend: (e: L.LeafletEvent) => {
      const at = (e.target as L.Marker).getLatLng();
      onChange({ latitude: at.lat, longitude: at.lng });
    },
  }), [onChange]);

  return (
    <div className="overflow-hidden rounded-xl border border-border-strong" style={{ height }}>
      <MapContainer
        center={value ? [value.latitude, value.longitude] : SRI_LANKA}
        zoom={value ? focusZoom : 7}
        scrollWheelZoom={false}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <KeepSized />
        <FollowPin value={value} zoom={focusZoom} />
        <ClickToPlace onChange={onChange} />
        {value && <Marker position={[value.latitude, value.longitude]} icon={PIN} draggable eventHandlers={handlers} />}
      </MapContainer>
    </div>
  );
}
