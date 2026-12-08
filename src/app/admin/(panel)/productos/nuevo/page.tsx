import { db } from "@/lib/db";
import { Notice, PageHead } from "@/components/admin/ui";
import { ProductForm } from "../ProductForm";

export const metadata = { title: "Nuevo producto" };
export const dynamic = "force-dynamic";

export default async function Nuevo({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const [cats, mats, dies] = await Promise.all([
    db.category.findMany({ orderBy: { sortOrder: "asc" } }), db.material.findMany({ orderBy: { name: "asc" } }), db.die.findMany({ orderBy: { code: "asc" } }),
  ]);
  return (
    <div className="max-w-4xl">
      <PageHead title="Nuevo producto" back={{ href: "/admin/productos", label: "Productos" }} />
      <Notice error={error} />
      <ProductForm cats={cats} mats={mats} dies={dies} />
    </div>
  );
}
