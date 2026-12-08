import Link from "next/link";
import { db } from "@/lib/db";
import { PageHead } from "@/components/admin/ui";
import { cop, dieLabel } from "@/lib/format";

export const metadata = { title: "Guías / troqueles" };
export const dynamic = "force-dynamic";

const tone: Record<string, string> = { EXISTENTE: "bg-emerald-100 text-emerald-800", POR_FABRICAR: "bg-amber-100 text-amber-800", INACTIVA: "bg-stone-200 text-stone-600" };

export default async function Guias() {
  const dies = await db.die.findMany({ include: { products: { include: { product: true } }, _count: { select: { quoteItems: true } } }, orderBy: { code: "asc" } });
  return (
    <div className="max-w-5xl">
      <PageHead title="Guías / troqueles" action={{ href: "/admin/guias/nueva", label: "Nueva guía" }} />
      <div className="overflow-x-auto rounded-2xl border border-line bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-xs uppercase tracking-wider text-graphite"><tr><th className="p-4">Código</th><th>Nombre</th><th>Costo</th><th>Estado</th><th>Productos</th><th>Usos</th></tr></thead>
          <tbody className="divide-y divide-line">
            {dies.map((d) => (
              <tr key={d.id} className="hover:bg-paper">
                <td className="p-4 font-medium"><Link href={`/admin/guias/${d.id}`} className="hover:text-cut">{d.code}</Link></td>
                <td>{d.name}</td><td>{cop(d.cost)}</td>
                <td><span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone[d.status]}`}>{dieLabel(d.status)}</span></td>
                <td className="text-graphite">{d.products.map((p) => p.product.code).join(", ") || "—"}</td>
                <td>{d._count.quoteItems}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
