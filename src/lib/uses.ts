import { slugify } from "./format";

export type Use = { label: string; slug: string };

/** Convierte el texto «Repostería, Velas» de una categoría en usos con slug para la URL. */
export function parseUses(text: string): Use[] {
  const seen = new Set<string>();
  const out: Use[] = [];
  for (const raw of text.split(",")) {
    const label = raw.trim().slice(0, 40);
    const slug = slugify(label);
    if (label && slug && !seen.has(slug)) {
      seen.add(slug);
      out.push({ label, slug });
    }
  }
  return out;
}

/** Usos distintos de un conjunto de categorías, con la cantidad de categorías de cada uno. */
export function collectUses(cats: { useCase: string }[]): (Use & { count: number })[] {
  const map = new Map<string, Use & { count: number }>();
  for (const c of cats) for (const u of parseUses(c.useCase)) {
    const cur = map.get(u.slug);
    if (cur) cur.count++;
    else map.set(u.slug, { ...u, count: 1 });
  }
  return [...map.values()];
}
