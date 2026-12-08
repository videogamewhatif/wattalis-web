/**
 * Señales de alarma que no dependen de la IA.
 *
 * Es una red de seguridad: si la descripción contiene alguna de estas frases,
 * se muestra el aviso de urgencia aunque la IA no responda o se equivoque.
 * Se compara sobre texto normalizado (sin acentos, minúsculas).
 */
import { normalizeText } from "@/lib/directory/normalize";

const CRISIS = [
  "suicid",
  "quitarme la vida",
  "matarme",
  "me quiero matar",
  "no quiero vivir",
  "no quiero seguir viviendo",
  "ganas de morir",
  "quiero morir",
  "hacerme dano",
  "lastimarme",
  "autolesion",
];

const EMERGENCY = [
  "dolor de pecho",
  "dolor en el pecho",
  "opresion en el pecho",
  "no puedo respirar",
  "no puede respirar",
  "me falta el aire",
  "falta de aire",
  "dificultad para respirar",
  "me ahogo",
  "desmay",
  "perdi el conocimiento",
  "perdio el conocimiento",
  "convulsi",
  "sangrado abundante",
  "mucha sangre",
  "vomito con sangre",
  "vomitando sangre",
  "no puedo mover",
  "cara chueca",
  "paralisis",
  "no puedo hablar",
  "dificultad para hablar",
  "envenen",
  "intoxicacion",
  "sobredosis",
];

export type RedFlag = "crisis" | "emergency" | null;

export function detectRedFlag(text: string): RedFlag {
  const normalized = normalizeText(text);
  if (CRISIS.some((phrase) => normalized.includes(phrase))) return "crisis";
  if (EMERGENCY.some((phrase) => normalized.includes(phrase))) return "emergency";
  return null;
}
