import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, cats] = await Promise.all([
    db.product.findMany({ where: { active: true, category: { active: true } }, select: { slug: true, updatedAt: true } }),
    db.category.findMany({ where: { active: true }, select: { slug: true } }),
  ]);
  const base = ["", "/catalogo", "/materiales", "/como-trabajamos", "/contacto", "/cotizar"].map((p) => ({ url: `${SITE.url}${p}` }));
  return [
    ...base,
    ...cats.map((c) => ({ url: `${SITE.url}/catalogo?categoria=${c.slug}` })),
    ...products.map((p) => ({ url: `${SITE.url}/producto/${p.slug}`, lastModified: p.updatedAt })),
  ];
}
