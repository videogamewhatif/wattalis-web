"use client";

import { useState } from "react";
import { CheckIcon } from "./icons";

/** Copia un texto corto al portapapeles y confirma la acción. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button type="button" className="copy-btn" onClick={copy}>
      {copied ? (
        <>
          <CheckIcon />
          Copiado
        </>
      ) : (
        label
      )}
      <span className="sr-only" aria-live="polite">
        {copied ? `${text} copiado al portapapeles` : ""}
      </span>
    </button>
  );
}
