import { AREAS, LOCATION_ALIASES, getArea, getSpecialty } from "./catalog";
import { nearToCoordinates, nearestLocation, parseNear } from "./geo";
import { isOpenNow } from "./hours";
import { matchToken, normalizeText, slugify, tokenize } from "./normalize";
import type { AreaId, PublicLocation, PublicProfessional } from "./types";

export const PAGE_SIZE = 6;

export type SortOrder = "relevancia" | "alfabetico" | "distancia";

/** Filtros de sí/no sobre el consultorio. */
export const FEATURE_FILTERS = [
  { key: "abierto", label: "Abierto ahora" },
  { key: "enlinea", label: "Atiende en línea" },
  { key: "factura", label: "Emite factura" },
  { key: "accesible", label: "Accesible en silla de ruedas" },
] as const;
export type FeatureKey = (typeof FEATURE_FILTERS)[number]["key"];

/** Estado completo de una búsqueda. Se representa íntegro en la URL. */
export interface DirectoryQuery {
  q: string;
  ubicacion: string;
  area?: AreaId;
  especialidad?: string;
  ciudad?: string;
  /** «Cerca de mí»: coordenadas redondeadas, «lat,lng». */
  cerca?: string;
  abierto?: boolean;
  enlinea?: boolean;
  factura?: boolean;
  accesible?: boolean;
  orden: SortOrder;
  pagina: number;
}

function defaultOrder(q: { q: string; ubicacion: string; cerca?: string }): SortOrder {
  return q.cerca ? "distancia" : hasTextQuery(q) ? "relevancia" : "alfabetico";
}

function validOrder(value: string, q: { q: string; ubicacion: string; cerca?: string }): SortOrder {
  if (value === "alfabetico") return "alfabetico";
  if (value === "relevancia" && hasTextQuery(q)) return "relevancia";
  if (value === "distancia" && q.cerca) return "distancia";
  return defaultOrder(q);
}

export type RawSearchParams = Record<string, string | string[] | undefined>;

const MAX_TEXT_LENGTH = 80;

function first(value: string | string[] | undefined): string {
  const v = Array.isArray(value) ? value[0] : value;
  return (v ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_TEXT_LENGTH);
}

export function hasTextQuery(query: Pick<DirectoryQuery, "q" | "ubicacion">): boolean {
  return query.q.length > 0 || query.ubicacion.length > 0;
}

/** Interpreta los parámetros de la URL e ignora valores desconocidos. */
export function parseDirectoryQuery(raw: RawSearchParams): DirectoryQuery {
  const q = first(raw.q);
  const ubicacion = first(raw.ubicacion);
  const areaValue = first(raw.area);
  const area = getArea(areaValue)?.id;
  const especialidadValue = first(raw.especialidad);
  const especialidad = getSpecialty(especialidadValue)?.slug;
  const ciudadValue = slugify(first(raw.ciudad));
  const ciudad = ciudadValue || undefined;
  const cerca = parseNear(first(raw.cerca));
  const orden = validOrder(first(raw.orden), { q, ubicacion, cerca });
  const page = Number.parseInt(first(raw.pagina), 10);
  const pagina = Number.isFinite(page) && page > 0 ? page : 1;
  const query: DirectoryQuery = { q, ubicacion, area, especialidad, ciudad, orden, pagina };
  if (cerca) query.cerca = cerca;
  for (const { key } of FEATURE_FILTERS) if (first(raw[key]) === "1") query[key] = true;
  return query;
}

/**
 * Serializa una búsqueda. Omite valores por defecto para que las URL
 * sean cortas y estables. Cambiar cualquier criterio reinicia la página
 * salvo que se indique `pagina` explícitamente.
 */
export function toSearchString(
  query: DirectoryQuery,
  changes: Partial<Record<keyof DirectoryQuery, string | number | boolean | undefined>> = {},
): string {
  const next: Record<string, string | number | boolean | undefined> = { ...query, ...changes };
  if (!("pagina" in changes)) next.pagina = 1;
  const params = new URLSearchParams();
  for (const key of ["q", "ubicacion", "area", "especialidad", "ciudad", "cerca"] as const) {
    const value = next[key];
    if (value !== undefined && value !== false && String(value).trim() !== "") params.set(key, String(value));
  }
  for (const { key } of FEATURE_FILTERS) if (next[key] === true) params.set(key, "1");
  const shape = { q: String(next.q ?? ""), ubicacion: String(next.ubicacion ?? ""), cerca: next.cerca ? String(next.cerca) : undefined };
  const orden = validOrder(String(next.orden ?? ""), shape);
  if (orden !== defaultOrder(shape)) params.set("orden", orden);
  if (Number(next.pagina) > 1) params.set("pagina", String(next.pagina));
  const s = params.toString();
  return s ? `?${s}` : "";
}

/* ------------------------------------------------------------------ */
/* Índice de búsqueda                                                  */
/* ------------------------------------------------------------------ */

interface WeightedField {
  weight: number;
  tokens: string[];
}

interface IndexedProfessional {
  professional: PublicProfessional;
  fields: WeightedField[];
  phrases: string[];
  locations: { location: PublicLocation; citySlug: string; tokens: string[] }[];
}

function aliasesFor(...values: string[]): string[] {
  return values.flatMap((value) => LOCATION_ALIASES[normalizeText(value)] ?? []);
}

function indexProfessional(p: PublicProfessional): IndexedProfessional {
  const area = getArea(p.areaId);
  const specialties = p.specialtySlugs.flatMap((slug) => getSpecialty(slug) ?? []);
  const field = (weight: number, ...values: (string | undefined)[]): WeightedField => ({
    weight,
    tokens: values.flatMap((v) => (v ? tokenize(v) : [])),
  });
  return {
    professional: p,
    fields: [
      field(6, p.publicName),
      field(5, ...specialties.map((s) => s.name)),
      field(4, p.professionalTitle, area?.label, area?.systemName),
      field(3, ...p.services.map((s) => s.name)),
      field(2, ...specialties.flatMap((s) => s.keywords), ...(area?.keywords ?? [])),
      field(1, p.summary, ...p.services.map((s) => s.description)),
    ],
    phrases: [p.publicName, ...specialties.map((s) => s.name)].map(normalizeText),
    locations: p.locations.map((location) => ({
      location,
      citySlug: slugify(location.city),
      tokens: [
        location.neighborhood,
        location.municipality,
        location.city,
        location.state,
        location.postalCode,
        ...aliasesFor(location.city, location.state),
      ].flatMap((v) => (v ? tokenize(v) : [])),
    })),
  };
}

/** Puntúa la búsqueda por texto. `null` significa que no coincide. */
function scoreText(entry: IndexedProfessional, q: string): number | null {
  const tokens = tokenize(q);
  if (tokens.length === 0) return 0;
  let total = 0;
  for (const token of tokens) {
    let best = 0;
    for (const f of entry.fields) best = Math.max(best, f.weight * matchToken(token, f.tokens));
    if (best === 0) return null;
    total += best;
  }
  const phrase = normalizeText(q);
  if (entry.phrases.some((p) => p.includes(phrase))) total += 5;
  return total;
}

/** Todas las palabras de ubicación deben coincidir con una misma sede. */
function scoreLocation(entry: IndexedProfessional, ubicacion: string): number | null {
  const tokens = tokenize(ubicacion);
  if (tokens.length === 0) return 0;
  let best: number | null = null;
  for (const loc of entry.locations) {
    let total = 0;
    let ok = true;
    for (const token of tokens) {
      const m = matchToken(token, loc.tokens);
      if (m === 0) {
        ok = false;
        break;
      }
      total += m;
    }
    if (ok) best = Math.max(best ?? 0, total);
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* Búsqueda                                                            */
/* ------------------------------------------------------------------ */

export interface FacetOption {
  value: string;
  label: string;
  count: number;
}

export interface SearchResult {
  items: PublicProfessional[];
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
  facets: { areas: FacetOption[]; specialties: FacetOption[]; cities: FacetOption[]; features: FacetOption[] };
  /** Datos por perfil de la página: distancia (con «Cerca de mí») y si está abierto ahora. */
  details: Record<string, { distanceKm: number | null; openNow: boolean }>;
}

const collator = new Intl.Collator("es-MX", { sensitivity: "base" });

export function compareAlphabetical(a: PublicProfessional, b: PublicProfessional): number {
  return collator.compare(a.sortName, b.sortName) || a.id.localeCompare(b.id);
}

type FilterKey = "area" | "especialidad" | "ciudad" | FeatureKey;

function hasFeature(p: PublicProfessional, key: FeatureKey, now: Date): boolean {
  switch (key) {
    case "abierto":
      return isOpenNow(p, now);
    case "enlinea":
      return p.modalities?.includes("en-linea") ?? false;
    case "factura":
      return p.issuesInvoice === true;
    case "accesible":
      return p.locations.some((l) => l.wheelchairAccessible === true);
  }
}

function passesFilters(
  entry: IndexedProfessional,
  query: DirectoryQuery,
  now: Date,
  skip: FilterKey[] = [],
): boolean {
  const p = entry.professional;
  for (const { key } of FEATURE_FILTERS) {
    if (query[key] && !skip.includes(key) && !hasFeature(p, key, now)) return false;
  }
  if (query.area && !skip.includes("area") && p.areaId !== query.area) return false;
  if (
    query.especialidad &&
    !skip.includes("especialidad") &&
    !p.specialtySlugs.includes(query.especialidad)
  )
    return false;
  if (
    query.ciudad &&
    !skip.includes("ciudad") &&
    !entry.locations.some((l) => l.citySlug === query.ciudad)
  )
    return false;
  return true;
}

function countBy<T>(items: T[], keys: (item: T) => string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) {
    for (const key of new Set(keys(item))) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/**
 * Busca sobre perfiles ya publicados. Aplica en conjunto texto, ubicación
 * y filtros; ordena por coincidencia o alfabéticamente con desempate estable.
 */
export function searchProfessionals(
  professionals: readonly PublicProfessional[],
  query: DirectoryQuery,
  pageSize = PAGE_SIZE,
  { now = new Date() }: { now?: Date } = {},
): SearchResult {
  const scored: { entry: IndexedProfessional; score: number }[] = [];
  for (const p of professionals) {
    if (p.status !== "published") continue;
    const entry = indexProfessional(p);
    const text = scoreText(entry, query.q);
    if (text === null) continue;
    const loc = scoreLocation(entry, query.ubicacion);
    if (loc === null) continue;
    scored.push({ entry, score: text + loc });
  }

  const matching = scored.filter((s) => passesFilters(s.entry, query, now));
  const origin = query.cerca ? nearToCoordinates(query.cerca) : null;
  const distances = new Map<string, number>();
  if (origin) {
    for (const s of matching) {
      const nearest = nearestLocation(s.entry.professional, origin);
      if (nearest) distances.set(s.entry.professional.id, nearest.km);
    }
  }
  if (query.orden === "distancia" && origin) {
    // Los perfiles sin coordenadas van al final.
    const km = (s: { entry: IndexedProfessional }) => distances.get(s.entry.professional.id) ?? Number.POSITIVE_INFINITY;
    matching.sort((a, b) => km(a) - km(b) || compareAlphabetical(a.entry.professional, b.entry.professional));
  } else if (query.orden === "relevancia") {
    matching.sort(
      (a, b) => b.score - a.score || compareAlphabetical(a.entry.professional, b.entry.professional),
    );
  } else {
    matching.sort((a, b) => compareAlphabetical(a.entry.professional, b.entry.professional));
  }

  const total = matching.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(query.pagina, pageCount);
  const items = matching
    .slice((page - 1) * pageSize, page * pageSize)
    .map((s) => s.entry.professional);

  // Facetas: cada una cuenta resultados aplicando los demás filtros.
  const forAreas = scored.filter((s) => passesFilters(s.entry, query, now, ["area", "especialidad"]));
  const areaCounts = countBy(forAreas, (s) => [s.entry.professional.areaId]);
  const forSpecialties = scored.filter((s) => passesFilters(s.entry, query, now, ["especialidad"]));
  const specialtyCounts = countBy(forSpecialties, (s) => s.entry.professional.specialtySlugs);
  const forCities = scored.filter((s) => passesFilters(s.entry, query, now, ["ciudad"]));
  const cityCounts = countBy(forCities, (s) => s.entry.locations.map((l) => l.citySlug));
  const cityLabels = new Map<string, string>();
  for (const s of scored) for (const l of s.entry.locations) cityLabels.set(l.citySlug, l.location.city);

  const features = FEATURE_FILTERS.map(({ key, label }) => ({
    value: key,
    label,
    count: scored.filter((s) => passesFilters(s.entry, query, now, [key]) && hasFeature(s.entry.professional, key, now)).length,
  })).filter((f) => f.count > 0 || query[f.value]);

  const details: SearchResult["details"] = {};
  for (const p of items) {
    const km = distances.get(p.id);
    details[p.id] = { distanceKm: km === undefined ? null : Math.round(km * 10) / 10, openNow: isOpenNow(p, now) };
  }

  return {
    items,
    total,
    page,
    pageCount,
    pageSize,
    details,
    facets: {
      features,
      areas: AREAS.filter((a) => areaCounts.has(a.id)).map((a) => ({
        value: a.id,
        label: a.label,
        count: areaCounts.get(a.id) ?? 0,
      })),
      specialties: [...specialtyCounts.entries()]
        .flatMap(([slug, count]) => {
          const s = getSpecialty(slug);
          if (!s || (query.area && s.areaId !== query.area)) return [];
          return [{ value: slug, label: s.name, count }];
        })
        .sort((a, b) => collator.compare(a.label, b.label)),
      cities: [...cityCounts.entries()]
        .map(([slug, count]) => ({ value: slug, label: cityLabels.get(slug) ?? slug, count }))
        .sort((a, b) => collator.compare(a.label, b.label)),
    },
  };
}
