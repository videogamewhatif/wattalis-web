"use server";

import { deliverLead } from "@/lib/leads/deliver";
import type { LeadFormState } from "@/lib/leads/fields";
import { isLikelySpam, readLeadValues, validateLead } from "@/lib/leads/validate";

const firstName = (name: string) => name.trim().split(/\s+/)[0]?.slice(0, 40) || undefined;

/**
 * Recibe el formulario «Solicita información». Es público (no requiere
 * sesión): Next.js ya rechaza envíos desde otro origen y limita el tamaño.
 */
export async function submitLead(prev: LeadFormState, formData: FormData): Promise<LeadFormState> {
  const values = readLeadValues(formData);
  const attempt = (prev?.attempt ?? 0) + 1;

  // A un robot se le responde como si todo hubiera salido bien, sin entregar nada.
  if (isLikelySpam(formData)) return { status: "success", attempt, values, firstName: firstName(values.nombre) };

  const result = validateLead(values);
  if (!result.ok) return { status: "invalid", attempt, values, errors: result.errors };

  const outcome = await deliverLead(result.lead);
  if (outcome === "sent" || outcome === "logged") {
    return { status: "success", attempt, values, firstName: firstName(result.lead.name) };
  }
  return { status: outcome === "disabled" ? "disabled" : "failed", attempt, values };
}
