import type { Metadata } from "next";
import Link from "next/link";
import { ContactForm } from "./ContactForm";
import { SITE, waLink } from "@/lib/site";

export const metadata: Metadata = { title: "Contacto", description: "Escríbenos por WhatsApp, correo o formulario. Atendemos empresas y comercializadores.", alternates: { canonical: "/contacto" } };

export default function Contacto() {
  return (
    <div className="mx-auto grid max-w-7xl gap-12 px-5 py-12 lg:grid-cols-2 lg:px-8">
      <div>
        <p className="eyebrow">Contacto</p>
        <h1 className="mt-3 text-5xl font-semibold">Hablemos de tu empaque</h1>
        <p className="mt-4 max-w-md text-graphite">Atendemos empresas y comercializadores. Vendemos por volumen, con cantidad mínima de fabricación por referencia.</p>
        <dl className="mt-10 space-y-6">
          <div><dt className="eyebrow">WhatsApp</dt><dd className="mt-1"><a href={waLink()} target="_blank" rel="noopener" className="text-xl font-medium hover:text-cut">{SITE.phone}</a></dd></div>
          <div><dt className="eyebrow">Correo</dt><dd className="mt-1"><a href={`mailto:${SITE.email}`} className="text-xl font-medium hover:text-cut">{SITE.email}</a></dd></div>
          <div><dt className="eyebrow">Planta y oficina</dt><dd className="mt-1 text-lg">{SITE.address}</dd></div>
          <div><dt className="eyebrow">Horario comercial</dt><dd className="mt-1 text-lg">{SITE.hours}</dd></div>
        </dl>
        <Link href="/cotizar" className="btn btn-dark mt-10">¿Quieres cotizar? Ir al formulario</Link>
      </div>
      <div className="rounded-3xl border border-line bg-white p-6 sm:p-8">
        <h2 className="text-2xl font-semibold">Escríbenos</h2>
        <ContactForm />
      </div>
    </div>
  );
}
