/**
 * Especialistas cercanos para la orientación. Reutiliza el directorio:
 * con coordenadas del dispositivo ordena por distancia; con texto usa la
 * misma búsqueda por ubicación que /especialistas.
 */
import { AREA_COLOR_VAR, getArea, getSpecialty } from "@/lib/directory/catalog";
import { listProfessionals, parseDirectoryQuery, searchDirectory, toSearchString } from "@/lib/directory";
import { nearestLocation, type Coordinates } from "@/lib/directory/geo";
import type { PublicLocation, PublicProfessional } from "@/lib/directory/types";

export { distanceKm, type Coordinates } from "@/lib/directory/geo";
import { initials, shortPlace } from "@/lib/format";
import type { GuidanceCard, GuidanceResult } from "./types";

function toCard(p: PublicProfessional, specialtySlug: string, nearest?: { location: PublicLocation; km: number }): GuidanceCard {
  const area = getArea(p.areaId);
  const specialty = getSpecialty(p.specialtySlugs.includes(specialtySlug) ? specialtySlug : (p.specialtySlugs[0] ?? ""));
  const first = p.locations[0];
  return {
    slug: p.slug,
    name: p.publicName,
    specialty: specialty?.name ?? null,
    areaLabel: area?.label ?? "",
    areaColor: AREA_COLOR_VAR[p.areaId],
    place: first ? shortPlace(first) : null,
    extraLocations: Math.max(p.locations.length - 1, 0),
    isDemo: p.isDemo,
    initials: initials(p.publicName),
    photo: p.photo ? { src: p.photo.src, alt: p.photo.illustrative ? `${p.photo.alt} (imagen ilustrativa)` : p.photo.alt } : null,
    distanceKm: nearest ? Math.round(nearest.km * 10) / 10 : null,
    nearestPlace: nearest && nearest.location.id !== first?.id ? `${nearest.location.name} · ${shortPlace(nearest.location)}` : null,
  };
}

export const NEARBY_LIMIT = 3;

export async function findNearby({
  specialtySlug,
  coords,
  place,
  limit = NEARBY_LIMIT,
}: {
  specialtySlug: string;
  coords?: Coordinates | null;
  place?: string;
  limit?: number;
}): Promise<Pick<GuidanceResult, "cards" | "nearbyMode" | "placeLabel" | "seeAllHref">> {
  const base = parseDirectoryQuery({});
  const withSpecialty = (await listProfessionals()).filter((p) => p.specialtySlugs.includes(specialtySlug));
  const specialtyHref = `/especialistas${toSearchString(base, { especialidad: specialtySlug })}`;

  if (coords) {
    const ranked = withSpecialty
      .map((p) => ({ p, nearest: nearestLocation(p, coords) }))
      .filter((x): x is { p: PublicProfessional; nearest: { location: PublicLocation; km: number } } => x.nearest !== null)
      .sort((a, b) => a.nearest.km - b.nearest.km || a.p.sortName.localeCompare(b.p.sortName, "es-MX"));
    if (ranked.length > 0) {
      return {
        cards: ranked.slice(0, limit).map(({ p, nearest }) => toCard(p, specialtySlug, nearest)),
        nearbyMode: "gps",
        placeLabel: null,
        seeAllHref: specialtyHref,
      };
    }
  }

  const text = place?.trim();
  if (text) {
    const result = await searchDirectory({ ...base, ubicacion: text, especialidad: specialtySlug, orden: "relevancia" });
    if (result.total > 0) {
      return {
        cards: result.items.slice(0, limit).map((p) => toCard(p, specialtySlug)),
        nearbyMode: "text",
        placeLabel: text,
        seeAllHref: `/especialistas${toSearchString({ ...base, orden: "relevancia" }, { especialidad: specialtySlug, ubicacion: text })}`,
      };
    }
  }

  return {
    cards: withSpecialty.slice(0, limit).map((p) => toCard(p, specialtySlug)),
    nearbyMode: "specialty",
    placeLabel: text || null,
    seeAllHref: specialtyHref,
  };
}
