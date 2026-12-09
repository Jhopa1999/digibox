import Link from "next/link";
import { db } from "@/lib/db";
import { PageHead } from "@/components/admin/ui";
import { cop, dieLabel } from "@/lib/format";

export const metadata = { title: "Guías / troqueles" };
export const dynamic = "force-dynamic";

const tone: Record<string, string> = { EXISTENTE: "bg-success-bg text-success", POR_FABRICAR: "bg-warning-bg text-warning", INACTIVA: "bg-paper text-muted ring-1 ring-line" };

export default async function Guias() {
  const dies = await db.die.findMany({ include: { products: { include: { product: true } }, _count: { select: { quoteItems: true } } }, orderBy: { code: "asc" } });
  return (
    <div className="max-w-5xl">
      <PageHead title="Guías / troqueles" action={{ href: "/admin/guias/nueva", label: "Nueva guía" }} />
      <div className="card table-wrap">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="border-b border-line text-xs uppercase tracking-wider text-muted"><tr>{["Código", "Nombre", "Costo", "Estado", "Productos", "Usos"].map((h) => <th key={h} scope="col" className="p-4">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {dies.map((d) => (
              <tr key={d.id} className="hover:bg-mint">
                <td className="p-4 font-medium"><Link href={`/admin/guias/${d.id}`} className="hover:text-jade-dark">{d.code}</Link></td>
                <td className="p-4">{d.name}</td><td className="p-4">{cop(d.cost)}</td>
                <td className="p-4"><span className={`tag ${tone[d.status]}`}>{dieLabel(d.status)}</span></td>
                <td className="p-4 text-muted">{d.products.map((p) => p.product.code).join(", ") || "—"}</td>
                <td className="p-4">{d._count.quoteItems}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
