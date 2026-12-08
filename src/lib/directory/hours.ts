/**
 * «Abierto ahora» a partir del horario de atención publicado.
 *
 * Se usa la hora del centro de México (America/Mexico_City), que comparten
 * Ciudad de México, Guadalajara y Monterrey y que no cambia en verano desde
 * 2022. El horario de atención no representa disponibilidad de citas.
 */
import type { PublicOfficeHours, PublicProfessional, Weekday } from "./types";

export const TIME_ZONE = "America/Mexico_City";

const formatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const WEEKDAYS: Record<string, Weekday> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
const DAY_NAMES: Record<Weekday, string> = {
  1: "lunes",
  2: "martes",
  3: "miércoles",
  4: "jueves",
  5: "viernes",
  6: "sábado",
  7: "domingo",
};

/** Día de la semana y minutos desde medianoche en la hora del centro de México. */
export function localTime(now: Date): { day: Weekday; minutes: number } {
  const parts = Object.fromEntries(formatter.formatToParts(now).map((p) => [p.type, p.value]));
  return { day: WEEKDAYS[parts.weekday], minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** «09:00» → «9:00». */
export const clock = (hhmm: string) => hhmm.replace(/^0(\d)/, "$1");

export type OpenStatus =
  | { open: true; closesAt: string }
  | { open: false; next: { dayOffset: number; day: Weekday; opens: string } | null };

/** Estado de una sede; null si la sede no publicó horario. */
export function openStatus(hours: PublicOfficeHours[], locationId: string, now: Date): OpenStatus | null {
  const own = hours.filter((h) => h.locationId === locationId);
  if (own.length === 0) return null;
  const { day, minutes } = localTime(now);

  const today = own.filter((h) => h.day === day).sort((a, b) => toMinutes(a.opens) - toMinutes(b.opens));
  const current = today.find((h) => toMinutes(h.opens) <= minutes && minutes < toMinutes(h.closes));
  if (current) {
    // Une intervalos contiguos (p. ej. 09:00–14:00 y 14:00–18:00).
    let closes = current.closes;
    for (const h of today) if (h.opens === closes) closes = h.closes;
    return { open: true, closesAt: closes };
  }

  for (let offset = 0; offset <= 7; offset++) {
    const d = (((day - 1 + offset) % 7) + 1) as Weekday;
    const next = own
      .filter((h) => h.day === d && (offset > 0 || toMinutes(h.opens) > minutes))
      .sort((a, b) => toMinutes(a.opens) - toMinutes(b.opens))[0];
    if (next) return { open: false, next: { dayOffset: offset, day: d, opens: next.opens } };
  }
  return { open: false, next: null };
}

export function describeOpenStatus(status: OpenStatus): { label: string; detail: string | null } {
  if (status.open) return { label: "Abierto ahora", detail: `Cierra a las ${clock(status.closesAt)}` };
  const next = status.next;
  if (!next) return { label: "Cerrado", detail: null };
  const when = next.dayOffset === 0 ? "hoy" : next.dayOffset === 1 ? "mañana" : `el ${DAY_NAMES[next.day]}`;
  return { label: "Cerrado ahora", detail: `Abre ${when} a las ${clock(next.opens)}` };
}

/** Alguna sede del perfil está en horario de atención. */
export function isOpenNow(p: PublicProfessional, now: Date): boolean {
  return p.locations.some((l) => openStatus(p.officeHours, l.id, now)?.open === true);
}

/** Momento actual para cálculos de horario (separado para poder fijarlo en pruebas). */
export function currentTime(): Date {
  return new Date();
}
