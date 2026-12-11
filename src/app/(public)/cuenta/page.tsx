import type { Metadata } from "next";
import { requireCustomer } from "@/lib/customer-auth";
import { AccountNav } from "./nav";

export const metadata: Metadata = { title: "Mi cuenta" };

const BANNER: Record<string, { cls: string; title: string; body: string }> = {
  PENDIENTE: { cls: "alert-warning", title: "Tu cuenta está en revisión", body: "DIGIBOX está validando los datos de tu empresa. Cuando la aprobemos te avisaremos por correo y podrás ver precios y comprar." },
  APROBADO: { cls: "alert-success", title: "Tu cuenta está aprobada", body: "Ya eres cliente DIGIBOX. Completa tus datos de facturación y direcciones de entrega para agilizar tus pedidos." },
  RECHAZADO: { cls: "alert-error", title: "No pudimos aprobar tu cuenta", body: "Revisa la nota del equipo y escríbenos desde la página de contacto si quieres que volvamos a evaluarla." },
  SUSPENDIDO: { cls: "alert-error", title: "Tu cuenta está suspendida", body: "Escríbenos desde la página de contacto para resolverlo." },
};

export default async function Cuenta() {
  const c = await requireCustomer();
  const b = BANNER[c.status] ?? BANNER.PENDIENTE;
  return (
    <>
      <AccountNav current="/cuenta" />
      <h1 className="text-4xl">Hola, {c.contactName}</h1>
      <div role="status" className={`alert ${b.cls} mt-6`}>
        <h2 className="font-sans text-lg">{b.title}</h2>
        <p className="mt-1 text-sm">{b.body}</p>
        {c.statusNote && c.status !== "APROBADO" && <p className="mt-2 text-sm"><strong>Nota del equipo:</strong> {c.statusNote}</p>}
      </div>
      <dl className="mt-8 grid gap-4 text-sm sm:grid-cols-2">
        <div><dt className="text-muted">Razón social</dt><dd className="font-medium">{c.companyName}</dd></div>
        <div><dt className="text-muted">NIT</dt><dd className="font-medium">{c.nit}</dd></div>
        <div><dt className="text-muted">Correo</dt><dd className="font-medium">{c.email}</dd></div>
        <div><dt className="text-muted">Teléfono</dt><dd className="font-medium">{c.phone}</dd></div>
      </dl>
    </>
  );
}
