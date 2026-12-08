/**
 * «Reportar información incorrecta» de un perfil del directorio.
 * Campos, validación y correo para el equipo de Wattalis.
 */
import { isEmail, mailConfig, recipients, type MailConfig, type MailMessage } from "@/lib/mail";

export const REPORT_REASONS = [
  { value: "contacto", label: "El teléfono o el correo no funcionan" },
  { value: "direccion", label: "La dirección es incorrecta" },
  { value: "horario", label: "El horario no es correcto" },
  { value: "ya-no-atiende", label: "Ya no atiende en este consultorio" },
  { value: "servicios", label: "Los servicios o precios están desactualizados" },
  { value: "otro", label: "Otro" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["value"];

export const REPORT_COMMENT_MAX = 1000;

export type ReportField = "motivo" | "comentario" | "correo";
export type ReportValues = Record<ReportField, string>;
export type ReportErrors = Partial<Record<ReportField, string>>;

export interface ReportFormState {
  status: "idle" | "invalid" | "success" | "failed" | "disabled" | "limited";
  attempt: number;
  values: ReportValues;
  errors?: ReportErrors;
}

export interface Report {
  reason: ReportReason;
  comment: string | null;
  email: string | null;
}

export const emptyReportValues = (): ReportValues => ({ motivo: "", comentario: "", correo: "" });

export function readReportValues(form: Pick<FormData, "get">): ReportValues {
  const read = (name: ReportField) => {
    const v = form.get(name);
    return typeof v === "string" ? v.slice(0, 3000) : "";
  };
  return { motivo: read("motivo"), comentario: read("comentario"), correo: read("correo") };
}

export function validateReport(values: ReportValues): { ok: true; report: Report } | { ok: false; errors: ReportErrors } {
  const errors: ReportErrors = {};
  const reason = REPORT_REASONS.find((r) => r.value === values.motivo)?.value;
  const comment = values.comentario
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ")
    .trim();
  const email = values.correo.trim();

  if (!reason) errors.motivo = "Elige qué información no es correcta.";
  if (reason === "otro" && !comment) errors.comentario = "Cuéntanos qué no es correcto.";
  if (comment.length > REPORT_COMMENT_MAX) errors.comentario = `Escribe hasta ${REPORT_COMMENT_MAX.toLocaleString("es-MX")} caracteres.`;
  if (email && (email.length > 254 || !isEmail(email))) errors.correo = "Escribe un correo válido o deja el campo vacío.";

  if (!reason || Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, report: { reason, comment: comment || null, email: email || null } };
}

/** Destinatarios: `WATTALIS_REPORTS_TO`, luego `WATTALIS_LEADS_TO`, luego `WATTALIS_SALES_EMAIL`. */
export function reportMailConfig(env: Record<string, string | undefined> = process.env): MailConfig {
  return mailConfig(recipients(env.WATTALIS_REPORTS_TO, env.WATTALIS_LEADS_TO, env.WATTALIS_SALES_EMAIL), env);
}

export function reportEmail(report: Report, profile: { name: string; url: string; isDemo: boolean }): MailMessage {
  const reason = REPORT_REASONS.find((r) => r.value === report.reason)!.label;
  return {
    subject: `Reporte de perfil: ${profile.name} · ${reason}`,
    text: [
      "Alguien reportó información incorrecta en un perfil del directorio público de Wattalis.",
      "",
      `Perfil: ${profile.name}${profile.isDemo ? " (perfil ficticio de demostración)" : ""}`,
      `Enlace: ${profile.url}`,
      `Motivo: ${reason}`,
      `Correo para responder: ${report.email ?? "(no lo dejó)"}`,
      "",
      "Comentario:",
      report.comment ?? "(sin comentario)",
      "",
      "Revisa el dato con la clínica antes de cambiar el perfil.",
    ].join("\n"),
    replyTo: report.email ?? undefined,
  };
}
