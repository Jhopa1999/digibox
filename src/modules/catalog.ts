import { ilike } from "@/lib/search";
import { db } from "@/lib/db";

export const productCardInclude = {
  category: true,
  images: { include: { asset: true }, orderBy: [{ isPrimary: "desc" as const }, { sortOrder: "asc" as const }] },
  materials: { include: { material: true } },
};

export async function listCategories(onlyActive = true) {
  return db.category.findMany({
    where: onlyActive ? { active: true } : {},
    include: { image: true, _count: { select: { products: { where: { active: true } } } } },
    orderBy: { sortOrder: "asc" },
  });
}

export async function searchProducts(opts: { q?: string; category?: string; categories?: string[]; material?: string; featured?: boolean; take?: number }) {
  const q = opts.q?.trim();
  return db.product.findMany({
    where: {
      active: true,
      category: { active: true, ...(opts.category ? { slug: opts.category } : opts.categories ? { slug: { in: opts.categories } } : {}) },
      ...(opts.featured ? { featured: true } : {}),
      ...(opts.material ? { materials: { some: { material: { slug: opts.material } } } } : {}),
      ...(q ? { OR: [{ name: ilike(q) }, { code: ilike(q) }, { shortDesc: ilike(q) }, { tags: ilike(q) }] } : {}),
    },
    include: productCardInclude,
    orderBy: [{ featured: "desc" }, { name: "asc" }],
    take: opts.take,
  });
}

export async function getProductBySlug(slug: string) {
  return db.product.findFirst({
    where: { slug, active: true, category: { active: true } },
    include: {
      category: true,
      images: { include: { asset: true }, orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
      materials: { include: { material: { include: { images: { include: { asset: true }, orderBy: { sortOrder: "asc" } } } } } },
    },
  });
}

export async function listMaterials(all = false) {
  return db.material.findMany({
    where: all ? {} : { available: true },
    include: {
      images: { include: { asset: true }, orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
      products: { where: { product: { active: true } }, include: { product: true } },
    },
    orderBy: [{ kind: "asc" }, { name: "asc" }],
  });
}
