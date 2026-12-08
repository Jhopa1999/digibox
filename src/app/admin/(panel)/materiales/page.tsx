import Link from "next/link";
import { db } from "@/lib/db";
import { Badge, PageHead } from "@/components/admin/ui";
import { Photo } from "@/components/Photo";
import { list } from "@/lib/json";

export const metadata = { title: "Materiales" };
export const dynamic = "force-dynamic";

export default async function Materiales() {
  const mats = await db.material.findMany({ include: { images: { include: { asset: true }, orderBy: { sortOrder: "asc" }, take: 1 }, _count: { select: { products: true } } }, orderBy: [{ kind: "asc" }, { name: "asc" }] });
  return (
    <div className="max-w-5xl">
      <PageHead title="Materiales" action={{ href: "/admin/materiales/nuevo", label: "Nuevo material" }} />
      <div className="divide-y divide-line rounded-2xl border border-line bg-white">
        {mats.map((m) => (
          <Link key={m.id} href={`/admin/materiales/${m.id}`} className="flex flex-wrap items-center gap-4 p-4 hover:bg-paper">
            <div className="h-14 w-14 overflow-hidden rounded-xl bg-paper-2"><Photo asset={m.images[0]?.asset} sizes="56px" className="h-full w-full" /></div>
            <div className="flex-1"><p className="font-medium">{m.name}</p><p className="text-xs text-graphite">{m.code} · {m.kind} · {list(m.gauges).join(", ")} · {m._count.products} producto(s)</p></div>
            <Badge on={m.available} yes="Disponible" no="No disponible" />
          </Link>
        ))}
      </div>
    </div>
  );
}
