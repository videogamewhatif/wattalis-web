"use server";

import { headers } from "next/headers";
import { getArea, getSpecialty } from "@/lib/directory/catalog";
import { isLikelySpam } from "@/lib/leads/validate";
import { findNearby } from "./nearby";
import { DEFAULT_SPECIALTY, getOrienter, orienterMode } from "./orient";
import { clientIp, clientKey, hitRateLimit, rateLimitConfig } from "./rate-limit";
import { detectRedFlag } from "./red-flags";
import type { GuidanceState } from "./types";
import { readGuidanceValues, validateGuidance } from "./validate";

/**
 * Orientación «¿No sabes con qué especialista acudir?». Es pública: no
 * requiere sesión. La descripción no se guarda ni se escribe en registros.
 */
export async function requestGuidance(prev: GuidanceState, formData: FormData): Promise<GuidanceState> {
  const values = readGuidanceValues(formData);
  const attempt = (prev?.attempt ?? 0) + 1;

  if (isLikelySpam(formData)) return { status: "failed", attempt, values };

  const validation = validateGuidance(values);
  if (!validation.ok) return { status: "invalid", attempt, values, errors: validation.errors };
  const { description, place, coords } = validation.request;

  // Red de seguridad sin IA: las señales de alarma se atienden de inmediato.
  const flag = detectRedFlag(description);
  if (flag) return { status: flag, attempt, values };

  const orienter = getOrienter();
  if (!orienter) return { status: "unavailable", attempt, values };

  const limits = rateLimitConfig();
  const limit = await hitRateLimit(clientKey(clientIp(await headers()), limits.salt), limits);
  if (!limit.ok) return { status: "limited", attempt, values, retryInMinutes: Math.max(1, Math.ceil(limit.resetSeconds / 60)) };

  const orientation = await orienter(description);
  if (!orientation) return { status: "failed", attempt, values };
  if (!orientation.isHealthQuery) {
    return { status: "invalid", attempt, values, errors: { consulta: orientation.message } };
  }
  if (orientation.urgency === "emergency" || orientation.urgency === "crisis") {
    return { status: orientation.urgency, attempt, values };
  }

  const specialty = getSpecialty(orientation.specialtySlug) ?? getSpecialty(DEFAULT_SPECIALTY)!;
  const nearby = await findNearby({ specialtySlug: specialty.slug, coords, place });

  return {
    status: "result",
    attempt,
    values,
    result: {
      message: orientation.message,
      urgency: orientation.urgency,
      specialty: { slug: specialty.slug, name: specialty.name, areaLabel: getArea(specialty.areaId)?.label ?? "" },
      simulated: orienterMode() === "simulated",
      ...nearby,
    },
  };
}
