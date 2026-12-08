import { ilike } from "@/lib/search";
import Link from "next/link";
import { db } from "@/lib/db";
import { PageHead } from "@/components/admin/ui";
import { QUOTE_STATUSES, dateCO, statusMeta } from "@/lib/format";

export const metadata = { title: "Cotizaciones" };
export const dynamic = "force-dynamic";

export default async function Cotizaciones({ searchParams }: { searchParams: Promise<{ estado?: string; q?: string }> }) {
  const { estado, q } = await searchParams;
  const quotes = await db.quoteRequest.findMany({
    where: {
      ...(estado ? { status: estado } : {}),
      ...(q ? { OR: [{ name: ilike(q) }, { company: ilike(q) }, { email: ilike(q) }, ...(Number(q) ? [{ number: Number(q) }] : [])] } : {}),
    },
    include: { items: true, attachments: true }, orderBy: { createdAt: "desc" }, take: 200,
  });
  return (
    <div className="max-w-5xl">
      <PageHead title="Cotizaciones" />
      <div className="mb-4 flex flex-wrap gap-2">
        <Link href="/admin/cotizaciones" className={`chip ${!estado ? "!border-ink !bg-ink !text-paper" : ""}`}>Todas</Link>
        {QUOTE_STATUSES.map((s) => <Link key={s.value} href={`/admin/cotizaciones?estado=${s.value}`} className={`chip ${estado === s.value ? "!border-ink !bg-ink !text-paper" : ""}`}>{s.label}</Link>)}
      </div>
      <form className="mb-6 flex gap-2">{estado && <input type="hidden" name="estado" value={estado} />}<input name="q" defaultValue={q} placeholder="Buscar por cliente, empresa, correo o número" className="field max-w-sm" /><button className="btn btn-dark btn-sm">Buscar</button></form>
      <div className="divide-y divide-line rounded-2xl border border-line bg-white">
        {quotes.length === 0 && <p className="p-6 text-sm text-graphite">No hay solicitudes.</p>}
        {quotes.map((x) => (
          <Link key={x.id} href={`/admin/cotizaciones/${x.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-paper">
            <div className="min-w-0"><p className="font-medium">#{x.number} · {x.name}{x.company ? ` · ${x.company}` : ""}</p>
              <p className="truncate text-xs text-graphite">{dateCO(x.createdAt)} · {x.items.length ? x.items.map((i) => `${i.productName} ×${i.quantity.toLocaleString("es-CO")}`).join("; ") : "Consulta de contacto"}{x.attachments.length ? ` · ${x.attachments.length} adjunto(s)` : ""}</p></div>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusMeta(x.status).tone}`}>{statusMeta(x.status).label}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
