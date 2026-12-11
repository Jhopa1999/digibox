import Link from "next/link";
import { db } from "@/lib/db";
import { QUOTE_STATUSES, dateCO, statusMeta } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const [counts, products, materials, dies, recent, pendingCustomers] = await Promise.all([
    db.quoteRequest.groupBy({ by: ["status"], _count: true }),
    db.product.count({ where: { active: true } }),
    db.material.count({ where: { available: true } }),
    db.die.count({ where: { status: "EXISTENTE" } }),
    db.quoteRequest.findMany({ orderBy: { createdAt: "desc" }, take: 6, include: { items: true } }),
    db.customer.count({ where: { status: "PENDIENTE" } }),
  ]);
  const c = (s: string) => counts.find((x) => x.status === s)?._count ?? 0;
  return (
    <div className="max-w-5xl">
      <h1 className="text-4xl">Resumen</h1>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[
          ["Cotizaciones nuevas", c("NUEVA"), "/admin/cotizaciones?estado=NUEVA", true],
          ["Clientes por aprobar", pendingCustomers, "/admin/clientes?estado=PENDIENTE", pendingCustomers > 0],
          ["Productos activos", products, "/admin/productos", false],
          ["Materiales disponibles", materials, "/admin/materiales", false],
          ["Guías existentes", dies, "/admin/guias", false],
        ].map(([l, n, h, hot]) => (
          <Link key={String(l)} href={String(h)} className={`card block p-5 transition hover:border-graphite ${hot ? "!border-jade !bg-mint" : ""}`}>
            <p className="text-4xl font-bold">{String(n)}</p><p className="mt-1 text-sm text-muted">{String(l)}</p>
          </Link>
        ))}
      </div>
      <div className="mt-8 flex flex-wrap gap-2">
        {QUOTE_STATUSES.map((s) => <Link key={s.value} href={`/admin/cotizaciones?estado=${s.value}`} className={`tag ${s.tone}`}>{s.label}: {c(s.value)}</Link>)}
      </div>
      <h2 className="mt-10 text-2xl">Últimas solicitudes</h2>
      <div className="mt-4 divide-y divide-line card">
        {recent.length === 0 && <p className="p-5 text-sm text-muted">Sin solicitudes todavía.</p>}
        {recent.map((q) => (
          <Link key={q.id} href={`/admin/cotizaciones/${q.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-mint">
            <div><p className="font-medium">#{q.number} · {q.name}{q.company ? ` · ${q.company}` : ""}</p><p className="text-xs text-muted">{dateCO(q.createdAt)} · {q.items.length} producto(s)</p></div>
            <span className={`tag ${statusMeta(q.status).tone}`}>{statusMeta(q.status).label}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
