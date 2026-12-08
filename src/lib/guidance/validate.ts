import {
  GUIDANCE_FIELD_NAMES,
  GUIDANCE_PLACE_MAX,
  GUIDANCE_TEXT_MAX,
  GUIDANCE_TEXT_MIN,
  emptyGuidanceValues,
  type GuidanceErrors,
  type GuidanceValues,
} from "./types";
import type { Coordinates } from "./nearby";

type FormLike = Pick<FormData, "get">;

export function readGuidanceValues(form: FormLike): GuidanceValues {
  const values = emptyGuidanceValues();
  for (const name of GUIDANCE_FIELD_NAMES) {
    const raw = form.get(name);
    values[name] = typeof raw === "string" ? raw.slice(0, 2000) : "";
  }
  return values;
}

export interface GuidanceRequest {
  description: string;
  place: string;
  coords: Coordinates | null;
}

export type GuidanceValidation = { ok: true; request: GuidanceRequest } | { ok: false; errors: GuidanceErrors };

function parseCoords(lat: string, lng: string): Coordinates | null {
  if (!lat.trim() || !lng.trim()) return null;
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  // Se redondea a ~100 m: suficiente para ordenar por cercanía.
  return { latitude: Math.round(latitude * 1000) / 1000, longitude: Math.round(longitude * 1000) / 1000 };
}

export function validateGuidance(values: GuidanceValues): GuidanceValidation {
  const errors: GuidanceErrors = {};
  const description = values.consulta
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ")
    .trim();
  const place = values.ubicacion.replace(/\s+/g, " ").trim();
  const coords = parseCoords(values.lat, values.lng);

  if (!description) errors.consulta = "Cuéntanos qué te gustaría consultar.";
  else if (description.length < GUIDANCE_TEXT_MIN) errors.consulta = "Describe un poco más lo que sientes o te preocupa.";
  else if (description.length > GUIDANCE_TEXT_MAX) errors.consulta = `Escribe hasta ${GUIDANCE_TEXT_MAX} caracteres.`;

  if (!coords) {
    if (!place) errors.ubicacion = "Escribe tu colonia, alcaldía o ciudad, o usa tu ubicación.";
    else if (place.length < 2 || place.length > GUIDANCE_PLACE_MAX) errors.ubicacion = `Escribe una ubicación de 2 a ${GUIDANCE_PLACE_MAX} caracteres.`;
  }

  if (values.consentimiento !== "on") errors.consentimiento = "Para orientarte, acepta que tu texto se procese con IA.";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, request: { description, place, coords } };
}
