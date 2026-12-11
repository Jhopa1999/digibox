import type { Metadata } from "next";
import Link from "next/link";
import { ProductCard } from "@/components/site/ProductCard";
import { cardPrice, getPricesForViewer } from "@/modules/pricing";
import { collectUses, parseUses } from "@/lib/uses";
import { listCategories, listMaterials, searchProducts } from "@/modules/catalog";

export const metadata: Metadata = {
  title: "Catálogo de empaques troquelados",
  description: "Cajas, sobres, bolsas y empaques troquelados al por mayor. Filtra por categoría y material.",
  alternates: { canonical: "/catalogo" },
};

export const dynamic = "force-dynamic";

type SP = { q?: string; categoria?: string; material?: string; uso?: string };

export default async function Catalogo({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const [cats, mats] = await Promise.all([listCategories(), listMaterials()]);
  const uses = collectUses(cats);
  const activeUse = uses.find((u) => u.slug === sp.uso);
  const useSlugs = activeUse ? cats.filter((c) => parseUses(c.useCase).some((u) => u.slug === activeUse.slug)).map((c) => c.slug) : undefined;
  const products = await searchProducts({ q: sp.q, category: sp.categoria, categories: useSlugs, material: sp.material });
  const prices = await getPricesForViewer(products.map((p) => p.id));
  const href = (patch: Partial<SP>) => {
    const p = new URLSearchParams();
    const m = { ...sp, ...patch };
    Object.entries(m).forEach(([k, v]) => v && p.set(k, v));
    const s = p.toString();
    return `/catalogo${s ? `?${s}` : ""}`;
  };
  const activeCat = cats.find((c) => c.slug === sp.categoria);
  const activeMat = mats.find((m) => m.slug === sp.material);
  const activeChips: { kind: "q" | "c" | "m" | "u"; label: string; remove: string }[] = [
    ...(sp.q ? [{ kind: "q" as const, label: `Búsqueda: ${sp.q}`, remove: href({ q: undefined }) }] : []),
    ...(activeUse ? [{ kind: "u" as const, label: `Uso: ${activeUse.label}`, remove: href({ uso: undefined }) }] : []),
    ...(activeCat ? [{ kind: "c" as const, label: activeCat.name, remove: href({ categoria: undefined }) }] : []),
    ...(activeMat ? [{ kind: "m" as const, label: activeMat.name, remove: href({ material: undefined }) }] : []),
  ];
  const filters = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-2 text-xs font-bold uppercase tracking-[.12em] text-muted">Categoría</span>
        <Link href={href({ categoria: undefined })} className="chip" aria-current={!sp.categoria ? "true" : undefined}>Todas</Link>
        {cats.map((c) => (
          <Link key={c.id} href={href({ categoria: c.slug })} className="chip" aria-current={sp.categoria === c.slug ? "true" : undefined}>{c.name}</Link>
        ))}
      </div>
      {uses.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-xs font-bold uppercase tracking-[.12em] text-muted">Uso</span>
          <Link href={href({ uso: undefined })} className="chip" aria-current={!activeUse ? "true" : undefined}>Todos</Link>
          {uses.map((u) => (
            <Link key={u.slug} href={href({ uso: u.slug })} className="chip" aria-current={activeUse?.slug === u.slug ? "true" : undefined}>{u.label}</Link>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-2 text-xs font-bold uppercase tracking-[.12em] text-muted">Material</span>
        <Link href={href({ material: undefined })} className="chip" aria-current={!sp.material ? "true" : undefined}>Todos</Link>
        {mats.map((m) => (
          <Link key={m.id} href={href({ material: m.slug })} className="chip" aria-current={sp.material === m.slug ? "true" : undefined}>{m.name}</Link>
        ))}
      </div>
    </div>
  );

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
        {activeUse && <input type="hidden" name="uso" value={activeUse.slug} />}
        <label htmlFor="q" className="sr-only">Buscar por nombre o referencia</label>
        <input id="q" name="q" type="search" defaultValue={sp.q} placeholder="Buscar por nombre o referencia…" className="field sm:max-w-md" />
        <button className="btn btn-primary">Buscar</button>
        {(sp.q || sp.categoria || sp.material) && <Link href="/catalogo" className="btn btn-secondary">Limpiar</Link>}
      </form>

      {activeChips.length > 0 && (
        <ul className="mt-6 flex flex-wrap items-center gap-2" aria-label="Filtros activos">
          {activeChips.map((c) => (
            <li key={c.label}>
              <Link href={c.remove} className="chip !border-graphite !text-graphite" aria-label={`Quitar filtro ${c.label}`}>{c.label} <span aria-hidden="true" className="ml-2 font-bold">×</span></Link>
            </li>
          ))}
          <li><Link href="/catalogo" className="inline-flex min-h-[44px] items-center px-2 text-sm font-semibold text-jade underline underline-offset-4">Quitar todos</Link></li>
        </ul>
      )}

      <details className="mt-6 rounded-[var(--db-radius-lg)] border border-line bg-white lg:hidden">
        <summary className="flex min-h-[44px] cursor-pointer items-center justify-between px-4 text-sm font-semibold">
          <span>Filtrar por categoría, uso y material{activeChips.filter((c) => c.kind !== "q").length > 0 ? ` (${activeChips.filter((c) => c.kind !== "q").length})` : ""}</span>
          <span aria-hidden="true">▾</span>
        </summary>
        <div className="border-t border-line p-4">{filters}</div>
      </details>
      <div className="mt-8 hidden lg:block">{filters}</div>

      <p className="mt-8 text-sm font-semibold" role="status" aria-live="polite">{products.length} {products.length === 1 ? "producto" : "productos"}{activeChips.length > 0 ? " con estos filtros" : ""}</p>
      {products.length === 0 ? (
        <div className="empty-state mt-6 !p-12">
          <p className="text-2xl font-bold">{activeChips.length > 0 ? "No encontramos productos con esos filtros." : "Estamos actualizando el catálogo."}</p>
          <p className="mt-2 text-muted">¿Buscas algo a medida? Podemos fabricarlo.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/cotizar" className="btn btn-primary">Cotizar un producto personalizado</Link>
            {activeChips.length > 0 && <Link href="/catalogo" className="btn btn-secondary">Quitar filtros</Link>}
          </div>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-6 sm:gap-y-12 lg:grid-cols-4">
          {products.map((p, i) => <ProductCard key={p.id} as="h2" p={p} priority={i < 4} price={cardPrice(prices, p.id)} />)}
        </div>
      )}
    </div>
  );
}
