import { InfoIcon, MailIcon, PhoneIcon } from "@/components/icons";
import { LeadForm } from "@/components/leads/LeadForm";
import { AREAS } from "@/lib/directory/catalog";
import { telHref } from "@/lib/format";
import { leadChannel, leadDeliveryConfig } from "@/lib/leads/deliver";
import { OTHER_AREA, initialLeadValues } from "@/lib/leads/fields";
import { formRenderedAt } from "@/lib/leads/validate";
import { getPlansCatalog } from "@/lib/plans";
import { pageMetadata } from "@/lib/seo";
import { site } from "@/lib/site";
import "./solicitar-informacion.css";

export const metadata = pageMetadata({
  title: "Solicita información",
  description:
    "Déjanos tus datos para publicar tu perfil en el directorio de Wattalis, conocer el software para clínicas o contratar un plan.",
  path: "/solicitar-informacion",
});

type Props = PageProps<"/solicitar-informacion">;

const NEXT_STEPS = [
  "Revisamos tu solicitud.",
  "Te contactamos por correo o teléfono para conocer tu consultorio y resolver tus dudas.",
  "Si decides empezar, te explicamos cómo publicar tu perfil o activar tu plan.",
];

export default async function RequestInfoPage({ searchParams }: Props) {
  const initialValues = initialLeadValues(await searchParams);
  const channel = leadChannel(leadDeliveryConfig());
  const { catalog } = await getPlansCatalog();
  const plans = catalog.plans.filter((p) => !p.is_custom_pricing).map((p) => ({ value: p.code, label: p.name }));
  const areas = [...AREAS.map((a) => ({ value: a.id, label: a.label })), { value: OTHER_AREA, label: "Otra" }];
  const { salesEmail, salesPhone } = site.contact;

  return (
    <div className="container lead-page">
      <div className="lead-layout">
        <aside className="lead-intro">
          <p className="eyebrow">Wattalis para clínicas</p>
          <h1>Solicita información</h1>
          <p className="lead">
            Cuéntanos sobre tu consultorio y te ayudamos a publicar tu perfil en el directorio, conocer el
            software o elegir el plan adecuado.
          </p>

          <h2 className="lead-intro-title">¿Qué sigue?</h2>
          <ol className="lead-steps">
            {NEXT_STEPS.map((step, i) => (
              <li key={step}>
                <span aria-hidden="true">{i + 1}</span>
                {step}
              </li>
            ))}
          </ol>

          {(salesEmail || salesPhone) && (
            <div className="lead-alt">
              <p>¿Prefieres escribirnos directamente?</p>
              <ul>
                {salesEmail && (
                  <li>
                    <MailIcon />
                    <a href={`mailto:${salesEmail}`}>{salesEmail}</a>
                  </li>
                )}
                {salesPhone && (
                  <li>
                    <PhoneIcon />
                    <a href={telHref(salesPhone)}>{salesPhone}</a>
                  </li>
                )}
              </ul>
            </div>
          )}

          <p className="notice notice-info lead-privacy-note">
            <InfoIcon />
            <span>Este formulario es para clínicas y profesionales. No incluyas información de pacientes.</span>
          </p>
        </aside>

        <div className="lead-card">
          {channel === "console" && (
            <p className="notice notice-info notice-compact">
              <InfoIcon />
              <span>
                <strong>Modo desarrollo.</strong> Las solicitudes no se envían por correo: se muestran en la
                terminal del servidor.
              </span>
            </p>
          )}
          {channel === "none" && (
            <p className="notice notice-compact">
              <InfoIcon />
              <span>
                <strong>El envío aún no está habilitado.</strong> Puedes revisar el formulario, pero por ahora
                no se envía ni se guarda.
              </span>
            </p>
          )}
          <LeadForm
            initialValues={initialValues}
            areas={areas}
            plans={plans}
            enabled={channel !== "none"}
            renderedAt={formRenderedAt()}
            fallbackEmail={salesEmail}
          />
        </div>
      </div>
    </div>
  );
}
