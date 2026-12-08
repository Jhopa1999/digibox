import Link from "next/link";
import { Photo } from "@/components/Photo";
import { num } from "@/lib/format";
import { list } from "@/lib/json";

type P = {
  slug: string; code: string; name: string; shortDesc: string; minOrderQty: number; unit: string; featured: boolean; tags: string;
  category: { name: string };
  images: { asset: { key: string; width: number; height: number; alt: string; blurData: string } }[];
  materials: unknown[];
};

export function ProductCard({ p, priority = false }: { p: P; priority?: boolean }) {
  const first = p.images[0]?.asset;
  const second = p.images[1]?.asset;
  return (
    <Link href={`/producto/${p.slug}`} className="group block">
      <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-paper-2">
        <Photo asset={first} alt={p.name} priority={priority} sizes="(min-width:1024px) 25vw, (min-width:640px) 50vw, 100vw"
          className={`h-full w-full transition duration-700 group-hover:scale-105 ${second ? "group-hover:opacity-0" : ""}`} />
        {second && (
          <Photo asset={second} alt="" sizes="(min-width:1024px) 25vw, 50vw"
            className="absolute inset-0 h-full w-full opacity-0 transition duration-700 group-hover:scale-105 group-hover:opacity-100" />
        )}
        {p.featured && <span className="absolute left-3 top-3 rounded-full bg-ink px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-paper">Destacado</span>}
        <span className="absolute bottom-3 left-3 rounded-full bg-paper/95 px-3 py-1 text-xs font-medium shadow-sm">
          Mínimo {num(p.minOrderQty)} {p.unit}
        </span>
      </div>
      <div className="mt-4 flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-graphite">{p.category.name} · {p.code}</p>
          <h3 className="mt-1 text-lg font-medium leading-snug transition-colors group-hover:text-cut">{p.name}</h3>
          <p className="mt-1 line-clamp-2 text-sm text-graphite">{p.shortDesc}</p>
        </div>
      </div>
      {list(p.tags).length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">{list(p.tags).slice(0, 3).map((t) => <span key={t} className="chip">{t}</span>)}</div>
      )}
    </Link>
  );
}
