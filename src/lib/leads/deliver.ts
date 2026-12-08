/**
 * Entrega de solicitudes «Solicita información». Solo se ejecuta en el servidor.
 * Destinatarios: `WATTALIS_LEADS_TO` o, en su defecto, `WATTALIS_SALES_EMAIL`.
 * El envío (Resend, terminal en desarrollo o deshabilitado) está en `@/lib/mail`.
 */
import { getArea } from "@/lib/directory/catalog";
import { mailChannel, mailConfig, recipients, sendMail, type MailChannel, type MailConfig, type MailResult } from "@/lib/mail";
import { OTHER_AREA, interestLabel, teamSizeLabel, type Lead } from "./fields";

export type LeadDeliveryConfig = MailConfig;
export type LeadChannel = MailChannel;
export type LeadDeliveryResult = MailResult;

export function leadDeliveryConfig(env: Record<string, string | undefined> = process.env): LeadDeliveryConfig {
  return mailConfig(recipients(env.WATTALIS_LEADS_TO, env.WATTALIS_SALES_EMAIL), env);
}

export const leadChannel = mailChannel;

function areaText(lead: Lead): string | null {
  if (!lead.area) return null;
  if (lead.area === OTHER_AREA) return "Otra";
  return getArea(lead.area)?.label ?? null;
}

/** Asunto y cuerpo (texto plano) del correo para el equipo comercial. */
export function leadEmail(lead: Lead): { subject: string; text: string } {
  const interest = interestLabel(lead.interest);
  const subject = `Nueva solicitud: ${interest} · ${lead.clinic} (${lead.city})`.slice(0, 200);
  const rows: [string, string | null][] = [
    ["Interés", lead.plan ? `${interest} (plan: ${lead.plan})` : interest],
    ["Nombre", lead.name],
    ["Correo", lead.email],
    ["Teléfono o WhatsApp", lead.phone],
    ["Clínica o consultorio", lead.clinic],
    ["Ciudad", lead.city],
    ["Área de atención", areaText(lead)],
    ["Tamaño del equipo", lead.teamSize ? teamSizeLabel(lead.teamSize) : null],
    ["Página de origen", lead.origin],
  ];
  const text = [
    "Llegó una nueva solicitud desde el sitio público de Wattalis.",
    "",
    ...rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`),
    "",
    "Mensaje:",
    lead.message ?? "(sin mensaje)",
    "",
    "Responde a este correo para escribirle directamente a la persona.",
  ].join("\n");
  return { subject, text };
}

export function deliverLead(
  lead: Lead,
  config: LeadDeliveryConfig = leadDeliveryConfig(),
  fetcher: typeof fetch = fetch,
): Promise<LeadDeliveryResult> {
  return sendMail({ ...leadEmail(lead), replyTo: lead.email }, config, { tag: "solicitud de información", fetcher });
}
