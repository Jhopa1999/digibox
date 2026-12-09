import type { Metadata } from "next";
import Link from "next/link";
import { ContactForm } from "./ContactForm";
import { SITE, waLink } from "@/lib/site";

export const metadata: Metadata = { title: "Contacto", description: "Escríbenos con el formulario o solicita tu cotización. Atendemos empresas y comercializadores.", alternates: { canonical: "/contacto" } };

// Los datos de contacto se leen del entorno en cada petición (el resto del sitio público se prerenderiza)
export const dynamic = "force-dynamic";

export default function Contacto() {
  const wa = waLink();
  return (
    <div className="mx-auto grid max-w-7xl gap-12 px-4 py-12 lg:grid-cols-2 lg:px-8">
      <div>
        <p className="eyebrow">Contacto</p>
        <h1 className="mt-3 text-4xl sm:text-5xl">Hablemos de tu empaque</h1>
        <p className="mt-4 max-w-md text-muted">Atendemos empresas y comercializadores. Vendemos por volumen, con cantidad mínima de fabricación por referencia.</p>
        {(wa || SITE.phone || SITE.email || SITE.address || SITE.hours) && (
          <dl className="mt-10 space-y-6">
            {(wa || SITE.phone) && <div><dt className="eyebrow">{wa ? "WhatsApp" : "Teléfono"}</dt><dd className="mt-1">{wa ? <a href={wa} target="_blank" rel="noopener" className="text-xl font-semibold underline-offset-4 hover:underline">{SITE.phone ?? "Escribir por WhatsApp"}</a> : <span className="text-xl font-semibold">{SITE.phone}</span>}</dd></div>}
            {SITE.email && <div><dt className="eyebrow">Correo</dt><dd className="mt-1"><a href={`mailto:${SITE.email}`} className="text-xl font-semibold underline-offset-4 hover:underline">{SITE.email}</a></dd></div>}
            {SITE.address && <div><dt className="eyebrow">Planta y oficina</dt><dd className="mt-1 text-lg">{SITE.address}</dd></div>}
            {SITE.hours && <div><dt className="eyebrow">Horario comercial</dt><dd className="mt-1 text-lg">{SITE.hours}</dd></div>}
          </dl>
        )}
        <Link href="/cotizar" className="btn btn-primary mt-10">¿Quieres cotizar? Ir al formulario</Link>
      </div>
      <div className="card p-6 sm:p-8">
        <h2 className="text-2xl">Escríbenos</h2>
        <ContactForm />
      </div>
    </div>
  );
}
