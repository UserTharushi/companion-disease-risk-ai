import { getAccessToken } from "./session";
import { API_BASE_URL } from "./api-base";

/** A veterinarian's own days off (clinic-service /api/clinics/time-off). */
export type TimeOffEntry = {
  id: string; from: string; to: string; days: number; note: string;
  /** Part of one day: the hours away ("HH:MM"); absent = whole days. */
  start?: string; end?: string;
  status: "upcoming" | "past" | "cancelled";
  /** Booked visits still on the remaining days (upcoming only). */
  booked: number;
  /** Booked visits when it was marked. */
  affected: number;
  createdAt?: string; removedAt?: string;
  /** A day the admin set as off (e.g. a Poya day): shown, not cancellable here. */
  byAdmin: boolean;
};
export type TimeOffState = { clinics: Array<{ id: string; name: string }>; entries: TimeOffEntry[] };

/** An error that keeps the server's code, so the page can show it in the reader's language. */
export class TimeOffError extends Error {
  constructor(message: string, public code?: string) { super(message); }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAccessToken();
  const res = await fetch(`${API_BASE_URL}/api/clinics/time-off${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.success) throw new TimeOffError(body.message || "Request failed", body.code);
  return body.data as T;
}

export const getTimeOff = () => call<TimeOffState>("");
/** `away` = part of one day (from / until "HH:MM"); omit for whole days. */
export type AwayHours = { start: string; end: string };
export const checkTimeOff = (from: string, to: string, away?: AwayHours) =>
  call<{ days: number; affected: number }>("/check", { method: "POST", body: JSON.stringify({ from, to, ...away }) });
export const addTimeOff = (from: string, to: string, note: string, away?: AwayHours) =>
  call<{ days: number; affected: number; adminAlerted: boolean }>("", { method: "POST", body: JSON.stringify({ from, to, note, ...away }) });
/** The vet's working hours on a date (earliest start, latest finish); null = not working that day. */
export const getDayHours = (date: string) => call<{ open: string; close: string } | null>(`/hours?date=${encodeURIComponent(date)}`);
export const cancelTimeOff = (id: string) => call<void>(`/${encodeURIComponent(id)}`, { method: "DELETE" });
