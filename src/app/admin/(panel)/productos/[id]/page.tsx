import { ConfirmButton } from "@/components/admin/ConfirmButton";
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

export default async function Editar({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [product, cats, mats, dies, session] = await Promise.all([
    db.product.findUnique({ where: { id }, include: { materials: { include: { material: true } }, priceTiers: true, dies: true, images: { include: { asset: true }, orderBy: [{ sortOrder: "asc" }] } } }),
    db.category.findMany({ orderBy: { sortOrder: "asc" } }), db.material.findMany({ orderBy: { name: "asc" } }), db.die.findMany({ orderBy: { code: "asc" } }), getSession(),
  ]);
  if (!product) notFound();
  return (
    <div className="max-w-4xl">
      <PageHead title={product.name} back={{ href: "/admin/productos", label: "Productos" }} />
      <Notice />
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
            <form action={deleteProduct.bind(null, product.id)}><ConfirmButton message="¿Eliminar este producto de forma definitiva?" className="btn btn-danger btn-sm">Eliminar producto</ConfirmButton></form>
          </Card>
        )}
      </div>
    </div>
  );
}
