import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { Card, Notice, PageHead } from "@/components/admin/ui";
import { ImageManager } from "@/components/admin/ImageManager";
import { DieForm } from "../DieForm";
import { deleteDie } from "@/modules/admin/catalog";
import { getSession } from "@/lib/auth";

export const metadata = { title: "Editar guía" };
export const dynamic = "force-dynamic";

export default async function Editar({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [die, products, session] = await Promise.all([
    db.die.findUnique({ where: { id }, include: { products: true, images: { include: { asset: true }, orderBy: { sortOrder: "asc" } } } }),
    db.product.findMany({ orderBy: { name: "asc" } }), getSession(),
  ]);
  if (!die) notFound();
  return (
    <div className="max-w-4xl space-y-6">
      <PageHead title={`${die.code} · ${die.name}`} back={{ href: "/admin/guias", label: "Guías" }} />
      <Notice />
      <Card title="Fotografías y archivos de referencia"><ImageManager kind="die" ownerId={die.id} images={die.images} /></Card>
      <DieForm die={die} products={products} />
      {session?.role === "ADMIN" && <Card title="Zona de riesgo"><form action={deleteDie.bind(null, die.id)}><ConfirmButton message="¿Eliminar esta guía de forma definitiva?" className="btn btn-danger btn-sm">Eliminar guía</ConfirmButton></form></Card>}
    </div>
  );
}
