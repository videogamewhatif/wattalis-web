import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { distanceKm, findNearby } from "./nearby";
import { SYSTEM_PROMPT, createClaudeOrienter, orienterMode, simulatedOrienter } from "./orient";
import { clientIp, clientKey, hitRateLimit, rateLimitConfig, resetMemoryRateLimit } from "./rate-limit";
import { detectRedFlag } from "./red-flags";
import { emptyGuidanceValues, type GuidanceValues } from "./types";
import { validateGuidance } from "./validate";

const values = (overrides: Partial<GuidanceValues> = {}): GuidanceValues => ({
  ...emptyGuidanceValues(),
  consulta: "Me duele la cabeza desde hace tres días",
  ubicacion: "Coyoacán",
  consentimiento: "on",
  ...overrides,
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("señales de alarma (sin IA)", () => {
  it("detecta emergencias y crisis aunque haya acentos o mayúsculas", () => {
    expect(detectRedFlag("Tengo un DOLOR EN EL PECHO muy fuerte")).toBe("emergency");
    expect(detectRedFlag("Mi papá se desmayó y no despierta")).toBe("emergency");
    expect(detectRedFlag("Ya no quiero vivir")).toBe("crisis");
    expect(detectRedFlag("He pensado en el suicidio")).toBe("crisis");
    expect(detectRedFlag("Me duele una muela al comer frío")).toBeNull();
  });
});

describe("validación", () => {
  it("acepta texto + ubicación escrita o coordenadas", () => {
    expect(validateGuidance(values())).toMatchObject({ ok: true, request: { place: "Coyoacán", coords: null } });
    const gps = validateGuidance(values({ ubicacion: "", lat: "19.41234", lng: "-99.16789" }));
    expect(gps).toMatchObject({ ok: true, request: { coords: { latitude: 19.412, longitude: -99.168 } } });
  });

  it("pide descripción, ubicación y consentimiento", () => {
    const result = validateGuidance(emptyGuidanceValues());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors).sort()).toEqual(["consentimiento", "consulta", "ubicacion"]);
    expect(validateGuidance(values({ consulta: "hola" })).ok).toBe(false);
    expect(validateGuidance(values({ consulta: "a".repeat(501) })).ok).toBe(false);
    expect(validateGuidance(values({ ubicacion: "", lat: "200", lng: "0" })).ok).toBe(false);
  });
});

describe("cercanía", () => {
  it("calcula distancias razonables", () => {
    const cdmx = { latitude: 19.4326, longitude: -99.1332 };
    const gdl = { latitude: 20.6597, longitude: -103.3496 };
    expect(distanceKm(cdmx, gdl)).toBeGreaterThan(450);
    expect(distanceKm(cdmx, gdl)).toBeLessThan(470);
    expect(distanceKm(cdmx, cdmx)).toBe(0);
  });

  it("con coordenadas ordena por distancia y muestra la sede más cercana", async () => {
    // Junto a la sede de Coyoacán del perfil con dos consultorios.
    const near = await findNearby({ specialtySlug: "psicologia-clinica", coords: { latitude: 19.35, longitude: -99.159 } });
    expect(near.nearbyMode).toBe("gps");
    expect(near.cards[0].slug).toBe("ana-lucia-rios-peralta");
    expect(near.cards[0].distanceKm).toBeLessThan(1);
    expect(near.cards[0].nearestPlace).toContain("Coyoacán");
    const distances = near.cards.map((c) => c.distanceKm!);
    expect([...distances].sort((a, b) => a - b)).toEqual(distances);
  });

  it("con texto usa la búsqueda del directorio y, si no hay nada, la especialidad", async () => {
    const text = await findNearby({ specialtySlug: "psicologia-clinica", place: "Monterrey" });
    expect(text.nearbyMode).toBe("text");
    expect(text.cards.length).toBeGreaterThan(0);
    expect(text.seeAllHref).toBe("/especialistas?ubicacion=Monterrey&especialidad=psicologia-clinica");

    const none = await findNearby({ specialtySlug: "psicologia-clinica", place: "Mérida" });
    expect(none.nearbyMode).toBe("specialty");
    expect(none.placeLabel).toBe("Mérida");
    expect(none.cards.length).toBeGreaterThan(0);
    expect(none.seeAllHref).toBe("/especialistas?especialidad=psicologia-clinica");
  });

  it("nunca muestra perfiles sin publicar", async () => {
    const all = await findNearby({ specialtySlug: "psicologia-clinica", place: "Mérida", limit: 50 });
    expect(all.cards.map((c) => c.slug)).not.toContain("hector-medina-rosales");
  });
});

describe("orientador con Claude", () => {
  const reply = (parsed: unknown, stop_reason = "end_turn") => ({ stop_reason, parsed_output: parsed });
  const fakeClient = (impl: () => unknown) => {
    const parse = vi.fn(async () => impl());
    return { client: { beta: { messages: { parse } } } as never, parse };
  };

  it("pide salida estructurada con esfuerzo bajo, respaldo y el texto delimitado", async () => {
    const { client, parse } = fakeClient(() =>
      reply({ es_consulta_de_salud: true, orientacion: "  Un médico general\npuede valorarte.  ", especialidad: "medicina-general", urgencia: "pronto" }),
    );
    const orient = createClaudeOrienter({ client, model: "claude-opus-5-5" });
    expect(await orient("Me duele la cabeza")).toEqual({
      isHealthQuery: true,
      message: "Un médico general puede valorarte.",
      specialtySlug: "medicina-general",
      urgency: "soon",
    });
    const [params, options] = parse.mock.calls[0] as unknown as [Record<string, unknown>, Record<string, unknown>];
    expect(params).toMatchObject({
      model: "claude-opus-5-5",
      system: SYSTEM_PROMPT,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
    });
    expect((params.messages as { content: string }[])[0].content).toBe("<descripcion>\nMe duele la cabeza\n</descripcion>");
    expect(options).toMatchObject({ timeout: 25_000, maxRetries: 1 });
  });

  it("sin respaldo en modelos que no lo admiten (Haiku)", async () => {
    const { client, parse } = fakeClient(() =>
      reply({ es_consulta_de_salud: true, orientacion: "Ok.", especialidad: "optometria", urgencia: "rutina" }),
    );
    await createClaudeOrienter({ client, model: "claude-haiku-5-5" })("Veo borroso de lejos");
    expect(parse.mock.calls[0]).toBeDefined();
    const [params] = parse.mock.calls[0] as unknown as [Record<string, unknown>];
    expect(params.fallbacks).toBeUndefined();
    expect(params.betas).toBeUndefined();
  });

  it("devuelve null ante negativas, respuestas incompletas o errores, sin registrar el texto", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const refusal = fakeClient(() => reply(null, "refusal"));
    expect(await createClaudeOrienter({ client: refusal.client })("texto privado 123")).toBeNull();
    const truncated = fakeClient(() => reply(null, "max_tokens"));
    expect(await createClaudeOrienter({ client: truncated.client })("texto privado 123")).toBeNull();
    const broken = fakeClient(() => {
      throw new TypeError("network");
    });
    expect(await createClaudeOrienter({ client: broken.client })("texto privado 123")).toBeNull();
    expect(JSON.stringify(log.mock.calls)).not.toContain("texto privado");
  });

  it("el modo depende de la clave y del entorno", () => {
    expect(orienterMode({ ANTHROPIC_API_KEY: "sk-test" })).toBe("ai");
    expect(orienterMode({ NODE_ENV: "development" })).toBe("simulated");
    expect(orienterMode({ NODE_ENV: "production" })).toBe("none");
  });

  it("el simulado elige por palabras clave y avisa que no es IA", async () => {
    const result = await simulatedOrienter("Necesito lentes, veo borroso");
    expect(result?.specialtySlug).toMatch(/optometria|lentes-de-contacto/);
    expect(result?.message).toContain("simulada");
  });
});

describe("límite de consultas", () => {
  beforeEach(() => resetMemoryRateLimit());
  const config = { ...rateLimitConfig({}), limit: 5, windowSeconds: 3600 };

  it("permite 5 por hora por persona y luego bloquea hasta que pasa la ventana", async () => {
    const key = clientKey("203.0.113.7", config.salt);
    const now = 1_000_000;
    for (let i = 0; i < 5; i++) expect((await hitRateLimit(key, config, { now })).ok).toBe(true);
    const blocked = await hitRateLimit(key, config, { now: now + 60_000 });
    expect(blocked).toEqual({ ok: false, resetSeconds: 3540 });
    expect((await hitRateLimit(clientKey("198.51.100.1", config.salt), config, { now })).ok).toBe(true);
    expect((await hitRateLimit(key, config, { now: now + 3_600_001 })).ok).toBe(true);
  });

  it("no guarda la IP: usa un resumen", () => {
    const key = clientKey("203.0.113.7", "sal");
    expect(key).toMatch(/^orientacion:[0-9a-f]{32}$/);
    expect(key).not.toContain("203");
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
  });

  it("usa Upstash si está configurado y vuelve a memoria si falla", async () => {
    const redis = { ...config, redisUrl: "https://redis.example", redisToken: "tok" };
    const fetcher = vi.fn(async () => Response.json([{ result: 6 }, { result: 0 }, { result: 120 }]));
    expect(await hitRateLimit("k", redis, { fetcher })).toEqual({ ok: false, resetSeconds: 120 });
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://redis.example/pipeline");
    expect(JSON.parse(init.body as string)[0]).toEqual(["INCR", "k"]);

    vi.spyOn(console, "error").mockImplementation(() => {});
    const down = vi.fn(async () => new Response("", { status: 503 }));
    expect((await hitRateLimit("k2", redis, { fetcher: down })).ok).toBe(true);
  });

  it("el límite y la ventana se configuran por variables", () => {
    expect(rateLimitConfig({ WATTALIS_GUIDANCE_LIMIT: "3", WATTALIS_GUIDANCE_WINDOW_MINUTES: "1440" })).toMatchObject({ limit: 3, windowSeconds: 86_400 });
    expect(rateLimitConfig({}).limit).toBe(5);
  });
});
