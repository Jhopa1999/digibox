import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { Card, Notice, PageHead } from "@/components/admin/ui";
import { ImageManager } from "@/components/admin/ImageManager";
import { MaterialForm } from "../MaterialForm";
import { deleteMaterial } from "@/modules/admin/catalog";
import { getSession } from "@/lib/auth";

export const metadata = { title: "Editar material" };
export const dynamic = "force-dynamic";

export default async function Editar({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [material, products, session] = await Promise.all([
    db.material.findUnique({ where: { id }, include: { products: true, images: { include: { asset: true }, orderBy: { sortOrder: "asc" } } } }),
    db.product.findMany({ orderBy: { name: "asc" } }), getSession(),
  ]);
  if (!material) notFound();
  return (
    <div className="max-w-4xl space-y-6">
      <PageHead title={material.name} back={{ href: "/admin/materiales", label: "Materiales" }} />
      <Notice />
      <Card title="Fotografías y texturas"><ImageManager kind="material" ownerId={material.id} images={material.images} /></Card>
      <MaterialForm material={material} products={products} />
      {session?.role === "ADMIN" && <Card title="Zona de riesgo"><form action={deleteMaterial.bind(null, material.id)}><ConfirmButton message="¿Eliminar este material de forma definitiva?" className="btn btn-danger btn-sm">Eliminar material</ConfirmButton></form></Card>}
    </div>
  );
}
