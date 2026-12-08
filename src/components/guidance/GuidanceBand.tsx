"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { ArrowRightIcon, CloseIcon, InfoIcon, PhoneIcon, PinIcon } from "@/components/icons";
import { requestGuidance } from "@/lib/guidance/actions";
import {
  GUIDANCE_TEXT_MAX,
  emptyGuidanceValues,
  type GuidanceCard,
  type GuidanceResult,
  type GuidanceState,
} from "@/lib/guidance/types";
import { HONEYPOT_FIELD, RENDERED_AT_FIELD } from "@/lib/leads/fields";
import "./guidance.css";

type Mode = "ai" | "simulated" | "none";

/**
 * Bloque «¿No sabes con qué especialista acudir?» de la portada: orientación
 * breve con IA y especialistas cercanos de la especialidad sugerida.
 */
export function GuidanceBand({ mode, limit }: { mode: Mode; limit: number }) {
  // Cambiar la clave reinicia el formulario y el resultado («Hacer otra consulta»).
  const [round, setRound] = useState(0);
  return <Guidance key={round} mode={mode} limit={limit} onReset={() => setRound((r) => r + 1)} />;
}

const noopSubscribe = () => () => {};

function Guidance({ mode, limit, onReset }: { mode: Mode; limit: number; onReset: () => void }) {
  const [state, formAction, pending] = useActionState<GuidanceState, FormData>(requestGuidance, {
    status: "idle",
    attempt: 0,
    values: emptyGuidanceValues(),
  });
  const [length, setLength] = useState(state.values.consulta.length);
  const [geo, setGeo] = useState<{ status: "idle" | "locating" | "ready" | "error"; lat?: string; lng?: string; message?: string }>({
    status: "idle",
  });
  const canLocate = useSyncExternalStore(noopSubscribe, () => "geolocation" in navigator, () => false);
  const outcomeRef = useRef<HTMLDivElement>(null);
  const startedAt = useRef<number | null>(null);
  const enabled = mode !== "none";

  useEffect(() => {
    if (state.status !== "idle" && state.status !== "invalid") outcomeRef.current?.focus();
  }, [state]);

  function locate() {
    setGeo({ status: "locating" });
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        setGeo({
          status: "ready",
          lat: pos.coords.latitude.toFixed(3),
          lng: pos.coords.longitude.toFixed(3),
        }),
      (err) =>
        setGeo({
          status: "error",
          message:
            err.code === err.PERMISSION_DENIED
              ? "No diste permiso para usar tu ubicación. Escribe tu colonia o ciudad."
              : "No pudimos obtener tu ubicación. Escribe tu colonia o ciudad.",
        }),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  }

  const errors = state.errors ?? {};
  const values = state.values;
  const usingGps = geo.status === "ready";

  return (
    <>
      <div className="guidance-band">
        <div className="guidance-copy">
          <h2>¿No sabes con qué especialista acudir?</h2>
          <p>
            Cuéntanos brevemente qué te preocupa y dónde quieres atenderte. Te daremos una orientación
            breve y te mostraremos especialistas cerca de ti.
          </p>
          <Link className="link-arrow" href="/especialidades">
            Explorar especialidades
            <ArrowRightIcon />
          </Link>
        </div>

        <form key={state.attempt} action={formAction} className="guidance-form" noValidate>
          <div className={`guidance-field${errors.consulta ? " has-error" : ""}`}>
            <label htmlFor="consulta-padecimiento">¿Qué te gustaría consultar?</label>
            <textarea
              id="consulta-padecimiento"
              name="consulta"
              rows={3}
              maxLength={GUIDANCE_TEXT_MAX}
              defaultValue={values.consulta}
              onChange={(e) => setLength(e.target.value.length)}
              placeholder="Ej. Me duele la cabeza y me siento mareado."
              aria-invalid={errors.consulta ? true : undefined}
              aria-describedby={`consulta-contador${errors.consulta ? " consulta-error" : ""}`}
              required
            />
            <p className="guidance-counter" id="consulta-contador">
              {length}/{GUIDANCE_TEXT_MAX}
            </p>
            {errors.consulta && (
              <p className="guidance-error" id="consulta-error">
                {errors.consulta}
              </p>
            )}
          </div>

          <div className={`guidance-field${errors.ubicacion ? " has-error" : ""}`}>
            <label htmlFor="consulta-ubicacion">¿Dónde quieres atenderte?</label>
            {usingGps ? (
              <p className="guidance-gps">
                <PinIcon />
                <span>Usaremos tu ubicación actual.</span>
                <button type="button" className="guidance-gps-clear" onClick={() => setGeo({ status: "idle" })}>
                  <CloseIcon />
                  <span className="sr-only">Dejar de usar mi ubicación</span>
                </button>
              </p>
            ) : (
              <div className="guidance-place">
                <input
                  id="consulta-ubicacion"
                  name="ubicacion"
                  type="text"
                  maxLength={80}
                  autoComplete="address-level2"
                  defaultValue={values.ubicacion}
                  placeholder="Colonia, alcaldía o ciudad"
                  aria-invalid={errors.ubicacion ? true : undefined}
                  aria-describedby={errors.ubicacion ? "ubicacion-error" : undefined}
                />
                {canLocate && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={locate} disabled={geo.status === "locating"}>
                    <PinIcon />
                    {geo.status === "locating" ? "Buscando…" : "Usar mi ubicación"}
                  </button>
                )}
              </div>
            )}
            {usingGps && (
              <>
                <input type="hidden" name="lat" value={geo.lat} />
                <input type="hidden" name="lng" value={geo.lng} />
              </>
            )}
            {geo.status === "error" && <p className="guidance-hint">{geo.message}</p>}
            {errors.ubicacion && !usingGps && (
              <p className="guidance-error" id="ubicacion-error">
                {errors.ubicacion}
              </p>
            )}
          </div>

          <div className="guidance-consent">
            <label>
              <input
                type="checkbox"
                name="consentimiento"
                defaultChecked={values.consentimiento === "on"}
                aria-invalid={errors.consentimiento ? true : undefined}
                aria-describedby={errors.consentimiento ? "consentimiento-error" : undefined}
                required
              />
              <span>
                Acepto que mi texto se procese con inteligencia artificial para orientarme. No se guarda. Más
                información en el <Link href="/privacidad">aviso de privacidad</Link>.
              </span>
            </label>
            {errors.consentimiento && (
              <p className="guidance-error" id="consentimiento-error">
                {errors.consentimiento}
              </p>
            )}
          </div>

          {/* Antispam: casilla invisible y momento en que se mostró el formulario. */}
          <div className="lead-hp" aria-hidden="true">
            <label>
              Sitio web
              <input type="text" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" defaultValue="" />
            </label>
          </div>
          <input
            type="hidden"
            name={RENDERED_AT_FIELD}
            ref={(el) => {
              // Se conserva el primer momento aunque el formulario se vuelva a montar tras un error.
              if (el) el.value = String((startedAt.current ??= Date.now()));
            }}
          />

          {mode === "none" && (
            <p className="guidance-note">La orientación aún no está habilitada. Por ahora, tu mensaje no se envía.</p>
          )}
          {mode === "simulated" && (
            <p className="guidance-note">Modo desarrollo: respuestas simuladas sin IA.</p>
          )}
          <button className="btn btn-primary guidance-submit" type="submit" disabled={pending || !enabled}>
            {pending ? "Buscando orientación…" : "Orientarme"}
            {!pending && <ArrowRightIcon />}
          </button>
          <p className="guidance-note">
            No es un diagnóstico. Hasta {limit} consultas por hora. En una emergencia, llama al 911.
          </p>
        </form>
      </div>

      {state.status !== "idle" && state.status !== "invalid" && (
        <div className="guidance-outcome" ref={outcomeRef} tabIndex={-1} aria-live="polite">
          <Outcome state={state} onReset={onReset} />
        </div>
      )}
    </>
  );
}

function Outcome({ state, onReset }: { state: GuidanceState; onReset: () => void }) {
  const again = (
    <button type="button" className="btn btn-secondary" onClick={onReset}>
      Hacer otra consulta
    </button>
  );

  switch (state.status) {
    case "emergency":
      return (
        <div className="guidance-urgent" role="alert">
          <h3>Busca atención médica de inmediato</h3>
          <p>
            Por lo que describes, es mejor que te valoren hoy mismo en un servicio de urgencias. No esperes a
            una consulta programada.
          </p>
          <div className="cta-row">
            <a className="btn btn-urgent" href="tel:911">
              <PhoneIcon />
              Llamar al 911
            </a>
            {again}
          </div>
          <p className="guidance-small">Si puedes, pide a alguien de confianza que te acompañe.</p>
        </div>
      );
    case "crisis":
      return (
        <div className="guidance-urgent" role="alert">
          <h3>No tienes que pasar por esto sin apoyo</h3>
          <p>
            Si estás pensando en hacerte daño o sientes que no puedes más, habla ahora con alguien que puede
            ayudarte. La llamada es gratuita y confidencial.
          </p>
          <div className="cta-row">
            <a className="btn btn-urgent" href="tel:8009112000">
              <PhoneIcon />
              Línea de la Vida 800 911 2000
            </a>
            <a className="btn btn-secondary" href="tel:911">
              Llamar al 911
            </a>
          </div>
          <p className="guidance-small">La Línea de la Vida atiende las 24 horas, todos los días.</p>
        </div>
      );
    case "limited":
      return (
        <Notice>
          Llegaste al límite de consultas por ahora. Intenta de nuevo en {state.retryInMinutes ?? 60}{" "}
          {state.retryInMinutes === 1 ? "minuto" : "minutos"} o <Link href="/especialidades">explora las especialidades</Link>.
        </Notice>
      );
    case "unavailable":
      return (
        <Notice>
          La orientación aún no está habilitada. Mientras tanto, <Link href="/especialidades">explora las especialidades</Link>{" "}
          o <Link href="/especialistas">busca especialistas</Link>.
        </Notice>
      );
    case "failed":
      return (
        <Notice>
          No pudimos orientarte en este momento. Intenta de nuevo en unos minutos,{" "}
          <Link href="/especialidades">explora las especialidades</Link> o <Link href="/especialistas">busca especialistas</Link>.
        </Notice>
      );
    case "result":
      return state.result ? <Result result={state.result} again={again} /> : null;
    default:
      return null;
  }
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="notice">
      <InfoIcon />
      <span>{children}</span>
    </p>
  );
}

function Result({ result, again }: { result: GuidanceResult; again: React.ReactNode }) {
  const { specialty, cards } = result;
  const heading =
    result.nearbyMode === "gps"
      ? `${specialty.name}: especialistas cerca de ti`
      : result.nearbyMode === "text"
        ? `${specialty.name} cerca de ${result.placeLabel}`
        : `${specialty.name}: especialistas disponibles`;

  return (
    <div className="guidance-result">
      <div className="guidance-answer">
        <p className="eyebrow">Orientación</p>
        <p className="guidance-message">{result.message}</p>
        <p className="guidance-specialty">
          Especialidad sugerida:{" "}
          {cards.length > 0 ? <Link href={`/especialidades/${specialty.slug}`}>{specialty.name}</Link> : <strong>{specialty.name}</strong>}
          {specialty.areaLabel && <span className="muted"> · {specialty.areaLabel}</span>}
        </p>
        {result.urgency === "soon" && (
          <p className="notice notice-compact">
            <InfoIcon />
            <span>Te recomendamos agendar una consulta en los próximos días.</span>
          </p>
        )}
        <p className="guidance-small">
          {result.simulated ? "Respuesta simulada (modo desarrollo). " : "Orientación generada con inteligencia artificial. "}
          No es un diagnóstico ni sustituye una consulta médica. Si tus síntomas empeoran, acude a urgencias.
        </p>
      </div>

      <h3 className="guidance-results-title">{heading}</h3>
      {result.nearbyMode === "specialty" && result.placeLabel && cards.length > 0 && (
        <p className="muted">
          No encontramos especialistas de {specialty.name.toLowerCase()} en «{result.placeLabel}». Estos atienden en otras zonas.
        </p>
      )}
      {result.nearbyMode === "gps" && <p className="muted">Ordenados por distancia en línea recta a su consultorio.</p>}

      {cards.length > 0 ? (
        <ul className="profile-grid guidance-grid">
          {cards.map((card) => (
            <li key={card.slug}>
              <Card card={card} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">
          Aún no hay especialistas de {specialty.name.toLowerCase()} publicados. <Link href="/especialistas">Busca en el directorio</Link>.
        </p>
      )}

      <div className="cta-row guidance-actions">
        {cards.length > 0 && (
          <Link className="btn btn-primary" href={result.seeAllHref}>
            Ver todos los resultados
            <ArrowRightIcon />
          </Link>
        )}
        {again}
      </div>
    </div>
  );
}

/** Misma tarjeta visual que ProfessionalCard, con datos ya preparados en el servidor. */
function Card({ card }: { card: GuidanceCard }) {
  const color = { "--area-color": card.areaColor } as CSSProperties;
  return (
    <article className="profile-card">
      <div className="profile-card-top">
        <span className="avatar" style={{ ...color, "--avatar-size": "60px" } as CSSProperties}>
          {card.photo ? <Image src={card.photo.src} alt={card.photo.alt} width={60} height={60} /> : <span aria-hidden="true">{card.initials}</span>}
        </span>
        <div>
          <h4>
            <Link href={`/especialistas/${card.slug}`}>{card.name}</Link>
          </h4>
          {card.specialty && <p className="meta">{card.specialty}</p>}
        </div>
      </div>
      <div className="profile-tags">
        <span className="area-tag" style={color}>
          {card.areaLabel}
        </span>
        {card.isDemo && <span className="tag tag-demo">Perfil ficticio</span>}
        {card.distanceKm !== null && (
          <span className="tag guidance-distance">
            A {card.distanceKm.toLocaleString("es-MX", { maximumFractionDigits: 1 })} km
          </span>
        )}
      </div>
      {(card.nearestPlace || card.place) && (
        <p className="meta">
          {card.nearestPlace ?? card.place}
          {!card.nearestPlace && card.extraLocations > 0 && ` y ${card.extraLocations} sede más`}
        </p>
      )}
      <span className="cta" aria-hidden="true">
        Ver perfil →
      </span>
    </article>
  );
}
