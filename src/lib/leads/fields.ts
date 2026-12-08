/**
 * Formulario «Solicita información» para clínicas y profesionales.
 *
 * Este módulo no lee variables de entorno ni datos del servidor: lo comparten
 * la página, el formulario del navegador y la acción del servidor.
 */
import type { AreaId } from "@/lib/directory/types";

export const LEAD_INTERESTS = [
  { value: "perfil", label: "Publicar mi perfil en el directorio", hint: "Que pacientes encuentren tu consultorio." },
  { value: "software", label: "Conocer el software", hint: "Agenda, equipo, pacientes, servicios y caja." },
  { value: "plan", label: "Contratar un plan", hint: "Para consultorios y clínicas." },
  { value: "corporativo", label: "Plan Corporativo", hint: "Hospitales y grupos con varias sedes." },
] as const;
export type LeadInterest = (typeof LEAD_INTERESTS)[number]["value"];

export const TEAM_SIZES = [
  { value: "1", label: "Solo yo" },
  { value: "2-5", label: "De 2 a 5 profesionales" },
  { value: "6-20", label: "De 6 a 20 profesionales" },
  { value: "20+", label: "Más de 20 profesionales" },
] as const;
export type TeamSize = (typeof TEAM_SIZES)[number]["value"];

/** Valor del área «Otra» (no existe en el catálogo del directorio). */
export const OTHER_AREA = "otra";

/** Página desde la que se llegó al formulario. Solo informativo para ventas. */
export const LEAD_ORIGINS = ["portada", "para-clinicas", "planes", "contacto"] as const;
export type LeadOrigin = (typeof LEAD_ORIGINS)[number];

export const LEAD_FIELD_NAMES = [
  "nombre",
  "correo",
  "telefono",
  "clinica",
  "ciudad",
  "area",
  "equipo",
  "interes",
  "plan",
  "mensaje",
  "privacidad",
  "origen",
] as const;
export type LeadFieldName = (typeof LEAD_FIELD_NAMES)[number];
export type LeadValues = Record<LeadFieldName, string>;
export type LeadErrors = Partial<Record<LeadFieldName, string>>;

/** Campos anti-spam: casilla trampa invisible y momento en que se mostró el formulario. */
export const HONEYPOT_FIELD = "sitio_web";
export const RENDERED_AT_FIELD = "t";

/** Solicitud validada, lista para entregarse. */
export interface Lead {
  name: string;
  email: string;
  phone: string;
  clinic: string;
  city: string;
  area: AreaId | typeof OTHER_AREA | null;
  teamSize: TeamSize | null;
  interest: LeadInterest;
  /** Código del plan; solo cuando el interés es «Contratar un plan». */
  plan: string | null;
  message: string | null;
  origin: LeadOrigin | null;
}

export type LeadStatus = "idle" | "invalid" | "success" | "failed" | "disabled";

export interface LeadFormState {
  status: LeadStatus;
  /** Aumenta en cada envío; sirve para volver a montar el formulario con los valores devueltos. */
  attempt: number;
  values: LeadValues;
  errors?: LeadErrors;
  firstName?: string;
}

export const PLAN_CODE_PATTERN = /^[a-z][a-z0-9_-]{1,39}$/;

const isInterest = (v: unknown): v is LeadInterest => LEAD_INTERESTS.some((i) => i.value === v);
const isOrigin = (v: unknown): v is LeadOrigin => (LEAD_ORIGINS as readonly unknown[]).includes(v);

export function emptyLeadValues(): LeadValues {
  return Object.fromEntries(LEAD_FIELD_NAMES.map((name) => [name, ""])) as LeadValues;
}

type RawParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Valores iniciales a partir de la URL (`?interes=plan&plan=profesional&origen=planes`). */
export function initialLeadValues(params: RawParams): LeadValues {
  const values = emptyLeadValues();
  const interes = first(params.interes);
  const plan = first(params.plan);
  const origen = first(params.origen);
  if (isInterest(interes)) values.interes = interes;
  if (values.interes === "plan" && plan && PLAN_CODE_PATTERN.test(plan)) values.plan = plan;
  if (isOrigin(origen)) values.origen = origen;
  return values;
}

/** Enlace al formulario con el interés ya marcado. */
export function requestInfoHref({
  interes,
  plan,
  origen,
}: { interes?: LeadInterest; plan?: string; origen?: LeadOrigin } = {}): string {
  const params = new URLSearchParams();
  if (interes) params.set("interes", interes);
  if (interes === "plan" && plan) params.set("plan", plan);
  if (origen) params.set("origen", origen);
  const qs = params.toString();
  return qs ? `/solicitar-informacion?${qs}` : "/solicitar-informacion";
}

export function interestLabel(value: LeadInterest): string {
  return LEAD_INTERESTS.find((i) => i.value === value)!.label;
}

export function teamSizeLabel(value: TeamSize): string {
  return TEAM_SIZES.find((t) => t.value === value)!.label;
}

export { isInterest, isOrigin };
