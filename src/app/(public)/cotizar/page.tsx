import type { Metadata } from "next";
import { db } from "@/lib/db";
import { QuoteForm } from "./QuoteForm";
import { list } from "@/lib/json";

export const metadata: Metadata = { title: "Solicitar cotización", description: "Cuéntanos qué empaque necesitas, cantidad y material. Te enviamos tu cotización.", alternates: { canonical: "/cotizar" } };

export default async function Cotizar({ searchParams }: { searchParams: Promise<{ producto?: string }> }) {
  const sp = await searchParams;
  const products = await db.product.findMany({
    where: { active: true, category: { active: true } },
    include: { materials: { include: { material: true } }, dies: { include: { die: true } } },
    orderBy: { name: "asc" },
  });
  const data = products.map((p) => ({
    id: p.id, slug: p.slug, name: p.name, code: p.code, min: p.minOrderQty, unit: p.unit, packSize: p.packSize,
    hasDie: p.dies.some((d) => d.die.status === "EXISTENTE"),
    materials: p.materials.filter((m) => m.material.available).map((m) => ({ id: m.materialId, name: m.material.name, gauges: list(m.material.gauges), min: m.minQtyOverride ?? p.minOrderQty })),
  }));
  return (
    <div className="mx-auto max-w-3xl px-5 py-12 lg:px-8">
      <p className="eyebrow">Cotización</p>
      <h1 className="mt-3 text-5xl font-semibold">Solicita tu cotización</h1>
      <p className="mt-4 text-graphite">Respondemos con una propuesta que separa el costo de la guía (si hay que fabricarla) del costo de las unidades. Venta al por mayor.</p>
      <QuoteForm products={data} initialSlug={sp.producto} />
    </div>
  );
}
