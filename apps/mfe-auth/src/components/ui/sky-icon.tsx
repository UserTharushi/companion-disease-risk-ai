import { useId } from "react";

/**
 * The greeting's picture of the sky for the time of day, in the designs' filled style: a sun in the morning
 * (as drawn in "SathSuwā Pet Health Dashboard desktop.png"), the sun with a small cloud in the afternoon, a
 * setting sun in the evening and a crescent moon with stars at night. Hours follow the greeting words
 * (Good morning before 12, Good afternoon before 17, Good evening after).
 */
export type SkyTime = "morning" | "afternoon" | "evening" | "night";

export function skyTime(hour = new Date().getHours()): SkyTime {
  if (hour < 5 || hour >= 20) return "night";
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}

const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

export function SkyIcon({ hour, className }: { hour?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  const time = skyTime(hour);
  if (time === "night") {
    return (
      <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
        <defs>
          <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#a9b2ff" /><stop offset="1" stopColor="#6a70e0" /></linearGradient>
          <mask id={`${id}c`}><rect width="64" height="64" fill="#fff" /><circle cx="40" cy="24" r="17" fill="#000" /></mask>
        </defs>
        <circle cx="30" cy="34" r="20" fill={`url(#${id}m)`} mask={`url(#${id}c)`} />
        <path d="M48 8l1.6 3.6L53 13l-3.4 1.4L48 18l-1.6-3.6L43 13l3.4-1.4z" fill="#f7c948" />
        <path d="M55 26l1 2.2 2.2.8-2.2.9-1 2.1-1-2.1-2.2-.9 2.2-.8z" fill="#f7c948" />
      </svg>
    );
  }
  if (time === "evening") {
    return (
      <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
        <defs>
          <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffb547" /><stop offset="1" stopColor="#f2711c" /></linearGradient>
        </defs>
        <g stroke="#f28a24" strokeWidth="4" strokeLinecap="round">
          {[-90, -45, 0, 45, 90].map((a) => <line key={a} x1="32" y1="10" x2="32" y2="16" transform={`rotate(${a} 32 40)`} />)}
        </g>
        <path d="M17 40a15 15 0 0 1 30 0z" fill={`url(#${id}s)`} />
        <line x1="8" y1="42" x2="56" y2="42" stroke="#f28a24" strokeWidth="4" strokeLinecap="round" />
        <line x1="18" y1="50" x2="46" y2="50" stroke="#f7b267" strokeWidth="4" strokeLinecap="round" />
      </svg>
    );
  }
  const sun = (cx: number, cy: number, r: number, ray: number) => (
    <>
      <g stroke="#f5a91f" strokeWidth="4" strokeLinecap="round">
        {RAYS.map((a) => <line key={a} x1={cx} y1={cy - r - ray - 4} x2={cx} y2={cy - r - 4} transform={`rotate(${a} ${cx} ${cy})`} />)}
      </g>
      <circle cx={cx} cy={cy} r={r} fill={`url(#${id}g)`} />
    </>
  );
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <defs>
        <radialGradient id={`${id}g`} cx="38%" cy="35%" r="70%"><stop offset="0" stopColor="#ffe066" /><stop offset="1" stopColor="#f7b71d" /></radialGradient>
      </defs>
      {time === "morning" ? sun(32, 32, 14, 7) : (
        <>
          {sun(38, 26, 12, 6)}
          <path d="M14 52h30a9 9 0 0 0 0-18 12 12 0 0 0-23 3 8 8 0 0 0-7 15z" fill="#fff" stroke="#cfe3ef" strokeWidth="2.5" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}
