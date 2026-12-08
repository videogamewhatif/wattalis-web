import { AREAS } from "@/lib/directory/catalog";
import type { AreaId } from "@/lib/directory/types";
import {
  HONEYPOT_FIELD,
  LEAD_FIELD_NAMES,
  OTHER_AREA,
  PLAN_CODE_PATTERN,
  RENDERED_AT_FIELD,
  TEAM_SIZES,
  emptyLeadValues,
  isInterest,
  isOrigin,
  type Lead,
  type LeadErrors,
  type LeadValues,
  type TeamSize,
} from "./fields";

type FormLike = Pick<FormData, "get">;

/** Lee los campos del formulario como texto (cualquier otro tipo se descarta). */
export function readLeadValues(form: FormLike): LeadValues {
  const values = emptyLeadValues();
  for (const name of LEAD_FIELD_NAMES) {
    const raw = form.get(name);
    values[name] = typeof raw === "string" ? raw.slice(0, 5000) : "";
  }
  return values;
}

/** Una línea: sin caracteres de control y con espacios simples. */
function line(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
}

/** Texto libre: conserva saltos de línea, elimina el resto de caracteres de control. */
function paragraph(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
      .replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_CHARS = /^\+?[\d\s().-]+$/;
const MESSAGE_MAX = 2000;

const isAreaId = (v: string): v is AreaId => AREAS.some((a) => a.id === v);
const isTeamSize = (v: string): v is TeamSize => TEAM_SIZES.some((t) => t.value === v);

export type LeadValidation = { ok: true; lead: Lead } | { ok: false; errors: LeadErrors };

export function validateLead(values: LeadValues): LeadValidation {
  const errors: LeadErrors = {};
  const name = line(values.nombre);
  const email = line(values.correo);
  const phone = line(values.telefono);
  const clinic = line(values.clinica);
  const city = line(values.ciudad);
  const area = line(values.area);
  const team = line(values.equipo);
  const interest = line(values.interes);
  const plan = line(values.plan);
  const message = paragraph(values.mensaje);
  const origin = line(values.origen);

  if (!name) errors.nombre = "Escribe tu nombre.";
  else if (name.length < 2 || name.length > 100) errors.nombre = "Escribe un nombre de 2 a 100 caracteres.";

  if (!email) errors.correo = "Escribe tu correo electrónico.";
  else if (email.length > 254 || !EMAIL.test(email)) errors.correo = "Escribe un correo válido, por ejemplo nombre@consultorio.com.";

  const digits = phone.replace(/\D/g, "");
  if (!phone) errors.telefono = "Escribe un teléfono o WhatsApp.";
  else if (!PHONE_CHARS.test(phone) || digits.length < 10 || digits.length > 15)
    errors.telefono = "Escribe un teléfono de 10 dígitos (puedes incluir la lada internacional).";

  if (!clinic) errors.clinica = "Escribe el nombre de tu clínica o consultorio.";
  else if (clinic.length < 2 || clinic.length > 120) errors.clinica = "Escribe un nombre de 2 a 120 caracteres.";

  if (!city) errors.ciudad = "Escribe la ciudad donde atiendes.";
  else if (city.length < 2 || city.length > 80) errors.ciudad = "Escribe una ciudad de 2 a 80 caracteres.";

  if (area && area !== OTHER_AREA && !isAreaId(area)) errors.area = "Elige un área de la lista.";
  if (team && !isTeamSize(team)) errors.equipo = "Elige una opción de la lista.";
  if (!isInterest(interest)) errors.interes = "Elige qué te interesa.";
  if (message.length > MESSAGE_MAX) errors.mensaje = `Escribe un mensaje de hasta ${MESSAGE_MAX.toLocaleString("es-MX")} caracteres.`;
  if (values.privacidad !== "on") errors.privacidad = "Para enviar la solicitud, acepta el aviso de privacidad.";

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    lead: {
      name,
      email,
      phone,
      clinic,
      city,
      area: area === OTHER_AREA ? OTHER_AREA : isAreaId(area) ? area : null,
      teamSize: isTeamSize(team) ? team : null,
      interest: interest as Lead["interest"],
      plan: interest === "plan" && PLAN_CODE_PATTERN.test(plan) ? plan : null,
      message: message || null,
      origin: isOrigin(origin) ? origin : null,
    },
  };
}

/**
 * Marca de tiempo del formulario. La página es dinámica (lee la URL), así que
 * se calcula en cada solicitud.
 */
export function formRenderedAt(): number {
  return Date.now();
}

/** Tiempo mínimo entre mostrar el formulario y enviarlo; menos que esto es un robot. */
export const MIN_FILL_MS = 2000;

/**
 * Señales de envío automatizado: la casilla trampa trae texto, o el formulario
 * se envió casi al instante de mostrarse.
 */
export function isLikelySpam(form: FormLike, now = Date.now()): boolean {
  const honeypot = form.get(HONEYPOT_FIELD);
  if (typeof honeypot === "string" && honeypot.trim() !== "") return true;
  const renderedAt = Number(form.get(RENDERED_AT_FIELD));
  return Number.isFinite(renderedAt) && renderedAt > 0 && now - renderedAt < MIN_FILL_MS;
}
