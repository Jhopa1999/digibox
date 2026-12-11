import { ilike } from "@/lib/search";
import Link from "next/link";
import { db } from "@/lib/db";
import { Badge, PageHead } from "@/components/admin/ui";
import { Photo } from "@/components/Photo";
import { toggleProduct } from "@/modules/admin/catalog";
import { num } from "@/lib/format";

export const metadata = { title: "Productos" };
export const dynamic = "force-dynamic";

export default async function Productos({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const products = await db.product.findMany({
    where: q ? { OR: [{ name: ilike(q) }, { code: ilike(q) }] } : {},
    include: { category: true, _count: { select: { priceTiers: true } }, images: { include: { asset: true }, orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1 } },
    orderBy: { createdAt: "desc" },
  });
  return (
    <div className="max-w-5xl">
      <PageHead title="Productos" action={{ href: "/admin/productos/nuevo", label: "Nuevo producto" }} />
      <form className="mb-6 flex gap-2"><input name="q" defaultValue={q} placeholder="Buscar por nombre o referencia" className="field max-w-sm" /><button className="btn btn-dark btn-sm">Buscar</button></form>
      <div className="divide-y divide-line card">
        {products.length === 0 && <div className="p-6 text-sm text-muted">{q ? <p>Ningún producto coincide con «{q}».</p> : <p>Aún no hay productos. <Link href="/admin/productos/nuevo" className="font-semibold text-jade underline">Crea el primero</Link>; antes conviene tener categorías y materiales.</p>}</div>}
        {products.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center gap-4 p-4">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-mint"><Photo asset={p.images[0]?.asset} sizes="64px" className="h-full w-full" /></div>
            <div className="min-w-0 flex-1">
              <Link href={`/admin/productos/${p.id}`} className="font-medium hover:text-jade-dark">{p.name}</Link>
              <p className="text-xs text-muted">{p.code} · {p.category.name} · mín. {num(p.minOrderQty)} {p.unit}{p.featured ? " · ★ Destacado" : ""}</p>
            </div>
            <span className={`tag ${p._count.priceTiers > 0 ? "tag-success" : "ring-1 ring-line"}`}>{p._count.priceTiers > 0 ? "Con precios" : "Sin precio"}</span>
            <Badge on={p.active} />
            <form action={toggleProduct.bind(null, p.id)}><button className="btn btn-secondary btn-sm">{p.active ? "Desactivar" : "Activar"}</button></form>
            <Link href={`/admin/productos/${p.id}`} className="btn btn-dark btn-sm">Editar</Link>
          </div>
        ))}
      </div>
    </div>
  );
}
