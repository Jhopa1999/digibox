import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { Card, PageHead } from "@/components/admin/ui";
import { QUOTE_STATUSES, cop, dateCO, statusMeta } from "@/lib/format";
import { addNote, assignDie, changeStatus } from "@/modules/admin/quotes";

export const metadata = { title: "Cotización" };
export const dynamic = "force-dynamic";

export default async function Detalle({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [q, dies] = await Promise.all([
    db.quoteRequest.findUnique({
      where: { id },
      include: { items: { include: { material: true, die: true, product: true } }, attachments: true, notes: { include: { user: true }, orderBy: { createdAt: "desc" } }, history: { orderBy: { createdAt: "asc" } } },
    }),
    db.die.findMany({ orderBy: { code: "asc" } }),
  ]);
  if (!q) notFound();
  const phone = q.phone.replace(/\D/g, "");
  return (
    <div className="max-w-4xl space-y-6">
      <PageHead title={`Solicitud #${q.number}`} back={{ href: "/admin/cotizaciones", label: "Cotizaciones" }} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Cliente">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-graphite">Nombre</dt><dd className="font-medium">{q.name}</dd></div>
              <div><dt className="text-graphite">Empresa</dt><dd className="font-medium">{q.company || "—"}</dd></div>
              <div><dt className="text-graphite">Teléfono</dt><dd className="font-medium"><a className="hover:text-cut" href={`tel:${q.phone}`}>{q.phone}</a> · <a className="text-emerald-700 underline" target="_blank" rel="noopener" href={`https://wa.me/${phone.length === 10 ? "57" + phone : phone}?text=${encodeURIComponent(`Hola ${q.name}, te escribimos de DIGIBOX sobre tu solicitud #${q.number}.`)}`}>WhatsApp</a></dd></div>
              <div><dt className="text-graphite">Correo</dt><dd className="font-medium"><a className="hover:text-cut" href={`mailto:${q.email}`}>{q.email}</a></dd></div>
              <div className="sm:col-span-2"><dt className="text-graphite">Recibida</dt><dd className="font-medium">{dateCO(q.createdAt)}</dd></div>
              {q.comments && <div className="sm:col-span-2"><dt className="text-graphite">Comentarios</dt><dd className="whitespace-pre-line">{q.comments}</dd></div>}
            </dl>
          </Card>

          <Card title="Productos solicitados">
            {q.items.length === 0 && <p className="text-sm text-graphite">Sin productos (consulta general).</p>}
            <div className="space-y-4">
              {q.items.map((it) => (
                <div key={it.id} className="rounded-xl border border-line p-4 text-sm">
                  <p className="font-medium">{it.productName}</p>
                  <p className="mt-1 text-graphite">Cantidad: <strong className="text-ink">{it.quantity.toLocaleString("es-CO")}</strong> · Material: {it.material?.name ?? "Por definir"}</p>
                  {it.customSize && <p className="mt-1 text-graphite">Medidas / modificaciones: {it.customSize}</p>}
                  <form key={`${it.dieId}-${it.needsNewDie}`} action={assignDie.bind(null, it.id, q.id)} className="mt-3 flex flex-wrap items-center gap-2 border-t border-dashed border-line pt-3">
                    <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="needsNewDie" defaultChecked={it.needsNewDie} className="accent-[#e2461f]" /> Requiere guía nueva</label>
                    <select name="dieId" defaultValue={it.dieId ?? ""} className="field !w-auto !py-1.5 !text-xs"><option value="">Sin guía asignada</option>{dies.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}</select>
                    <button className="btn btn-ghost btn-sm">Guardar guía</button>
                    {it.die && <span className="text-xs text-graphite">{it.die.status === "EXISTENTE" ? "Guía existente, sin cobro de troquel" : `Costo de guía: ${cop(it.die.cost)}`}</span>}
                    {it.needsNewDie && !it.die && <span className="text-xs text-amber-700">Cotizar fabricación de guía nueva</span>}
                  </form>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Archivos adjuntos">
            {q.attachments.length === 0 ? <p className="text-sm text-graphite">Sin archivos.</p> : (
              <ul className="space-y-2 text-sm">{q.attachments.map((a) => <li key={a.id}><a href={`/admin/archivos/${a.path}`} target="_blank" className="underline hover:text-cut">{a.fileName}</a> <span className="text-graphite">({Math.ceil(a.size / 1024)} KB)</span></li>)}</ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Estado">
            <p className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${statusMeta(q.status).tone}`}>{statusMeta(q.status).label}</p>
            <form key={q.status} action={changeStatus.bind(null, q.id)} className="mt-4 space-y-2">
              <select name="status" defaultValue={q.status} className="field">{QUOTE_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
              <button className="btn btn-dark btn-sm w-full">Cambiar estado</button>
            </form>
            <ul className="mt-4 space-y-1 border-t border-line pt-3 text-xs text-graphite">{q.history.map((h) => <li key={h.id}>{dateCO(h.createdAt)} · {statusMeta(h.status).label}</li>)}</ul>
          </Card>
          <Card title="Notas internas">
            <form action={addNote.bind(null, q.id)} className="space-y-2"><textarea name="body" rows={3} required className="field" placeholder="Solo visible para el equipo" /><button className="btn btn-ghost btn-sm">Agregar nota</button></form>
            <ul className="mt-4 space-y-3 text-sm">{q.notes.map((n) => <li key={n.id} className="rounded-xl bg-paper p-3"><p className="whitespace-pre-line">{n.body}</p><p className="mt-1 text-xs text-graphite">{n.user?.name ?? "Sistema"} · {dateCO(n.createdAt)}</p></li>)}</ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
