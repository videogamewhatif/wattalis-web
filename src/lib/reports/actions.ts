"use server";

import { headers } from "next/headers";
import { getProfessional } from "@/lib/directory";
import { clientIp, clientKey, hitRateLimit, rateLimitConfig } from "@/lib/guidance/rate-limit";
import { isLikelySpam } from "@/lib/leads/validate";
import { sendMail } from "@/lib/mail";
import { absoluteUrl } from "@/lib/site";
import { readReportValues, reportEmail, reportMailConfig, validateReport, type ReportFormState } from "./report";

/** Máximo de reportes por persona y hora. */
const REPORTS_PER_HOUR = 5;

/** Recibe un reporte de información incorrecta. Es público (no requiere sesión). */
export async function submitReport(slug: string, prev: ReportFormState, formData: FormData): Promise<ReportFormState> {
  const values = readReportValues(formData);
  const attempt = (prev?.attempt ?? 0) + 1;

  // A un robot se le responde como si todo hubiera salido bien, sin enviar nada.
  if (isLikelySpam(formData)) return { status: "success", attempt, values };

  const result = validateReport(values);
  if (!result.ok) return { status: "invalid", attempt, values, errors: result.errors };

  const profile = await getProfessional(slug);
  if (!profile) return { status: "failed", attempt, values };

  const base = rateLimitConfig();
  const limit = await hitRateLimit(clientKey(clientIp(await headers()), base.salt, "reporte"), {
    ...base,
    limit: REPORTS_PER_HOUR,
    windowSeconds: 3600,
  });
  if (!limit.ok) return { status: "limited", attempt, values };

  const outcome = await sendMail(
    reportEmail(result.report, { name: profile.publicName, url: absoluteUrl(`/especialistas/${profile.slug}`), isDemo: profile.isDemo }),
    reportMailConfig(),
    { tag: "reporte de perfil" },
  );
  if (outcome === "sent" || outcome === "logged") return { status: "success", attempt, values };
  return { status: outcome === "disabled" ? "disabled" : "failed", attempt, values };
}
