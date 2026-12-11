import { db } from "@/lib/db";
import { Notice, PageHead } from "@/components/admin/ui";
import { MaterialForm } from "../MaterialForm";

export const metadata = { title: "Nuevo material" };
export const dynamic = "force-dynamic";

export default async function Nuevo() {
  const products = await db.product.findMany({ orderBy: { name: "asc" } });
  return <div className="max-w-4xl"><PageHead title="Nuevo material" back={{ href: "/admin/materiales", label: "Materiales" }} /><Notice /><MaterialForm products={products} /></div>;
}
