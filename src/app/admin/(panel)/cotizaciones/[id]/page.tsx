import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import Link from "next/link";
import { Card, PageHead } from "@/components/admin/ui";
import { QUOTE_STATUSES, cop, dateCO, statusMeta } from "@/lib/format";
import { addNote, assignDie, changeStatus } from "@/modules/admin/quotes";
import { ConvertForm, LinkCustomerForm } from "./forms";

export const metadata = { title: "Cotización" };
export const dynamic = "force-dynamic";

export default async function Detalle({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [q, dies, approved] = await Promise.all([
    db.quoteRequest.findUnique({
      where: { id },
      include: { orders: { select: { id: true, number: true }, orderBy: { createdAt: "asc" }, take: 1 }, customer: { include: { addresses: { orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] } } }, items: { include: { material: true, die: true, product: true } }, attachments: true, notes: { include: { user: true }, orderBy: { createdAt: "desc" } }, history: { orderBy: { createdAt: "asc" } } },
    }),
    db.die.findMany({ orderBy: { code: "asc" } }),
    db.customer.findMany({ where: { status: "APROBADO" }, orderBy: { companyName: "asc" }, select: { id: true, companyName: true, email: true } }),
  ]);
  if (!q) notFound();
  const phone = q.phone.replace(/\D/g, "");
  return (
    <div className="max-w-4xl space-y-6">
      <PageHead title={`Solicitud #${q.number}`} back={{ href: "/admin/cotizaciones", label: "Cotizaciones" }} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Card title="Cliente">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-muted">Nombre</dt><dd className="font-medium">{q.name}</dd></div>
              <div><dt className="text-muted">Empresa</dt><dd className="font-medium">{q.company || "—"}</dd></div>
              <div><dt className="text-muted">Teléfono</dt><dd className="font-medium"><a className="hover:text-jade-dark" href={`tel:${q.phone}`}>{q.phone}</a> · <a className="text-success underline" target="_blank" rel="noopener" href={`https://wa.me/${phone.length === 10 ? "57" + phone : phone}?text=${encodeURIComponent(`Hola ${q.name}, te escribimos de DIGIBOX sobre tu solicitud #${q.number}.`)}`}>WhatsApp</a></dd></div>
              <div><dt className="text-muted">Correo</dt><dd className="font-medium"><a className="hover:text-jade-dark" href={`mailto:${q.email}`}>{q.email}</a></dd></div>
              <div className="sm:col-span-2"><dt className="text-muted">Recibida</dt><dd className="font-medium">{dateCO(q.createdAt)}</dd></div>
              {q.comments && <div className="sm:col-span-2"><dt className="text-muted">Comentarios</dt><dd className="whitespace-pre-line">{q.comments}</dd></div>}
            </dl>
          </Card>

          <Card title="Productos solicitados">
            {q.items.length === 0 && <p className="text-sm text-muted">Sin productos (consulta general).</p>}
            <div className="space-y-4">
              {q.items.map((it) => (
                <div key={it.id} className="rounded-xl border border-line p-4 text-sm">
                  <p className="font-medium">{it.productName}</p>
                  <p className="mt-1 text-muted">Cantidad: <strong className="text-graphite">{it.quantity.toLocaleString("es-CO")}</strong> · Material: {it.material?.name ?? "Por definir"}</p>
                  {it.customSize && <p className="mt-1 text-muted">Medidas / modificaciones: {it.customSize}</p>}
                  <form key={`${it.dieId}-${it.needsNewDie}`} action={assignDie.bind(null, it.id, q.id)} className="mt-3 flex flex-wrap items-center gap-2 border-t border-dashed border-line pt-3">
                    <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="needsNewDie" defaultChecked={it.needsNewDie} className="accent-jade" /> Requiere guía nueva</label>
                    <select name="dieId" aria-label={`Guía para ${it.productName}`} defaultValue={it.dieId ?? ""} className="field !w-auto !max-w-full !py-1.5 !text-xs"><option value="">Sin guía asignada</option>{dies.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}</select>
                    <button className="btn btn-secondary btn-sm">Guardar guía</button>
                    {it.die && <span className="text-xs text-muted">{it.die.status === "EXISTENTE" ? "Guía existente, sin cobro de troquel" : `Costo de guía: ${cop(it.die.cost)}`}</span>}
                    {it.needsNewDie && !it.die && <span className="text-xs text-warning">Cotizar fabricación de guía nueva</span>}
                  </form>
                </div>
              ))}
            </div>
          </Card>

          {q.status === "APROBADA" && (
            <Card title="Convertir en pedido">
              {q.orders[0] ? (
                <p className="text-sm">Esta cotización ya generó el pedido <Link className="font-semibold underline hover:text-jade-dark" href={`/admin/pedidos/${q.orders[0].id}`}>{q.orders[0].number}</Link>.</p>
              ) : !q.customer ? (
                <LinkCustomerForm quoteId={q.id} customers={approved.map((c) => ({ id: c.id, name: `${c.companyName} (${c.email})` }))} />
              ) : q.customer.status !== "APROBADO" ? (
                <p className="text-sm text-warning">El cliente vinculado ({q.customer.companyName}) no está aprobado, así que no se puede crear el pedido.</p>
              ) : q.items.some((it) => !it.product || !it.material) ? (
                <p className="text-sm text-warning">Todas las líneas deben tener producto y material del catálogo para convertir la cotización.</p>
              ) : (
                <>
                  <p className="mb-3 text-sm">Cliente: <strong>{q.customer.companyName}</strong></p>
                  <ConvertForm
                    quoteId={q.id}
                    lines={q.items.map((it) => ({ id: it.id, name: it.productName || it.product?.name || "", material: it.material?.name ?? "", quantity: it.quantity, notes: it.customSize }))}
                    addresses={q.customer.addresses.map((a) => ({ id: a.id, label: a.label, city: a.city, line1: a.line1 }))}
                  />
                </>
              )}
            </Card>
          )}

          <Card title="Archivos adjuntos">
            {q.attachments.length === 0 ? <p className="text-sm text-muted">Sin archivos.</p> : (
              <ul className="space-y-2 text-sm">{q.attachments.map((a) => <li key={a.id}><a href={`/admin/archivos/${a.path}`} target="_blank" className="underline hover:text-jade-dark">{a.fileName}</a> <span className="text-muted">({Math.ceil(a.size / 1024)} KB)</span></li>)}</ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Estado">
            <p className={`inline-block tag ${statusMeta(q.status).tone}`}>{statusMeta(q.status).label}</p>
            <form key={q.status} action={changeStatus.bind(null, q.id)} className="mt-4 space-y-2">
              <select name="status" aria-label="Nuevo estado de la cotización" defaultValue={q.status} className="field">{QUOTE_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
              <button className="btn btn-dark btn-sm w-full">Cambiar estado</button>
            </form>
            <ul className="mt-4 space-y-1 border-t border-line pt-3 text-xs text-muted">{q.history.map((h) => <li key={h.id}>{dateCO(h.createdAt)} · {statusMeta(h.status).label}</li>)}</ul>
          </Card>
          <Card title="Notas internas">
            <form action={addNote.bind(null, q.id)} className="space-y-2"><textarea name="body" rows={3} required className="field" placeholder="Solo visible para el equipo" /><button className="btn btn-secondary btn-sm">Agregar nota</button></form>
            <ul className="mt-4 space-y-3 text-sm">{q.notes.map((n) => <li key={n.id} className="rounded-xl bg-paper p-3"><p className="whitespace-pre-line">{n.body}</p><p className="mt-1 text-xs text-muted">{n.user?.name ?? "Sistema"} · {dateCO(n.createdAt)}</p></li>)}</ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
