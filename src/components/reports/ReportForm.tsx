"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { CheckIcon, InfoIcon } from "@/components/icons";
import { HONEYPOT_FIELD, RENDERED_AT_FIELD } from "@/lib/leads/fields";
import { submitReport } from "@/lib/reports/actions";
import { REPORT_COMMENT_MAX, REPORT_REASONS, emptyReportValues, type ReportFormState } from "@/lib/reports/report";

/** Formulario «Reportar información incorrecta». Funciona también sin JavaScript. */
export function ReportForm({ slug, enabled, renderedAt }: { slug: string; enabled: boolean; renderedAt: number }) {
  const [state, formAction, pending] = useActionState<ReportFormState, FormData>(submitReport.bind(null, slug), {
    status: "idle",
    attempt: 0,
    values: emptyReportValues(),
  });
  const alertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.status !== "idle") alertRef.current?.focus();
  }, [state]);

  if (state.status === "success") {
    return (
      <div className="report-success" ref={alertRef} tabIndex={-1} role="status">
        <span className="report-success-icon">
          <CheckIcon />
        </span>
        <div>
          <h2>Gracias por avisarnos</h2>
          <p>Revisaremos el dato con el consultorio. Si dejaste tu correo, podríamos escribirte para confirmar.</p>
          <Link className="btn btn-secondary" href={`/especialistas/${slug}`}>
            Volver al perfil
          </Link>
        </div>
      </div>
    );
  }

  const { values } = state;
  const errors = state.errors ?? {};

  return (
    <form key={state.attempt} action={formAction} className="report-form" noValidate>
      {state.status !== "idle" && state.status !== "invalid" && (
        <div className="notice" ref={alertRef} tabIndex={-1} role="alert">
          <InfoIcon />
          <span>
            {state.status === "limited" && "Enviaste varios reportes en poco tiempo. Intenta de nuevo más tarde."}
            {state.status === "failed" && "No pudimos enviar el reporte. Intenta de nuevo en unos minutos."}
            {state.status === "disabled" && "El envío aún no está habilitado. Tu reporte no se envió."}
          </span>
        </div>
      )}

      <fieldset className="report-group" aria-describedby={errors.motivo ? "motivo-error" : undefined}>
        <legend>¿Qué información no es correcta?</legend>
        {REPORT_REASONS.map((r) => (
          <label key={r.value} className="report-option">
            <input type="radio" name="motivo" value={r.value} defaultChecked={values.motivo === r.value} required />
            <span>{r.label}</span>
          </label>
        ))}
        {errors.motivo && (
          <p className="report-error" id="motivo-error">
            {errors.motivo}
          </p>
        )}
      </fieldset>

      <div className="report-field">
        <label htmlFor="report-comentario">
          Comentario <span className="muted">(opcional, salvo si elegiste «Otro»)</span>
        </label>
        <textarea
          id="report-comentario"
          name="comentario"
          rows={4}
          maxLength={REPORT_COMMENT_MAX}
          defaultValue={values.comentario}
          placeholder="Ej. El teléfono marca como fuera de servicio."
          aria-invalid={errors.comentario ? true : undefined}
          aria-describedby={errors.comentario ? "comentario-error" : undefined}
        />
        {errors.comentario && (
          <p className="report-error" id="comentario-error">
            {errors.comentario}
          </p>
        )}
      </div>

      <div className="report-field">
        <label htmlFor="report-correo">
          Tu correo <span className="muted">(opcional, por si necesitamos confirmar algo)</span>
        </label>
        <input
          id="report-correo"
          name="correo"
          type="email"
          autoComplete="email"
          maxLength={254}
          defaultValue={values.correo}
          aria-invalid={errors.correo ? true : undefined}
          aria-describedby={errors.correo ? "correo-error" : undefined}
        />
        {errors.correo && (
          <p className="report-error" id="correo-error">
            {errors.correo}
          </p>
        )}
      </div>

      <div className="lead-hp" aria-hidden="true">
        <label>
          Sitio web
          <input type="text" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>
      <input type="hidden" name={RENDERED_AT_FIELD} value={renderedAt} />

      <div>
        <button className="btn btn-primary" type="submit" disabled={pending || !enabled}>
          {pending ? "Enviando…" : "Enviar reporte"}
        </button>
      </div>
    </form>
  );
}
