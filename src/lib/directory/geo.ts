import type { PublicLocation, PublicProfessional } from "./types";

export interface Coordinates {
  latitude: number;
  longitude: number;
}

const EARTH_RADIUS_KM = 6371;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Distancia en línea recta (fórmula del haversine), en kilómetros. */
export function distanceKm(a: Coordinates, b: Coordinates): number {
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/** Sede con coordenadas más cercana al origen, o null si ninguna tiene coordenadas. */
export function nearestLocation(
  p: PublicProfessional,
  origin: Coordinates,
): { location: PublicLocation; km: number } | null {
  let best: { location: PublicLocation; km: number } | null = null;
  for (const location of p.locations) {
    if (location.latitude === undefined || location.longitude === undefined) continue;
    const km = distanceKm(origin, { latitude: location.latitude, longitude: location.longitude });
    if (!best || km < best.km) best = { location, km };
  }
  return best;
}

/**
 * Coordenadas de «Cerca de mí» en la URL: «19.42,-99.16». Se redondean a dos
 * decimales (~1 km) para no revelar una ubicación exacta.
 */
export function parseNear(value: string | undefined): string | undefined {
  const match = value?.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!match) return undefined;
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return undefined;
  return formatNear({ latitude, longitude });
}

export function formatNear({ latitude, longitude }: Coordinates): string {
  const round = (n: number) => (Math.round(n * 100) / 100).toString();
  return `${round(latitude)},${round(longitude)}`;
}

export function nearToCoordinates(value: string): Coordinates {
  const [latitude, longitude] = value.split(",").map(Number);
  return { latitude, longitude };
}

export function formatKm(km: number): string {
  return km < 1 ? "Menos de 1 km" : `A ${km.toLocaleString("es-MX", { maximumFractionDigits: km < 10 ? 1 : 0 })} km`;
}
