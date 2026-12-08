"use client";

import Image from "next/image";
import { useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import type { PublicGalleryPhoto } from "@/lib/directory/types";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon } from "./icons";
import "./OfficeGallery.css";

export interface GalleryGroup {
  /** Nombre de la sede; se muestra solo si hay varias. */
  locationName: string;
  photos: PublicGalleryPhoto[];
}

/**
 * Fotos del consultorio con visor ampliado. Sin JavaScript, cada miniatura
 * abre la imagen completa.
 */
export function OfficeGallery({ groups }: { groups: GalleryGroup[] }) {
  const all = groups.flatMap((g) => g.photos.map((photo) => ({ photo, locationName: g.locationName })));
  const [index, setIndex] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const multi = groups.length > 1;
  const current = all[index];

  function open(event: MouseEvent, i: number) {
    if (!dialogRef.current?.showModal) return; // sin soporte de <dialog>: sigue el enlace
    event.preventDefault();
    setIndex(i);
    dialogRef.current.showModal();
  }

  const move = (step: number) => setIndex((i) => (i + step + all.length) % all.length);

  function onKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === "ArrowRight") move(1);
    else if (event.key === "ArrowLeft") move(-1);
  }

  // Posición de la primera foto de cada sede dentro de la lista completa.
  const starts = groups.map((_, gi) => groups.slice(0, gi).reduce((n, g) => n + g.photos.length, 0));

  return (
    <>
      {groups.map((group, gi) => {
        const start = starts[gi];
        return (
          <div key={group.locationName} className="gallery-group">
            {multi && <h3 className="panel-sub">{group.locationName}</h3>}
            <ul className="gallery-grid">
              {group.photos.map((photo, i) => (
                <li key={photo.src + i}>
                  <a href={photo.src} className="gallery-thumb" onClick={(e) => open(e, start + i)}>
                    <Image src={photo.src} alt={photo.alt} width={photo.width} height={photo.height} sizes="(max-width: 640px) 50vw, 240px" />
                    <span className="sr-only">Ampliar foto</span>
                  </a>
                  {photo.caption && <p className="gallery-caption">{photo.caption}</p>}
                </li>
              ))}
            </ul>
          </div>
        );
      })}

      <dialog
        ref={dialogRef}
        className="gallery-dialog"
        aria-label="Fotos del consultorio"
        onKeyDown={onKeyDown}
        onClick={(e) => {
          // Clic fuera de la imagen (en el fondo) cierra el visor.
          if (e.target === dialogRef.current) dialogRef.current.close();
        }}
      >
        {current && (
          <figure className="gallery-figure">
            <Image
              src={current.photo.src}
              alt={current.photo.alt}
              width={current.photo.width}
              height={current.photo.height}
              sizes="(max-width: 960px) 100vw, 960px"
            />
            <figcaption>
              <span>
                {[current.photo.caption, multi ? current.locationName : null].filter(Boolean).join(" · ") || current.photo.alt}
                {current.photo.illustrative && <span className="gallery-note"> (imagen ilustrativa)</span>}
              </span>
              <span className="gallery-count" aria-live="polite">
                {index + 1} de {all.length}
              </span>
            </figcaption>
          </figure>
        )}
        <div className="gallery-controls">
          {all.length > 1 && (
            <>
              <button type="button" onClick={() => move(-1)} aria-label="Foto anterior">
                <ChevronLeftIcon />
              </button>
              <button type="button" onClick={() => move(1)} aria-label="Foto siguiente">
                <ChevronRightIcon />
              </button>
            </>
          )}
          <button type="button" onClick={() => dialogRef.current?.close()} aria-label="Cerrar">
            <CloseIcon />
          </button>
        </div>
      </dialog>
    </>
  );
}
