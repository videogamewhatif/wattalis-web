"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { submitLead } from "@/app/solicitar-informacion/actions";
import { ArrowRightIcon, CheckIcon, InfoIcon } from "@/components/icons";
import {
  HONEYPOT_FIELD,
  LEAD_INTERESTS,
  RENDERED_AT_FIELD,
  TEAM_SIZES,
  type LeadFieldName,
  type LeadFormState,
  type LeadValues,
} from "@/lib/leads/fields";

interface Option {
  value: string;
  label: string;
}

const FIELD_LABELS: Partial<Record<LeadFieldName, string>> = {
  nombre: "Nombre completo",
  correo: "Correo electrónico",
  telefono: "Teléfono o WhatsApp",
  clinica: "Clínica o consultorio",
  ciudad: "Ciudad",
  area: "Área de atención",
  equipo: "Tamaño del equipo",
  interes: "¿Qué te interesa?",
  mensaje: "Mensaje",
  privacidad: "Aviso de privacidad",
};

const fieldId = (name: LeadFieldName) => `lead-${name}`;
const errorId = (name: LeadFieldName) => `lead-${name}-error`;

/** Formulario «Solicita información». Funciona también sin JavaScript. */
export function LeadForm({
  initialValues,
  areas,
  plans,
  enabled,
  renderedAt,
  fallbackEmail,
}: {
  initialValues: LeadValues;
  areas: Option[];
  plans: Option[];
  enabled: boolean;
  renderedAt: number;
  fallbackEmail?: string;
}) {
  const [state, formAction, pending] = useActionState<LeadFormState, FormData>(submitLead, {
    status: "idle",
    attempt: 0,
    values: initialValues,
  });
  const [interest, setInterest] = useState(initialValues.interes);
  const alertRef = useRef<HTMLDivElement>(null);
  const successRef = useRef<HTMLDivElement>(null);

  // Lleva el foco al resultado del envío para que se anuncie y quede a la vista.
  useEffect(() => {
    if (state.status === "success") successRef.current?.focus();
    else if (state.status !== "idle") alertRef.current?.focus();
  }, [state]);

  if (state.status === "success") {
    return (
      <div className="lead-success" ref={successRef} tabIndex={-1} role="status">
        <span className="lead-success-icon">
          <CheckIcon />
        </span>
        <h2>¡Gracias{state.firstName ? `, ${state.firstName}` : ""}!</h2>
        <p>
          Recibimos tu solicitud. Te contactaremos por correo o teléfono para conocer tu consultorio y resolver
          tus dudas.
        </p>
        <div className="cta-row">
          <Link className="btn btn-primary" href="/planes">
            Ver planes
            <ArrowRightIcon />
          </Link>
          <Link className="btn btn-secondary" href="/para-clinicas">
            Volver a Wattalis para clínicas
          </Link>
        </div>
      </div>
    );
  }

  const values = state.values;
  const errors = state.errors ?? {};
  const errorList = (Object.keys(errors) as LeadFieldName[]).filter((name) => errors[name]);

  const control = (name: LeadFieldName) => ({
    id: fieldId(name),
    name,
    defaultValue: values[name],
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? errorId(name) : undefined,
  });

  return (
    // `key` vuelve a montar los campos con los valores que devolvió el servidor.
    <form key={state.attempt} action={formAction} className="lead-form" noValidate>
      {state.status !== "idle" && (
        <div className="lead-alert" ref={alertRef} tabIndex={-1} role="alert">
          <InfoIcon />
          <div>
            {state.status === "invalid" && (
              <>
                <strong>Revisa {errorList.length === 1 ? "el campo marcado" : "los campos marcados"}:</strong>
                <ul>
                  {errorList.map((name) => (
                    <li key={name}>
                      <a href={`#${fieldId(name)}`}>{FIELD_LABELS[name] ?? name}</a>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {state.status === "failed" && (
              <p>
                <strong>No pudimos enviar tu solicitud.</strong> Tus datos siguen en el formulario; intenta de
                nuevo en unos minutos
                {fallbackEmail ? (
                  <>
                    {" "}
                    o escríbenos a <a href={`mailto:${fallbackEmail}`}>{fallbackEmail}</a>
                  </>
                ) : null}
                .
              </p>
            )}
            {state.status === "disabled" && (
              <p>
                <strong>El envío aún no está habilitado.</strong> Tu solicitud no se envió ni se guardó.
              </p>
            )}
          </div>
        </div>
      )}

      <fieldset className="lead-group">
        <legend>Sobre ti</legend>
        <Field name="nombre" label="Nombre completo" required error={errors.nombre}>
          <input {...control("nombre")} type="text" autoComplete="name" maxLength={100} required />
        </Field>
        <div className="lead-row">
          <Field name="correo" label="Correo electrónico" required error={errors.correo}>
            <input {...control("correo")} type="email" autoComplete="email" inputMode="email" maxLength={254} required />
          </Field>
          <Field name="telefono" label="Teléfono o WhatsApp" required error={errors.telefono} hint="10 dígitos" inlineHint>
            <input {...control("telefono")} type="tel" autoComplete="tel" inputMode="tel" maxLength={25} required />
          </Field>
        </div>
      </fieldset>

      <fieldset className="lead-group">
        <legend>Sobre tu consultorio</legend>
        <div className="lead-row">
          <Field name="clinica" label="Clínica o consultorio" required error={errors.clinica}>
            <input {...control("clinica")} type="text" autoComplete="organization" maxLength={120} required />
          </Field>
          <Field name="ciudad" label="Ciudad" required error={errors.ciudad}>
            <input {...control("ciudad")} type="text" autoComplete="address-level2" maxLength={80} required />
          </Field>
        </div>
        <div className="lead-row">
          <Field name="area" label="Área de atención" error={errors.area}>
            <select {...control("area")}>
              <option value="">Elige una opción</option>
              {areas.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </select>
          </Field>
          <Field name="equipo" label="Tamaño del equipo" error={errors.equipo}>
            <select {...control("equipo")}>
              <option value="">Elige una opción</option>
              {TEAM_SIZES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </fieldset>

      <fieldset className="lead-group" aria-describedby={errors.interes ? errorId("interes") : undefined}>
        <legend>
          ¿Qué te interesa? <span className="lead-required" aria-hidden="true">*</span>
        </legend>
        <div className="lead-choices">
          {LEAD_INTERESTS.map((option, i) => (
            <label key={option.value} className="lead-choice">
              <input
                type="radio"
                name="interes"
                value={option.value}
                id={i === 0 ? fieldId("interes") : undefined}
                defaultChecked={values.interes === option.value}
                onChange={() => setInterest(option.value)}
                required
              />
              <span>
                <strong>{option.label}</strong>
                <small>{option.hint}</small>
              </span>
            </label>
          ))}
        </div>
        {errors.interes && (
          <p className="lead-error" id={errorId("interes")}>
            {errors.interes}
          </p>
        )}
        {plans.length > 0 && (
          <div className="lead-field lead-plan" hidden={interest !== "plan"}>
            <label htmlFor={fieldId("plan")}>¿Qué plan te interesa?</label>
            <select {...control("plan")}>
              <option value="">Aún no lo sé</option>
              {plans.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </fieldset>

      <Field name="mensaje" label="Mensaje" error={errors.mensaje} hint="Opcional. Cuéntanos qué necesitas o cuándo prefieres que te llamemos.">
        <textarea {...control("mensaje")} rows={4} maxLength={2000} />
      </Field>

      <div className="lead-consent">
        <label className="lead-check">
          <input
            type="checkbox"
            name="privacidad"
            id={fieldId("privacidad")}
            defaultChecked={values.privacidad === "on"}
            aria-invalid={errors.privacidad ? true : undefined}
            aria-describedby={errors.privacidad ? errorId("privacidad") : undefined}
            required
          />
          <span>
            He leído el{" "}
            <Link href="/privacidad" target="_blank">
              aviso de privacidad
              <span className="sr-only"> (se abre en una pestaña nueva)</span>
            </Link>{" "}
            y acepto que Wattalis use estos datos para contactarme.
          </span>
        </label>
        {errors.privacidad && (
          <p className="lead-error" id={errorId("privacidad")}>
            {errors.privacidad}
          </p>
        )}
      </div>

      {/* Antispam: casilla invisible para personas y momento en que se mostró el formulario. */}
      <div className="lead-hp" aria-hidden="true">
        <label>
          Sitio web
          <input type="text" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>
      <input type="hidden" name={RENDERED_AT_FIELD} value={renderedAt} />
      <input type="hidden" name="origen" value={values.origen} />

      <div className="lead-submit">
        <button className="btn btn-primary" type="submit" disabled={pending || !enabled}>
          {pending ? "Enviando…" : "Enviar solicitud"}
          {!pending && <ArrowRightIcon />}
        </button>
        <p className="muted">
          <span aria-hidden="true">*</span> Campos obligatorios
        </p>
      </div>
    </form>
  );
}

function Field({
  name,
  label,
  required,
  error,
  hint,
  inlineHint,
  children,
}: {
  name: LeadFieldName;
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  /** Muestra la pista en la misma línea que la etiqueta (para pistas cortas). */
  inlineHint?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`lead-field${error ? " has-error" : ""}`}>
      <label htmlFor={fieldId(name)}>
        <span>
          {label}
          {required && (
            <span className="lead-required" aria-hidden="true">
              {" "}
              *
            </span>
          )}
          {hint && inlineHint && <span className="lead-hint"> · {hint}</span>}
        </span>
        {hint && !inlineHint && <span className="lead-hint">{hint}</span>}
      </label>
      {children}
      {error && (
        <p className="lead-error" id={errorId(name)}>
          {error}
        </p>
      )}
    </div>
  );
}
