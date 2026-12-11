import Link from "next/link";
import { db } from "@/lib/db";
import { ilike } from "@/lib/search";
import { PageHead } from "@/components/admin/ui";
import { CUSTOMER_STATUSES, customerStatusMeta, dateCO } from "@/lib/format";

export const metadata = { title: "Clientes" };
export const dynamic = "force-dynamic";

export default async function Clientes({ searchParams }: { searchParams: Promise<{ estado?: string; q?: string }> }) {
  const { estado, q } = await searchParams;
  const rows = await db.customer.findMany({
    where: {
      ...(estado ? { status: estado } : {}),
      ...(q ? { OR: [{ companyName: ilike(q) }, { tradeName: ilike(q) }, { email: ilike(q) }, { nit: ilike(q) }, { contactName: ilike(q) }] } : {}),
    },
    orderBy: { createdAt: "desc" }, take: 200,
  });
  return (
    <div className="max-w-5xl">
      <PageHead title="Clientes" />
      <div className="mb-4 flex flex-wrap gap-2">
        <Link href="/admin/clientes" className="chip" aria-current={!estado ? "true" : undefined}>Todos</Link>
        {CUSTOMER_STATUSES.map((s) => <Link key={s.value} href={`/admin/clientes?estado=${s.value}`} className="chip" aria-current={estado === s.value ? "true" : undefined}>{s.label}</Link>)}
      </div>
      <form className="mb-6 flex gap-2">
        {estado && <input type="hidden" name="estado" value={estado} />}
        <label className="sr-only" htmlFor="q">Buscar clientes</label>
        <input id="q" name="q" defaultValue={q} placeholder="Buscar por razón social, NIT, correo o contacto" className="field max-w-sm" />
        <button className="btn btn-dark btn-sm">Buscar</button>
      </form>
      <div className="divide-y divide-line card">
        {rows.length === 0 && <p className="p-6 text-sm text-muted">No hay clientes.</p>}
        {rows.map((c) => (
          <Link key={c.id} href={`/admin/clientes/${c.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-mint">
            <div className="min-w-0"><p className="font-medium">{c.companyName} · NIT {c.nit}</p><p className="truncate text-xs text-muted">{c.contactName} · {c.email} · registrado {dateCO(c.createdAt)}</p></div>
            <span className={`tag ${customerStatusMeta(c.status).tone}`}>{customerStatusMeta(c.status).label}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
