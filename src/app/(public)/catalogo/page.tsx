import type { Metadata } from "next";
import Link from "next/link";
import { ProductCard } from "@/components/site/ProductCard";
import { cardPrice, getPricesForViewer } from "@/modules/pricing";
import { listCategories, listMaterials, searchProducts } from "@/modules/catalog";

export const metadata: Metadata = {
  title: "Catálogo de empaques troquelados",
  description: "Cajas, sobres, bolsas y empaques troquelados al por mayor. Filtra por categoría y material.",
  alternates: { canonical: "/catalogo" },
};

export const dynamic = "force-dynamic";

type SP = { q?: string; categoria?: string; material?: string };

export default async function Catalogo({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const [cats, mats, products] = await Promise.all([
    listCategories(),
    listMaterials(),
    searchProducts({ q: sp.q, category: sp.categoria, material: sp.material }),
  ]);
  const prices = await getPricesForViewer(products.map((p) => p.id));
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
      <h1 className="mt-3 text-4xl sm:text-5xl">{activeCat ? activeCat.name : "Todos los productos"}</h1>
      <p className="mt-4 max-w-2xl text-muted">
        {activeCat?.description || "Fabricación al por mayor. Cada referencia indica su cantidad mínima de pedido y los materiales disponibles."}
      </p>

      <form className="mt-8 flex flex-col gap-3 sm:flex-row" action="/catalogo" role="search">
        {sp.categoria && <input type="hidden" name="categoria" value={sp.categoria} />}
        {sp.material && <input type="hidden" name="material" value={sp.material} />}
        <label htmlFor="q" className="sr-only">Buscar por nombre o referencia</label>
        <input id="q" name="q" type="search" defaultValue={sp.q} placeholder="Buscar por nombre o referencia…" className="field sm:max-w-md" />
        <button className="btn btn-primary">Buscar</button>
        {(sp.q || sp.categoria || sp.material) && <Link href="/catalogo" className="btn btn-secondary">Limpiar</Link>}
      </form>

      <div className="mt-8 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-xs font-bold uppercase tracking-[.12em] text-muted">Categoría</span>
          <Link href={href({ categoria: undefined })} className="chip" aria-current={!sp.categoria ? "true" : undefined}>Todas</Link>
          {cats.map((c) => (
            <Link key={c.id} href={href({ categoria: c.slug })} className="chip" aria-current={sp.categoria === c.slug ? "true" : undefined}>{c.name}</Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-xs font-bold uppercase tracking-[.12em] text-muted">Material</span>
          <Link href={href({ material: undefined })} className="chip" aria-current={!sp.material ? "true" : undefined}>Todos</Link>
          {mats.map((m) => (
            <Link key={m.id} href={href({ material: m.slug })} className="chip" aria-current={sp.material === m.slug ? "true" : undefined}>{m.name}</Link>
          ))}
        </div>
      </div>

      <p className="mt-10 text-sm text-muted" role="status" aria-live="polite">{products.length} {products.length === 1 ? "producto" : "productos"}</p>
      {products.length === 0 ? (
        <div className="empty-state mt-6 !p-12">
          <p className="text-2xl font-bold">No encontramos productos con esos filtros.</p>
          <p className="mt-2 text-muted">¿Buscas algo a medida? Podemos fabricarlo.</p>
          <Link href="/cotizar" className="btn btn-primary mt-6">Cotizar un producto personalizado</Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((p, i) => <ProductCard key={p.id} p={p} priority={i < 4} price={cardPrice(prices, p.id)} />)}
        </div>
      )}
    </div>
  );
}
