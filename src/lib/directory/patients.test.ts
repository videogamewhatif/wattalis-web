import { existsSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { LocationBlock } from "@/components/LocationBlock";
import { formatKm, formatNear, parseNear } from "./geo";
import { describeOpenStatus, localTime, openStatus } from "./hours";
import { DEMO_PROFESSIONALS } from "./providers/demo-data";
import { parseDirectoryQuery, searchProfessionals, toSearchString } from "./search";
import type { PublicOfficeHours, Weekday } from "./types";

// La Ciudad de México está en UTC−6 todo el año: 16:00 UTC = 10:00 local.
const at = (iso: string) => new Date(iso);
const MONDAY_10 = at("2026-12-07T16:00:00Z"); // lunes 10:00
const MONDAY_13_30 = at("2026-12-07T19:30:00Z"); // lunes 13:30
const SATURDAY_20 = at("2026-12-13T02:00:00Z"); // sábado 20:00
const hours = (day: Weekday, opens: string, closes: string, locationId = "s1"): PublicOfficeHours => ({ locationId, day, opens, closes });

describe("horario de atención", () => {
  it("convierte a la hora del centro de México", () => {
    expect(localTime(MONDAY_10)).toEqual({ day: 1, minutes: 600 });
    expect(localTime(SATURDAY_20)).toEqual({ day: 6, minutes: 1200 });
  });

  it("abierto ahora, une intervalos contiguos y calcula la siguiente apertura", () => {
    const week = [hours(1, "09:00", "14:00"), hours(1, "14:00", "18:00"), hours(2, "09:00", "14:00"), hours(3, "16:00", "20:00")];
    expect(openStatus(week, "s1", MONDAY_10)).toEqual({ open: true, closesAt: "18:00" });
    expect(describeOpenStatus(openStatus(week, "s1", MONDAY_10)!)).toEqual({ label: "Abierto ahora", detail: "Cierra a las 18:00" });

    const split = [hours(1, "09:00", "13:00"), hours(1, "16:00", "19:00")];
    expect(describeOpenStatus(openStatus(split, "s1", MONDAY_13_30)!).detail).toBe("Abre hoy a las 16:00");
    expect(describeOpenStatus(openStatus(week, "s1", SATURDAY_20)!).detail).toBe("Abre el lunes a las 9:00");
    expect(describeOpenStatus(openStatus([hours(7, "10:00", "12:00")], "s1", SATURDAY_20)!).detail).toBe("Abre mañana a las 10:00");
  });

  it("sin horario publicado no muestra estado", () => {
    expect(openStatus([], "s1", MONDAY_10)).toBeNull();
    expect(openStatus([hours(1, "09:00", "14:00", "otra")], "s1", MONDAY_10)).toBeNull();
  });

  it("el bloque de sede muestra el estado y la accesibilidad", () => {
    const location = { id: "s1", name: "Sede", municipality: "Monterrey", city: "Monterrey", state: "Nuevo León", wheelchairAccessible: true, parking: true };
    const html = renderToStaticMarkup(
      createElement(LocationBlock, { location, hours: [hours(1, "09:00", "14:00")], demo: false, now: MONDAY_10 }),
    );
    expect(html).toContain("Abierto ahora");
    expect(html).toContain("Cierra a las 14:00");
    expect(html).toContain("Acceso para silla de ruedas");
    expect(html).toContain("Estacionamiento");
    // Sin `now` (p. ej. en páginas estáticas) no se muestra el estado.
    expect(renderToStaticMarkup(createElement(LocationBlock, { location, hours: [], demo: false }))).not.toContain("Abierto");
  });
});

describe("Cerca de mí", () => {
  it("acepta coordenadas válidas y las redondea a ~1 km", () => {
    expect(parseNear("19.41234,-99.16789")).toBe("19.41,-99.17");
    expect(parseNear(" 25.7 , -100.4 ")).toBe("25.7,-100.4");
    expect(parseNear("200,10")).toBeUndefined();
    expect(parseNear("abc")).toBeUndefined();
    expect(formatNear({ latitude: 19.4, longitude: -99.1 })).toBe("19.4,-99.1");
    expect(formatKm(0.4)).toBe("Menos de 1 km");
    expect(formatKm(2.34)).toBe("A 2.3 km");
    expect(formatKm(12.6)).toBe("A 13 km");
  });

  it("ordena por distancia por defecto y marca la distancia de cada resultado", () => {
    const query = parseDirectoryQuery({ cerca: "25.67,-100.31" }); // centro de Monterrey
    expect(query.orden).toBe("distancia");
    const result = searchProfessionals(DEMO_PROFESSIONALS, query, 20, { now: MONDAY_10 });
    const km = result.items.map((p) => result.details[p.id].distanceKm);
    expect(km[0]).toBeLessThan(1);
    expect(result.items[0].locations.some((l) => l.city === "Monterrey")).toBe(true);
    const known = km.filter((k): k is number => k !== null);
    expect([...known].sort((a, b) => a - b)).toEqual(known);
  });

  it("la URL conserva «cerca» y omite el orden por defecto", () => {
    const query = parseDirectoryQuery({ cerca: "19.41,-99.16", especialidad: "pediatria" });
    expect(toSearchString(query)).toBe("?especialidad=pediatria&cerca=19.41%2C-99.16");
    expect(toSearchString(query, { orden: "alfabetico" })).toBe("?especialidad=pediatria&cerca=19.41%2C-99.16&orden=alfabetico");
    // Sin «cerca», «distancia» no es válido y se descarta.
    expect(toSearchString(query, { cerca: undefined })).toBe("?especialidad=pediatria");
    expect(parseDirectoryQuery({ orden: "distancia" }).orden).toBe("alfabetico");
  });
});

describe("fotos del consultorio", () => {
  it("las fotos de ejemplo existen, tienen texto alternativo y se marcan como ilustrativas", () => {
    const photos = DEMO_PROFESSIONALS.flatMap((p) => p.locations.flatMap((l) => l.photos ?? []));
    expect(photos.length).toBeGreaterThan(0);
    for (const photo of photos) {
      expect(existsSync(path.join(process.cwd(), "public", photo.src))).toBe(true);
      expect(photo.alt.length).toBeGreaterThan(10);
      expect(photo.illustrative).toBe(true);
    }
  });
});

describe("filtros del consultorio", () => {
  const run = (raw: Record<string, string>, now = MONDAY_10) =>
    searchProfessionals(DEMO_PROFESSIONALS, parseDirectoryQuery(raw), 50, { now });

  it("filtra por en línea, factura y accesibilidad", () => {
    for (const p of run({ enlinea: "1" }).items) expect(p.modalities).toContain("en-linea");
    for (const p of run({ factura: "1" }).items) expect(p.issuesInvoice).toBe(true);
    for (const p of run({ accesible: "1" }).items) expect(p.locations.some((l) => l.wheelchairAccessible)).toBe(true);
    expect(run({ enlinea: "1" }).total).toBeGreaterThan(0);
    expect(run({ enlinea: "1" }).total).toBeLessThan(run({}).total);
  });

  it("«Abierto ahora» depende de la hora", () => {
    const weekday = run({ abierto: "1" }, MONDAY_10);
    const lateNight = run({ abierto: "1" }, at("2026-12-08T09:00:00Z")); // martes 03:00
    expect(weekday.total).toBeGreaterThan(0);
    expect(lateNight.total).toBe(0);
    for (const p of weekday.items) expect(weekday.details[p.id].openNow).toBe(true);
  });

  it("cuenta cada filtro con los demás aplicados y lo serializa como 1", () => {
    const all = run({});
    const features = Object.fromEntries(all.facets.features.map((f) => [f.value, f.count]));
    expect(features.enlinea).toBe(run({ enlinea: "1" }).total);
    expect(toSearchString(parseDirectoryQuery({ factura: "1", abierto: "0" }))).toBe("?factura=1");
  });
});
