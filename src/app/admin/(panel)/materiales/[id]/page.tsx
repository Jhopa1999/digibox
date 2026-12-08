import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { Card, Notice, PageHead } from "@/components/admin/ui";
import { ImageManager } from "@/components/admin/ImageManager";
import { MaterialForm } from "../MaterialForm";
import { deleteMaterial } from "@/modules/admin/catalog";
import { getSession } from "@/lib/auth";

export const metadata = { title: "Editar material" };
export const dynamic = "force-dynamic";

export default async function Editar({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  const { error, ok } = await searchParams;
  const [material, products, session] = await Promise.all([
    db.material.findUnique({ where: { id }, include: { products: true, images: { include: { asset: true }, orderBy: { sortOrder: "asc" } } } }),
    db.product.findMany({ orderBy: { name: "asc" } }), getSession(),
  ]);
  if (!material) notFound();
  return (
    <div className="max-w-4xl space-y-6">
      <PageHead title={material.name} back={{ href: "/admin/materiales", label: "Materiales" }} />
      <Notice error={error} />
      {ok && <p className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">Cambios guardados.</p>}
      <Card title="Fotografías y texturas"><ImageManager kind="material" ownerId={material.id} images={material.images} /></Card>
      <MaterialForm material={material} products={products} />
      {session?.role === "ADMIN" && <Card title="Zona de riesgo"><form action={deleteMaterial.bind(null, material.id)}><button className="btn btn-ghost btn-sm !border-cut !text-cut hover:!bg-cut hover:!text-white">Eliminar material</button></form></Card>}
    </div>
  );
}
