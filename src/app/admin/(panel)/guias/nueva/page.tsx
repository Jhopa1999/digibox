import { db } from "@/lib/db";
import { Notice, PageHead } from "@/components/admin/ui";
import { DieForm } from "../DieForm";

export const metadata = { title: "Nueva guía" };
export const dynamic = "force-dynamic";

export default async function Nueva({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const products = await db.product.findMany({ orderBy: { name: "asc" } });
  return <div className="max-w-4xl"><PageHead title="Nueva guía" back={{ href: "/admin/guias", label: "Guías" }} /><Notice error={error} /><DieForm products={products} /></div>;
}
