import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { Card, PageHead } from "@/components/admin/ui";
import { customerStatusMeta, dateCO, statusMeta } from "@/lib/format";
import { setCustomerStatus } from "@/modules/admin/customers";

export const metadata = { title: "Cliente" };
export const dynamic = "force-dynamic";

export default async function ClienteDetalle({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await db.customer.findUnique({ where: { id }, include: { addresses: { orderBy: { createdAt: "asc" } }, quotes: { orderBy: { createdAt: "desc" }, take: 20 } } });
  if (!c) notFound();
  const approver = c.approvedById ? await db.user.findUnique({ where: { id: c.approvedById }, select: { name: true } }) : null;
  const m = customerStatusMeta(c.status);
  const dd = (l: string, v: string, span = false) => <div className={span ? "sm:col-span-2" : ""}><dt className="text-muted">{l}</dt><dd className="font-medium">{v || "—"}</dd></div>;
  return (
    <div className="max-w-4xl space-y-6">
      <PageHead title={c.companyName} back={{ href: "/admin/clientes", label: "Clientes" }} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Empresa y contacto">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              {dd("Razón social", c.companyName)}{dd("Nombre comercial", c.tradeName)}{dd("NIT", c.nit)}{dd("Contacto", c.contactName)}
              {dd("Teléfono", c.phone)}{dd("Correo", c.email)}{dd("Registro", dateCO(c.createdAt))}{dd("Último ingreso", c.lastLoginAt ? dateCO(c.lastLoginAt) : "")}
            </dl>
          </Card>
          <Card title="Facturación">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              {dd("Razón social de facturación", c.billingName)}{dd("NIT / DV", c.billingNit ? `${c.billingNit}${c.billingDv ? `-${c.billingDv}` : ""}` : "")}
              {dd("Correo de facturación", c.billingEmail)}{dd("Responsabilidad tributaria", c.taxResponsibility)}
              {dd("Dirección fiscal", [c.billingAddress, c.billingCity, c.billingDept].filter(Boolean).join(", "), true)}
            </dl>
          </Card>
          <Card title="Direcciones de entrega">
            {c.addresses.length === 0 ? <p className="text-sm text-muted">Sin direcciones.</p> : (
              <ul className="space-y-3 text-sm">{c.addresses.map((a) => (
                <li key={a.id} className="rounded-xl border border-line p-3"><p className="font-medium">{a.label}{a.isDefault && " (principal)"}</p>
                  <p className="text-muted">{a.line1}{a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.department}</p><p className="text-muted">{a.contactName} · {a.phone}{a.notes ? ` · ${a.notes}` : ""}</p></li>
              ))}</ul>
            )}
          </Card>
          <Card title="Cotizaciones vinculadas">
            {c.quotes.length === 0 ? <p className="text-sm text-muted">Sin cotizaciones enviadas con sesión iniciada.</p> : (
              <ul className="space-y-2 text-sm">{c.quotes.map((q) => <li key={q.id} className="flex justify-between gap-3"><Link className="underline hover:text-jade-dark" href={`/admin/cotizaciones/${q.id}`}>#{q.number}</Link><span className="text-muted">{dateCO(q.createdAt)} · {statusMeta(q.status).label}</span></li>)}</ul>
            )}
          </Card>
        </div>
        <div>
          <Card title="Estado de la cuenta">
            <p className={`inline-block tag ${m.tone}`}>{m.label}</p>
            {c.statusNote && <p className="mt-3 text-sm"><span className="text-muted">Nota:</span> {c.statusNote}</p>}
            {c.approvedAt && <p className="mt-2 text-xs text-muted">Aprobado {dateCO(c.approvedAt)}{approver ? ` por ${approver.name}` : ""}</p>}
            <form action={setCustomerStatus.bind(null, c.id)} className="mt-4 space-y-3">
              <div><label className="label" htmlFor="note">Nota (la ve el cliente)</label><textarea id="note" name="note" rows={3} className="field" defaultValue={c.statusNote} /></div>
              <div className="flex flex-col gap-2">
                {c.status !== "APROBADO" && <button name="accion" value="aprobar" className="btn btn-primary btn-sm">Aprobar</button>}
                {c.status !== "RECHAZADO" && <button name="accion" value="rechazar" className="btn btn-secondary btn-sm">Rechazar</button>}
                {c.status !== "SUSPENDIDO" && <button name="accion" value="suspender" className="btn btn-danger btn-sm">Suspender</button>}
              </div>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
