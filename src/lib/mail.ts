/**
 * Envío de correos internos (texto plano) vía Resend. Solo en el servidor.
 *
 * - Con `RESEND_API_KEY`, `WATTALIS_LEADS_FROM` y destinatarios, el correo se envía.
 * - Sin esa configuración, en desarrollo se muestra en la terminal y en
 *   producción el envío queda deshabilitado.
 */

export interface MailConfig {
  apiKey?: string;
  from?: string;
  to: string[];
  dev: boolean;
}

export interface MailMessage {
  subject: string;
  text: string;
  /** Correo al que responde quien recibe el mensaje. */
  replyTo?: string;
}

export type MailChannel = "email" | "console" | "none";
export type MailResult = "sent" | "logged" | "disabled" | "failed";

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export const isEmail = (value: string) => EMAIL.test(value);

/** Acepta «correo@dominio» o «Nombre <correo@dominio>». */
export function validFrom(value: string | undefined): string | undefined {
  const v = value?.trim();
  if (!v) return undefined;
  const address = v.match(/<([^>]+)>$/)?.[1] ?? v;
  return EMAIL.test(address) && !/[\r\n]/.test(v) ? v : undefined;
}

/** Lista de destinatarios separada por comas; descarta los inválidos. */
export function recipients(...candidates: (string | undefined)[]): string[] {
  const value = candidates.map((c) => c?.trim()).find(Boolean) ?? "";
  return value
    .split(",")
    .map((s) => s.trim())
    .filter((s) => EMAIL.test(s));
}

export function mailConfig(to: string[], env: Record<string, string | undefined> = process.env): MailConfig {
  return {
    apiKey: env.RESEND_API_KEY?.trim() || undefined,
    from: validFrom(env.WATTALIS_LEADS_FROM),
    to,
    dev: env.NODE_ENV === "development",
  };
}

export function mailChannel(config: MailConfig): MailChannel {
  if (config.apiKey && config.from && config.to.length > 0) return "email";
  return config.dev ? "console" : "none";
}

const RESEND_ENDPOINT = "https://api.resend.com/emails";

/** Envía un correo. `tag` identifica el origen en los registros (sin datos personales). */
export async function sendMail(
  message: MailMessage,
  config: MailConfig,
  { tag, fetcher = fetch }: { tag: string; fetcher?: typeof fetch },
): Promise<MailResult> {
  const channel = mailChannel(config);
  if (channel === "none") return "disabled";

  if (channel === "console") {
    console.info(`\n[${tag} · modo desarrollo, no se envió]\n${message.subject}\n\n${message.text}\n`);
    return "logged";
  }

  try {
    const res = await fetcher(RESEND_ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: config.from,
        to: config.to,
        subject: message.subject.replace(/[\r\n]+/g, " ").slice(0, 200),
        text: message.text,
        ...(message.replyTo ? { reply_to: message.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return "sent";
    console.error(`[${tag}] Resend respondió ${res.status}`);
    return "failed";
  } catch (error) {
    console.error(`[${tag}] No se pudo contactar a Resend:`, error instanceof Error ? error.name : "error");
    return "failed";
  }
}
