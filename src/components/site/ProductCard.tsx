import Link from "next/link";
import { Photo } from "@/components/Photo";
import { cop, num } from "@/lib/format";
import { list } from "@/lib/json";
import { illustrationFor } from "@/lib/illustration";

type P = {
  slug: string; code: string; name: string; shortDesc: string; minOrderQty: number; unit: string; featured: boolean; tags: string;
  category: { name: string };
  images: { asset: { key: string; width: number; height: number; alt: string; blurData: string } }[];
  materials: unknown[];
};

/** `price` solo lo pasa el servidor a clientes APROBADOS; sin él no se muestra nada de precio. */
export function ProductCard({ p, priority = false, price, as: Heading = "h3" }: { p: P; priority?: boolean; as?: "h2" | "h3"; price?: { desde: number } | { cotizar: true } }) {
  const first = p.images[0]?.asset;
  const second = p.images[1]?.asset;
  return (
    <Link href={`/producto/${p.slug}`} className="group block">
      <div className="relative aspect-[4/5] overflow-hidden rounded-[var(--db-radius-lg)] bg-mint">
        {first ? (
          <Photo asset={first} alt={p.name} priority={priority} sizes="(min-width:1024px) 25vw, (min-width:640px) 50vw, 100vw"
            className={`h-full w-full transition duration-700 group-hover:scale-105 ${second ? "group-hover:opacity-0" : ""}`} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/brand/illustrations/${illustrationFor(p.category.name, p.name)}.svg`} alt="" width={160} height={160} loading="lazy" className="mx-auto h-full w-auto max-w-[55%] p-4" />
        )}
        {second && (
          <Photo asset={second} alt="" sizes="(min-width:1024px) 25vw, 50vw"
            className="absolute inset-0 h-full w-full opacity-0 transition duration-700 group-hover:scale-105 group-hover:opacity-100" />
        )}
        {p.featured && <span className="absolute left-3 top-3 tag !bg-graphite !text-white">Destacado</span>}
        <span className="absolute bottom-3 left-3 tag !bg-white !text-graphite shadow-sm">
          Mínimo {num(p.minOrderQty)} {p.unit}
        </span>
      </div>
      <div className="mt-4 flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">{p.category.name} · {p.code}</p>
          <Heading className="mt-1 text-lg font-semibold leading-snug transition-colors group-hover:text-jade">{p.name}</Heading>
          <p className="mt-1 line-clamp-2 text-sm text-muted">{p.shortDesc}</p>
          {price && ("desde" in price
            ? <p className="mt-2 text-sm font-semibold">Desde {cop(price.desde)} c/u <span className="font-normal text-muted">· IVA incluido</span></p>
            : <p className="mt-2 text-sm font-semibold text-muted">Precio a cotizar</p>)}
        </div>
      </div>
      {list(p.tags).length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">{list(p.tags).slice(0, 3).map((t) => <span key={t} className="chip">{t}</span>)}</div>
      )}
    </Link>
  );
}
