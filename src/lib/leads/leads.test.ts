import { afterEach, describe, expect, it, vi } from "vitest";
import { deliverLead, leadChannel, leadDeliveryConfig, leadEmail } from "./deliver";
import { emptyLeadValues, initialLeadValues, requestInfoHref, type Lead, type LeadValues } from "./fields";
import { MIN_FILL_MS, isLikelySpam, readLeadValues, validateLead } from "./validate";

const valid = (overrides: Partial<LeadValues> = {}): LeadValues => ({
  ...emptyLeadValues(),
  nombre: "  Ana   Ríos ",
  correo: "ana@consultorio.example",
  telefono: "(33) 1234-5678",
  clinica: "Consultorio Ríos",
  ciudad: "Guadalajara",
  area: "psicologia",
  equipo: "2-5",
  interes: "plan",
  plan: "profesional",
  mensaje: "Hola\r\n\r\n\r\n\r\nQuiero información.",
  privacidad: "on",
  origen: "planes",
  ...overrides,
});

const form = (entries: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.set(k, v);
  return fd;
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("enlaces y valores iniciales", () => {
  it("el enlace lleva el interés, el plan (solo si es «plan») y el origen", () => {
    expect(requestInfoHref()).toBe("/solicitar-informacion");
    expect(requestInfoHref({ interes: "plan", plan: "profesional", origen: "planes" })).toBe(
      "/solicitar-informacion?interes=plan&plan=profesional&origen=planes",
    );
    expect(requestInfoHref({ interes: "perfil", plan: "profesional" })).toBe("/solicitar-informacion?interes=perfil");
  });

  it("de la URL solo toma valores conocidos", () => {
    expect(initialLeadValues({ interes: "plan", plan: "empresarial", origen: "planes" })).toMatchObject({
      interes: "plan",
      plan: "empresarial",
      origen: "planes",
    });
    expect(initialLeadValues({ interes: "hackeo", plan: "<script>", origen: "otro" })).toMatchObject({
      interes: "",
      plan: "",
      origen: "",
    });
    expect(initialLeadValues({ interes: "perfil", plan: "profesional" }).plan).toBe("");
  });
});

describe("validación", () => {
  it("acepta una solicitud completa y limpia los textos", () => {
    const result = validateLead(valid());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.lead).toEqual<Lead>({
      name: "Ana Ríos",
      email: "ana@consultorio.example",
      phone: "(33) 1234-5678",
      clinic: "Consultorio Ríos",
      city: "Guadalajara",
      area: "psicologia",
      teamSize: "2-5",
      interest: "plan",
      plan: "profesional",
      message: "Hola\n\nQuiero información.",
      origin: "planes",
    });
  });

  it("los campos opcionales pueden ir vacíos", () => {
    const result = validateLead(valid({ area: "", equipo: "", mensaje: "", plan: "", origen: "" }));
    expect(result.ok && result.lead).toMatchObject({ area: null, teamSize: null, message: null, plan: null, origin: null });
  });

  it("descarta el plan cuando el interés no es contratar un plan", () => {
    const result = validateLead(valid({ interes: "perfil" }));
    expect(result.ok && result.lead.plan).toBeNull();
  });

  it("explica en español cada campo con error", () => {
    const result = validateLead(emptyLeadValues());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors).sort()).toEqual(["ciudad", "clinica", "correo", "interes", "nombre", "privacidad", "telefono"]);
    expect(result.errors.correo).toBe("Escribe tu correo electrónico.");
  });

  it("rechaza correos, teléfonos y opciones inválidas", () => {
    const result = validateLead(valid({ correo: "ana@", telefono: "12345", area: "astrologia", equipo: "100", interes: "otro" }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors).sort()).toEqual(["area", "correo", "equipo", "interes", "telefono"]);
    expect(validateLead(valid({ telefono: "+52 33 1234 5678" })).ok).toBe(true);
    expect(validateLead(valid({ telefono: "33-1234-abcd" })).ok).toBe(false);
  });

  it("limita la longitud del mensaje", () => {
    expect(validateLead(valid({ mensaje: "a".repeat(2001) })).ok).toBe(false);
    expect(validateLead(valid({ mensaje: "a".repeat(2000) })).ok).toBe(true);
  });

  it("lee el formulario ignorando archivos y campos ajenos", () => {
    const fd = form({ nombre: "Ana", extra: "x" });
    fd.set("correo", new Blob(["x"]));
    const values = readLeadValues(fd);
    expect(values.nombre).toBe("Ana");
    expect(values.correo).toBe("");
    expect("extra" in values).toBe(false);
  });
});

describe("antispam", () => {
  const now = 1_000_000;
  it("detecta la casilla trampa y los envíos instantáneos", () => {
    expect(isLikelySpam(form({ sitio_web: "http://spam.example" }), now)).toBe(true);
    expect(isLikelySpam(form({ t: String(now - 500) }), now)).toBe(true);
    expect(isLikelySpam(form({ t: String(now - MIN_FILL_MS - 1), sitio_web: "" }), now)).toBe(false);
    expect(isLikelySpam(form({}), now)).toBe(false);
  });
});

describe("entrega", () => {
  const lead = (validateLead(valid()) as { ok: true; lead: Lead }).lead;
  const env = { RESEND_API_KEY: "re_test", WATTALIS_LEADS_FROM: "Wattalis <formularios@wattalis.example>", WATTALIS_LEADS_TO: "ventas@wattalis.example, otra@wattalis.example" };

  it("elige el canal según la configuración", () => {
    expect(leadChannel(leadDeliveryConfig(env))).toBe("email");
    expect(leadChannel(leadDeliveryConfig({ ...env, WATTALIS_LEADS_FROM: "sin correo" }))).toBe("none");
    expect(leadChannel(leadDeliveryConfig({ NODE_ENV: "development" }))).toBe("console");
    expect(leadChannel(leadDeliveryConfig({ NODE_ENV: "production" }))).toBe("none");
    expect(leadDeliveryConfig({ ...env, WATTALIS_LEADS_TO: "", WATTALIS_SALES_EMAIL: "ventas@wattalis.example" }).to).toEqual(["ventas@wattalis.example"]);
  });

  it("arma un correo legible para ventas", () => {
    const { subject, text } = leadEmail(lead);
    expect(subject).toBe("Nueva solicitud: Contratar un plan · Consultorio Ríos (Guadalajara)");
    expect(text).toContain("Interés: Contratar un plan (plan: profesional)");
    expect(text).toContain("Área de atención: Psicología");
    expect(text).toContain("Tamaño del equipo: De 2 a 5 profesionales");
    expect(text).toContain("Quiero información.");
  });

  it("envía por Resend con respuesta directa a la persona", async () => {
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
    expect(await deliverLead(lead, leadDeliveryConfig(env), fetcher)).toBe("sent");
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer re_test");
    expect(JSON.parse(init.body as string)).toMatchObject({
      from: "Wattalis <formularios@wattalis.example>",
      to: ["ventas@wattalis.example", "otra@wattalis.example"],
      reply_to: "ana@consultorio.example",
    });
  });

  it("informa la falla sin registrar datos personales", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await deliverLead(lead, leadDeliveryConfig(env), async () => new Response("", { status: 422 }))).toBe("failed");
    expect(await deliverLead(lead, leadDeliveryConfig(env), async () => Promise.reject(new TypeError("offline")))).toBe("failed");
    expect(JSON.stringify(log.mock.calls)).not.toContain("ana@consultorio.example");
  });

  it("sin configuración: en desarrollo lo muestra en la terminal; en producción no envía", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const fetcher = vi.fn();
    expect(await deliverLead(lead, leadDeliveryConfig({ NODE_ENV: "development" }), fetcher)).toBe("logged");
    expect(info).toHaveBeenCalledOnce();
    expect(await deliverLead(lead, leadDeliveryConfig({ NODE_ENV: "production" }), fetcher)).toBe("disabled");
    expect(fetcher).not.toHaveBeenCalled();
  });
});
