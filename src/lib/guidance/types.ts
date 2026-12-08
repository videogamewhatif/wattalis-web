/**
 * Orientación «¿No sabes con qué especialista acudir?».
 *
 * Tipos compartidos por el formulario del navegador y la acción del servidor.
 * Este módulo no lee variables de entorno ni datos del directorio.
 */

/** Nivel de atención que sugiere la descripción. */
export type GuidanceUrgency = "routine" | "soon" | "emergency" | "crisis";

export const GUIDANCE_TEXT_MAX = 500;
export const GUIDANCE_TEXT_MIN = 10;
export const GUIDANCE_PLACE_MAX = 80;

export const GUIDANCE_FIELD_NAMES = ["consulta", "ubicacion", "lat", "lng", "consentimiento"] as const;
export type GuidanceFieldName = (typeof GUIDANCE_FIELD_NAMES)[number];
export type GuidanceValues = Record<GuidanceFieldName, string>;
export type GuidanceErrors = Partial<Record<GuidanceFieldName, string>>;

/** Tarjeta de especialista con solo lo que el navegador necesita mostrar. */
export interface GuidanceCard {
  slug: string;
  name: string;
  specialty: string | null;
  areaLabel: string;
  areaColor: string;
  place: string | null;
  extraLocations: number;
  isDemo: boolean;
  initials: string;
  photo: { src: string; alt: string } | null;
  /** Distancia a la sede más cercana, cuando se usó la ubicación del dispositivo. */
  distanceKm: number | null;
  /** Sede más cercana, si no es la primera del perfil. */
  nearestPlace: string | null;
}

export interface GuidanceResult {
  message: string;
  urgency: "routine" | "soon";
  specialty: { slug: string; name: string; areaLabel: string };
  /** Cómo se buscó la cercanía. «specialty»: no hubo resultados en la zona indicada. */
  nearbyMode: "gps" | "text" | "specialty";
  placeLabel: string | null;
  cards: GuidanceCard[];
  seeAllHref: string;
  /** Respuesta simulada (modo desarrollo sin clave de la IA). */
  simulated: boolean;
}

export type GuidanceStatus =
  | "idle"
  | "invalid"
  | "result"
  | "emergency"
  | "crisis"
  | "limited"
  | "unavailable"
  | "failed";

export interface GuidanceState {
  status: GuidanceStatus;
  attempt: number;
  values: GuidanceValues;
  errors?: GuidanceErrors;
  result?: GuidanceResult;
  /** Minutos para volver a consultar cuando se alcanzó el límite. */
  retryInMinutes?: number;
}

export function emptyGuidanceValues(): GuidanceValues {
  return Object.fromEntries(GUIDANCE_FIELD_NAMES.map((n) => [n, ""])) as GuidanceValues;
}
