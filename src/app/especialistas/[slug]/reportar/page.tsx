import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReportForm } from "@/components/reports/ReportForm";
import { ArrowLeftIcon, InfoIcon } from "@/components/icons";
import { getProfessional } from "@/lib/directory";
import { formRenderedAt } from "@/lib/leads/validate";
import { mailChannel } from "@/lib/mail";
import { reportMailConfig } from "@/lib/reports/report";
import { pageMetadata } from "@/lib/seo";

type Props = PageProps<"/especialistas/[slug]/reportar">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getProfessional((await params).slug);
  if (!p) return { title: "Perfil no encontrado", robots: { index: false, follow: false } };
  return pageMetadata({
    title: `Reportar información de ${p.publicName}`,
    description: "Avísanos si algún dato de este perfil no es correcto.",
    path: `/especialistas/${p.slug}/reportar`,
    indexable: false,
  });
}

export default async function ReportPage({ params }: Props) {
  const p = await getProfessional((await params).slug);
  if (!p) notFound();
  const channel = mailChannel(reportMailConfig());

  return (
    <div className="container" style={{ paddingBottom: 80 }}>
      <nav aria-label="Regresar" style={{ paddingTop: 24 }}>
        <Link className="back-link" href={`/especialistas/${p.slug}`}>
          <ArrowLeftIcon />
          Volver al perfil
        </Link>
      </nav>
      <header className="page-head">
        <h1>¿Algo no está bien en este perfil?</h1>
        <p className="lead" style={{ maxWidth: 680 }}>
          Avísanos qué dato de <strong>{p.publicName}</strong> no es correcto. Lo revisaremos con el consultorio
          antes de cambiarlo.
        </p>
      </header>
      <div className="stack" style={{ maxWidth: 680, gap: 20 }}>
        {channel === "console" && (
          <p className="notice notice-info notice-compact">
            <InfoIcon />
            <span>
              <strong>Modo desarrollo.</strong> Los reportes no se envían por correo: se muestran en la terminal.
            </span>
          </p>
        )}
        {channel === "none" && (
          <p className="notice notice-compact">
            <InfoIcon />
            <span>
              <strong>El envío aún no está habilitado.</strong> Por ahora, los reportes no se envían.
            </span>
          </p>
        )}
        <ReportForm slug={p.slug} enabled={channel !== "none"} renderedAt={formRenderedAt()} />
        <p className="muted" style={{ fontSize: "0.875rem" }}>
          Para pedir una cita o hacer una pregunta, comunícate directamente con el consultorio desde su perfil.
          No incluyas información médica.
        </p>
      </div>
    </div>
  );
}
