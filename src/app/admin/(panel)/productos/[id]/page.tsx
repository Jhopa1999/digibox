import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import { Card, Notice, PageHead } from "@/components/admin/ui";
import { ImageManager } from "@/components/admin/ImageManager";
import { ProductForm } from "../ProductForm";
import { PriceForm } from "../PriceForm";
import { deleteProduct } from "@/modules/admin/catalog";
import { getSession } from "@/lib/auth";

export const metadata = { title: "Editar producto" };
export const dynamic = "force-dynamic";

export default async function Editar({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  const { error, ok } = await searchParams;
  const [product, cats, mats, dies, session] = await Promise.all([
    db.product.findUnique({ where: { id }, include: { materials: { include: { material: true } }, priceTiers: true, dies: true, images: { include: { asset: true }, orderBy: [{ sortOrder: "asc" }] } } }),
    db.category.findMany({ orderBy: { sortOrder: "asc" } }), db.material.findMany({ orderBy: { name: "asc" } }), db.die.findMany({ orderBy: { code: "asc" } }), getSession(),
  ]);
  if (!product) notFound();
  return (
    <div className="max-w-4xl">
      <PageHead title={product.name} back={{ href: "/admin/productos", label: "Productos" }} />
      <Notice error={error} />
      {ok && <p className="mb-6 alert alert-success text-sm">Cambios guardados. <Link href={`/producto/${product.slug}`} target="_blank" className="underline">Ver en el sitio</Link></p>}
      <div className="space-y-6">
        <Card title="Fotografías" hint="Define la imagen principal, el orden de la galería y reemplaza fotos sin perder su posición."><ImageManager kind="product" ownerId={product.id} images={product.images} /></Card>
        <ProductForm product={product} cats={cats} mats={mats} dies={dies} />
        <PriceForm
          product={product}
          materials={product.materials.map((m) => ({ id: m.materialId, name: m.material.name, gauges: m.material.gauges, minQtyOverride: m.minQtyOverride }))}
          tiers={product.priceTiers}
        />
        {session?.role === "ADMIN" && (
          <Card title="Zona de riesgo" hint="Eliminar es definitivo. Si solo quieres ocultarlo, usa «Desactivar» en el listado.">
            <form action={deleteProduct.bind(null, product.id)}><button className="btn btn-danger btn-sm">Eliminar producto</button></form>
          </Card>
        )}
      </div>
    </div>
  );
}
