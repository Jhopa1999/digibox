import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Gallery } from "@/components/site/Gallery";
import { Photo } from "@/components/Photo";
import { ProductCard } from "@/components/site/ProductCard";
import { getProductBySlug, searchProducts } from "@/modules/catalog";
import { list, specs, tiers } from "@/lib/json";
import { num } from "@/lib/format";
import { SITE, waLink } from "@/lib/site";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await getProductBySlug((await params).slug);
  if (!p) return {};
  const img = p.images[0]?.asset;
  return {
    title: p.seoTitle || `${p.name} (${p.code})`,
    description: p.seoDesc || p.shortDesc,
    alternates: { canonical: `/producto/${p.slug}` },
    openGraph: { title: p.name, description: p.shortDesc, images: img ? [`/uploads/${img.key}-960.webp`] : [] },
  };
}

export default async function ProductPage({ params }: Params) {
  const { slug } = await params;
  const p = await getProductBySlug(slug);
  if (!p) notFound();
  const related = (await searchProducts({ category: p.category.slug, take: 5 })).filter((r) => r.id !== p.id).slice(0, 4);
  const hasExistingDie = p.dies.some((d) => d.die.status === "EXISTENTE");
  const colors = list(p.colors), gauges = list(p.gauges), tags = list(p.tags), t = tiers(p.qtyTiers);

  const ld = {
    "@context": "https://schema.org", "@type": "Product", name: p.name, sku: p.code, description: p.shortDesc,
    category: p.category.name, brand: { "@type": "Brand", name: SITE.name },
    image: p.images.map((i) => `${SITE.url}/uploads/${i.asset.key}-960.webp`),
  };

  return (
    <div className="mx-auto max-w-7xl px-5 py-10 pb-28 lg:px-8 lg:pb-10">
      <nav className="text-sm text-graphite" aria-label="Ruta">
        <Link href="/catalogo" className="hover:text-ink">Catálogo</Link> / <Link href={`/catalogo?categoria=${p.category.slug}`} className="hover:text-ink">{p.category.name}</Link> / <span className="text-ink">{p.name}</span>
      </nav>

      <div className="mt-8 grid gap-10 lg:grid-cols-2 lg:gap-16">
        <Gallery images={p.images.map((i) => i.asset)} name={p.name} />

        <div className="lg:sticky lg:top-24 lg:self-start">
          <p className="text-xs font-medium uppercase tracking-wider text-graphite">Ref. {p.code} · {p.category.name}</p>
          <h1 className="mt-2 text-4xl font-semibold leading-tight sm:text-5xl">{p.name}</h1>
          {tags.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{tags.map((x) => <span key={x} className="chip">{x}</span>)}</div>}
          <p className="mt-5 text-lg leading-relaxed text-graphite">{p.shortDesc}</p>

          <div className="mt-6 rounded-2xl border border-dashed border-kraft bg-white p-5">
            <p className="eyebrow">Cantidad mínima de fabricación</p>
            <p className="mt-1 font-display text-3xl font-semibold">{num(p.minOrderQty)} <span className="text-lg font-normal text-graphite">{p.unit}</span></p>
            <p className="mt-1 text-sm text-graphite">Venta al por mayor{p.packSize > 1 ? ` · múltiplos de ${num(p.packSize)}` : ""}. No vendemos unidades sueltas.</p>
            {t.length > 0 && (
              <ul className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
                {t.map((x) => <li key={x.from} className="flex justify-between"><span>Desde {num(x.from)} {p.unit}</span><span className="text-graphite">{x.label}</span></li>)}
              </ul>
            )}
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={`/cotizar?producto=${p.slug}`} className="btn btn-primary">Solicitar cotización</Link>
            <a href={waLink(`Hola DIGIBOX, quiero cotizar ${p.name} (ref. ${p.code}).`)} target="_blank" rel="noopener" className="btn btn-ghost">Consultar por WhatsApp</a>
          </div>
        </div>
      </div>

      <div className="mt-16 grid gap-12 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <h2 className="text-3xl font-semibold">Descripción</h2>
          <div className="mt-4 space-y-4 leading-relaxed text-graphite">{(p.longDesc || p.shortDesc).split("\n").filter(Boolean).map((l, i) => <p key={i}>{l}</p>)}</div>

          <h2 className="mt-12 text-3xl font-semibold">Características técnicas</h2>
          <dl className="mt-4 divide-y divide-line rounded-2xl border border-line bg-white">
            {p.dimensions && <div className="grid grid-cols-3 gap-4 px-5 py-3.5"><dt className="text-sm text-graphite">Dimensiones</dt><dd className="col-span-2 text-sm font-medium">{p.dimensions}</dd></div>}
            {specs(p.specs).map((s) => <div key={s.label} className="grid grid-cols-3 gap-4 px-5 py-3.5"><dt className="text-sm text-graphite">{s.label}</dt><dd className="col-span-2 text-sm font-medium">{s.value}</dd></div>)}
            {gauges.length > 0 && <div className="grid grid-cols-3 gap-4 px-5 py-3.5"><dt className="text-sm text-graphite">Calibres / espesores</dt><dd className="col-span-2 text-sm font-medium">{gauges.join(" · ")}</dd></div>}
            {colors.length > 0 && <div className="grid grid-cols-3 gap-4 px-5 py-3.5"><dt className="text-sm text-graphite">Colores</dt><dd className="col-span-2 text-sm font-medium">{colors.join(" · ")}</dd></div>}
          </dl>

          {p.buildNotes && (
            <>
              <h2 className="mt-12 text-3xl font-semibold">Observaciones de fabricación</h2>
              <p className="mt-4 leading-relaxed text-graphite">{p.buildNotes}</p>
            </>
          )}
        </div>

        <aside className="space-y-6">
          <div className="rounded-2xl bg-ink p-6 text-paper">
            <p className="eyebrow">Guía / troquel</p>
            {p.dies.length === 0 ? (
              <p className="mt-3 text-sm leading-relaxed text-paper/75">Esta referencia se fabrica según tus medidas. Si requiere una guía nueva, su costo se cotiza por separado y queda guardada para tus próximos pedidos.</p>
            ) : (
              <>
                <p className="mt-3 font-display text-xl">{hasExistingDie ? "Guía existente: no pagas troquel de nuevo" : "Requiere guía nueva"}</p>
                <p className="mt-2 text-sm leading-relaxed text-paper/70">
                  {hasExistingDie ? "Ya contamos con la guía de esta referencia en inventario. La reutilizamos sin costo inicial de troquel." : "Fabricaremos la guía y su costo se incluye una sola vez en la cotización. Después se reutiliza."}
                </p>
                <ul className="mt-4 space-y-1.5 text-sm text-paper/80">{p.dies.map((d) => <li key={d.dieId}>• {d.die.code} · {d.die.name}</li>)}</ul>
              </>
            )}
          </div>
        </aside>
      </div>

      {p.materials.length > 0 && (
        <section className="mt-16">
          <h2 className="text-3xl font-semibold">Materiales disponibles</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {p.materials.filter((m) => m.material.available).map(({ material: m, restriction, minQtyOverride }) => (
              <Link key={m.id} href="/materiales" className="group rounded-2xl border border-line bg-white p-3 transition hover:border-ink">
                <div className="aspect-[4/3] overflow-hidden rounded-xl bg-paper-2"><Photo asset={m.images[0]?.asset} alt={m.name} sizes="25vw" className="h-full w-full transition duration-500 group-hover:scale-105" /></div>
                <h3 className="mt-3 font-sans text-base font-semibold">{m.name}</h3>
                <p className="text-xs text-graphite">{m.kind}{list(m.gauges).length ? ` · ${list(m.gauges).join(", ")}` : ""}</p>
                {minQtyOverride && <p className="mt-1 text-xs text-cut">Mínimo con este material: {num(minQtyOverride)} {p.unit}</p>}
                {restriction && <p className="mt-1 text-xs text-graphite">{restriction}</p>}
              </Link>
            ))}
          </div>
        </section>
      )}

      {related.length > 0 && (
        <section className="mt-20">
          <h2 className="text-3xl font-semibold">Productos relacionados</h2>
          <div className="mt-6 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">{related.map((r) => <ProductCard key={r.id} p={r} />)}</div>
        </section>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 p-3 backdrop-blur lg:hidden">
        <Link href={`/cotizar?producto=${p.slug}`} className="btn btn-primary w-full">Solicitar cotización</Link>
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
    </div>
  );
}
