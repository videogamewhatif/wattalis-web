/**
 * Límite de consultas de orientación por persona (ventana fija).
 *
 * - Con Upstash Redis (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`,
 *   o las variables `KV_REST_API_*` que crea la integración de Vercel), el
 *   límite se comparte entre todas las instancias del servidor.
 * - Sin Upstash, se cuenta en la memoria de cada instancia: sirve en
 *   desarrollo y en un servidor único, pero en plataformas sin servidor
 *   (Vercel) es solo aproximado.
 *
 * La persona se identifica por un resumen (hash) de su IP: la IP no se guarda.
 */
import { createHash } from "node:crypto";

export interface RateLimitConfig {
  limit: number;
  windowSeconds: number;
  redisUrl?: string;
  redisToken?: string;
  salt: string;
}

export interface RateLimitResult {
  ok: boolean;
  /** Segundos hasta que se reinicia la ventana. */
  resetSeconds: number;
}

const positiveInt = (value: string | undefined, fallback: number) => {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export function rateLimitConfig(env: Record<string, string | undefined> = process.env): RateLimitConfig {
  return {
    limit: positiveInt(env.WATTALIS_GUIDANCE_LIMIT, 5),
    windowSeconds: positiveInt(env.WATTALIS_GUIDANCE_WINDOW_MINUTES, 60) * 60,
    redisUrl: (env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL)?.trim().replace(/\/$/, "") || undefined,
    redisToken: (env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN)?.trim() || undefined,
    salt: env.WATTALIS_RATE_LIMIT_SALT?.trim() || "wattalis-orientacion",
  };
}

/** Identificador anónimo y estable de quien consulta. */
export function clientKey(ip: string, salt: string, scope = "orientacion"): string {
  return `${scope}:${createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32)}`;
}

/** IP del visitante según los encabezados del proxy. */
export function clientIp(headers: Pick<Headers, "get">): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "desconocida";
}

const memory = new Map<string, { count: number; resetAt: number }>();

function hitMemory(key: string, config: RateLimitConfig, now: number): RateLimitResult {
  let entry = memory.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + config.windowSeconds * 1000 };
    memory.set(key, entry);
  }
  entry.count += 1;
  if (memory.size > 10_000) for (const [k, v] of memory) if (v.resetAt <= now) memory.delete(k);
  return { ok: entry.count <= config.limit, resetSeconds: Math.ceil((entry.resetAt - now) / 1000) };
}

async function hitRedis(key: string, config: RateLimitConfig, fetcher: typeof fetch): Promise<RateLimitResult> {
  const res = await fetcher(`${config.redisUrl}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.redisToken}`, "Content-Type": "application/json" },
    body: JSON.stringify([
      ["INCR", key],
      ["EXPIRE", key, String(config.windowSeconds), "NX"],
      ["TTL", key],
    ]),
    signal: AbortSignal.timeout(3000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Upstash ${res.status}`);
  const [incr, , ttl] = (await res.json()) as { result?: number; error?: string }[];
  if (typeof incr?.result !== "number") throw new Error("Upstash: respuesta inesperada");
  const resetSeconds = typeof ttl?.result === "number" && ttl.result > 0 ? ttl.result : config.windowSeconds;
  return { ok: incr.result <= config.limit, resetSeconds };
}

/** Registra una consulta y dice si está dentro del límite. */
export async function hitRateLimit(
  key: string,
  config: RateLimitConfig = rateLimitConfig(),
  { fetcher = fetch, now = Date.now() }: { fetcher?: typeof fetch; now?: number } = {},
): Promise<RateLimitResult> {
  if (config.redisUrl && config.redisToken) {
    try {
      return await hitRedis(key, config, fetcher);
    } catch (error) {
      console.error("[orientación] Límite compartido no disponible; se usa el de memoria:", error instanceof Error ? error.message : "error");
    }
  }
  return hitMemory(key, config, now);
}

/** Solo para pruebas. */
export function resetMemoryRateLimit() {
  memory.clear();
}
