import type { Metadata } from "next";
import Link from "next/link";
import { ProductCard } from "@/components/site/ProductCard";
import { listCategories, listMaterials, searchProducts } from "@/modules/catalog";

export const metadata: Metadata = {
  title: "Catálogo de empaques troquelados",
  description: "Cajas, sobres, bolsas y empaques troquelados al por mayor. Filtra por categoría y material.",
  alternates: { canonical: "/catalogo" },
};

type SP = { q?: string; categoria?: string; material?: string };

export default async function Catalogo({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const [cats, mats, products] = await Promise.all([
    listCategories(),
    listMaterials(),
    searchProducts({ q: sp.q, category: sp.categoria, material: sp.material }),
  ]);
  const href = (patch: Partial<SP>) => {
    const p = new URLSearchParams();
    const m = { ...sp, ...patch };
    Object.entries(m).forEach(([k, v]) => v && p.set(k, v));
    const s = p.toString();
    return `/catalogo${s ? `?${s}` : ""}`;
  };
  const activeCat = cats.find((c) => c.slug === sp.categoria);

  return (
    <div className="mx-auto max-w-7xl px-5 py-12 lg:px-8">
      <p className="eyebrow">Catálogo</p>
      <h1 className="mt-3 text-5xl font-semibold">{activeCat ? activeCat.name : "Todos los productos"}</h1>
      <p className="mt-4 max-w-2xl text-graphite">
        {activeCat?.description || "Fabricación al por mayor. Cada referencia indica su cantidad mínima de pedido y los materiales disponibles."}
      </p>

      <form className="mt-8 flex flex-col gap-3 sm:flex-row" action="/catalogo">
        {sp.categoria && <input type="hidden" name="categoria" value={sp.categoria} />}
        {sp.material && <input type="hidden" name="material" value={sp.material} />}
        <input name="q" defaultValue={sp.q} placeholder="Buscar por nombre o referencia…" className="field sm:max-w-md" aria-label="Buscar" />
        <button className="btn btn-dark">Buscar</button>
        {(sp.q || sp.categoria || sp.material) && <Link href="/catalogo" className="btn btn-ghost">Limpiar</Link>}
      </form>

      <div className="mt-8 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-xs font-semibold uppercase tracking-wider text-graphite">Categoría</span>
          <Link href={href({ categoria: undefined })} className={`chip ${!sp.categoria ? "!border-ink !bg-ink !text-paper" : "hover:border-ink"}`}>Todas</Link>
          {cats.map((c) => (
            <Link key={c.id} href={href({ categoria: c.slug })} className={`chip ${sp.categoria === c.slug ? "!border-ink !bg-ink !text-paper" : "hover:border-ink"}`}>{c.name}</Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-xs font-semibold uppercase tracking-wider text-graphite">Material</span>
          <Link href={href({ material: undefined })} className={`chip ${!sp.material ? "!border-ink !bg-ink !text-paper" : "hover:border-ink"}`}>Todos</Link>
          {mats.map((m) => (
            <Link key={m.id} href={href({ material: m.slug })} className={`chip ${sp.material === m.slug ? "!border-ink !bg-ink !text-paper" : "hover:border-ink"}`}>{m.name}</Link>
          ))}
        </div>
      </div>

      <p className="mt-10 text-sm text-graphite">{products.length} {products.length === 1 ? "producto" : "productos"}</p>
      {products.length === 0 ? (
        <div className="mt-6 rounded-3xl border border-dashed border-kraft p-14 text-center">
          <p className="font-display text-2xl">No encontramos productos con esos filtros.</p>
          <p className="mt-2 text-graphite">¿Buscas algo a medida? Podemos fabricarlo.</p>
          <Link href="/cotizar" className="btn btn-primary mt-6">Cotizar un producto personalizado</Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((p, i) => <ProductCard key={p.id} p={p} priority={i < 4} />)}
        </div>
      )}
    </div>
  );
}
