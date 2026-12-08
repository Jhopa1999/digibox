import Link from "next/link";
import { db } from "@/lib/db";
import { QUOTE_STATUSES, dateCO, statusMeta } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const [counts, products, materials, dies, recent] = await Promise.all([
    db.quoteRequest.groupBy({ by: ["status"], _count: true }),
    db.product.count({ where: { active: true } }),
    db.material.count({ where: { available: true } }),
    db.die.count({ where: { status: "EXISTENTE" } }),
    db.quoteRequest.findMany({ orderBy: { createdAt: "desc" }, take: 6, include: { items: true } }),
  ]);
  const c = (s: string) => counts.find((x) => x.status === s)?._count ?? 0;
  return (
    <div className="max-w-5xl">
      <h1 className="text-4xl font-semibold">Resumen</h1>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Cotizaciones nuevas", c("NUEVA"), "/admin/cotizaciones?estado=NUEVA", true],
          ["Productos activos", products, "/admin/productos", false],
          ["Materiales disponibles", materials, "/admin/materiales", false],
          ["Guías existentes", dies, "/admin/guias", false],
        ].map(([l, n, h, hot]) => (
          <Link key={String(l)} href={String(h)} className={`rounded-2xl border p-5 transition hover:-translate-y-0.5 ${hot ? "border-cut bg-cut/5" : "border-line bg-white"}`}>
            <p className="font-display text-4xl font-semibold">{String(n)}</p><p className="mt-1 text-sm text-graphite">{String(l)}</p>
          </Link>
        ))}
      </div>
      <div className="mt-8 flex flex-wrap gap-2">
        {QUOTE_STATUSES.map((s) => <Link key={s.value} href={`/admin/cotizaciones?estado=${s.value}`} className={`rounded-full px-3 py-1 text-xs font-semibold ${s.tone}`}>{s.label}: {c(s.value)}</Link>)}
      </div>
      <h2 className="mt-10 text-2xl font-semibold">Últimas solicitudes</h2>
      <div className="mt-4 divide-y divide-line rounded-2xl border border-line bg-white">
        {recent.length === 0 && <p className="p-5 text-sm text-graphite">Sin solicitudes todavía.</p>}
        {recent.map((q) => (
          <Link key={q.id} href={`/admin/cotizaciones/${q.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-paper">
            <div><p className="font-medium">#{q.number} · {q.name}{q.company ? ` · ${q.company}` : ""}</p><p className="text-xs text-graphite">{dateCO(q.createdAt)} · {q.items.length} producto(s)</p></div>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusMeta(q.status).tone}`}>{statusMeta(q.status).label}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
