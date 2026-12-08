import type { NextConfig } from "next";

// Se usa el modelo de renderizado clásico (sin Cache Components): las páginas
// que leen searchParams se renderizan en el servidor en cada solicitud y el
// resto se genera de forma estática.
// Fotos de perfiles y consultorios servidas por la aplicación de gestión o su
// almacenamiento. Ejemplo: WATTALIS_MEDIA_URL=https://media.wattalis.mx/publico
function mediaPatterns(): URL[] {
  const value = process.env.WATTALIS_MEDIA_URL?.trim().replace(/\/$/, "");
  if (!value) return [];
  try {
    const url = new URL(`${value}/**`);
    return url.protocol === "https:" ? [url] : [];
  } catch {
    return [];
  }
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: mediaPatterns(),
  },
};

export default nextConfig;
