import { describe, expect, it } from "vitest";
import { mailChannel } from "@/lib/mail";
import { emptyReportValues, readReportValues, reportEmail, reportMailConfig, validateReport } from "./report";

describe("reportar información incorrecta", () => {
  it("exige un motivo y, si es «Otro», un comentario", () => {
    expect(validateReport(emptyReportValues())).toEqual({ ok: false, errors: { motivo: "Elige qué información no es correcta." } });
    expect(validateReport({ ...emptyReportValues(), motivo: "otro" })).toMatchObject({ ok: false, errors: { comentario: expect.any(String) } });
    expect(validateReport({ ...emptyReportValues(), motivo: "inventado" }).ok).toBe(false);
    expect(validateReport({ motivo: "contacto", comentario: "  No contesta  ", correo: "" })).toEqual({
      ok: true,
      report: { reason: "contacto", comment: "No contesta", email: null },
    });
  });

  it("el correo es opcional pero, si se escribe, debe ser válido", () => {
    expect(validateReport({ motivo: "horario", comentario: "", correo: "ana@" }).ok).toBe(false);
    expect(validateReport({ motivo: "horario", comentario: "", correo: "ana@correo.example" })).toMatchObject({
      ok: true,
      report: { email: "ana@correo.example" },
    });
    expect(validateReport({ motivo: "horario", comentario: "x".repeat(1001), correo: "" }).ok).toBe(false);
  });

  it("lee solo texto del formulario", () => {
    const fd = new FormData();
    fd.set("motivo", "direccion");
    fd.set("correo", new Blob(["x"]));
    expect(readReportValues(fd)).toEqual({ motivo: "direccion", comentario: "", correo: "" });
  });

  it("arma el correo con el perfil, el enlace y el motivo", () => {
    const email = reportEmail(
      { reason: "ya-no-atiende", comment: "Se mudó.", email: "ana@correo.example" },
      { name: "Ana Ríos", url: "https://wattalis.example/especialistas/ana", isDemo: false },
    );
    expect(email.subject).toBe("Reporte de perfil: Ana Ríos · Ya no atiende en este consultorio");
    expect(email.text).toContain("Enlace: https://wattalis.example/especialistas/ana");
    expect(email.text).toContain("Se mudó.");
    expect(email.replyTo).toBe("ana@correo.example");
  });

  it("los destinatarios usan WATTALIS_REPORTS_TO y, si falta, los de solicitudes o ventas", () => {
    const base = { RESEND_API_KEY: "re", WATTALIS_LEADS_FROM: "Wattalis <f@w.example>" };
    expect(reportMailConfig({ ...base, WATTALIS_REPORTS_TO: "soporte@w.example", WATTALIS_LEADS_TO: "ventas@w.example" }).to).toEqual(["soporte@w.example"]);
    expect(reportMailConfig({ ...base, WATTALIS_SALES_EMAIL: "ventas@w.example" }).to).toEqual(["ventas@w.example"]);
    expect(mailChannel(reportMailConfig({ ...base, WATTALIS_SALES_EMAIL: "ventas@w.example" }))).toBe("email");
    expect(mailChannel(reportMailConfig({ NODE_ENV: "production" }))).toBe("none");
  });
});
