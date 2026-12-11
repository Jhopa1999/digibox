import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Gallery } from "@/components/site/Gallery";
import { Photo } from "@/components/Photo";
import { ProductCard } from "@/components/site/ProductCard";
import { cardPrice, getPricesForViewer, getViewerPriceState } from "@/modules/pricing";
import { Box3DButton } from "@/components/box3d/Box3DButton";
import { isBox3dType } from "@/lib/box3d";
import { ProductBuy } from "@/components/site/ProductBuy";
import { PriceTable } from "@/components/site/PriceTable";
import { getProductBySlug, searchProducts } from "@/modules/catalog";
import { list, specs, tiers } from "@/lib/json";
import { num } from "@/lib/format";
import { SITE, waLink } from "@/lib/site";

export const dynamic = "force-dynamic";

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
  const [prices, priceState] = await Promise.all([getPricesForViewer([p.id, ...related.map((r) => r.id)]), getViewerPriceState()]);
  const wa = waLink(`Hola DIGIBOX, quiero cotizar ${p.name} (ref. ${p.code}).`);
  const colors = list(p.colors), gauges = list(p.gauges), tags = list(p.tags), t = tiers(p.qtyTiers);

  const box3d = p.box3dType && isBox3dType(p.box3dType) && p.boxLength && p.boxWidth && p.boxHeight
    ? {
        type: p.box3dType as "tuck" | "lid-base" | "mailer" | "briefcase", length: p.boxLength, width: p.boxWidth, height: p.boxHeight, productName: p.name,
        materials: p.materials.filter((m) => m.material.available).map((m) => {
          const a = m.material.images[0]?.asset;
          return { id: m.material.id, name: m.material.name, kind: m.material.kind, imageUrl: a ? `/uploads/${a.key}-960.webp` : null };
        }),
      }
    : null;

  const ld = {
    "@context": "https://schema.org", "@type": "Product", name: p.name, sku: p.code, description: p.shortDesc,
    category: p.category.name, brand: { "@type": "Brand", name: SITE.name },
    image: p.images.map((i) => `${SITE.url}/uploads/${i.asset.key}-960.webp`),
  };

  return (
    <div className="mx-auto max-w-7xl px-5 py-10 lg:px-8">
      <nav className="text-sm text-muted" aria-label="Ruta">
        <Link href="/catalogo" className="hover:text-graphite">Catálogo</Link> / <Link href={`/catalogo?categoria=${p.category.slug}`} className="hover:text-graphite">{p.category.name}</Link> / <span className="text-graphite">{p.name}</span>
      </nav>

      <div className="mt-8 grid gap-10 lg:grid-cols-2 lg:gap-16">
        <div>
          <Gallery images={p.images.map((i) => i.asset)} name={p.name} />
          {box3d && <div className="mt-4"><Box3DButton data={box3d} /></div>}
        </div>

        <div className="lg:sticky lg:top-24 lg:self-start">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">Ref. {p.code} · {p.category.name}</p>
          <h1 className="mt-2 text-4xl leading-tight sm:text-5xl">{p.name}</h1>
          {tags.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{tags.map((x) => <span key={x} className="chip">{x}</span>)}</div>}
          <p className="mt-5 text-lg leading-relaxed text-muted">{p.shortDesc}</p>

          <div className="mt-6 card border-dashed p-5">
            <p className="eyebrow">Cantidad mínima de fabricación</p>
            <p className="mt-1 font-sans text-3xl font-semibold">{num(p.minOrderQty)} <span className="text-lg font-normal text-muted">{p.unit}</span></p>
            <p className="mt-1 text-sm text-muted">Venta al por mayor{p.packSize > 1 ? ` · múltiplos de ${num(p.packSize)}` : ""}. No vendemos unidades sueltas.</p>
            {t.length > 0 && (
              <ul className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
                {t.map((x) => <li key={x.from} className="flex justify-between"><span>Desde {num(x.from)} {p.unit}</span><span className="text-muted">{x.label}</span></li>)}
              </ul>
            )}
          </div>

          <div className="mt-6">
            {prices ? (
              <PriceTable
                unit={p.unit} slug={p.slug}
                materials={p.materials.filter((m) => m.material.available).map((m) => ({
                  id: m.material.id, name: m.material.name,
                  tiers: prices.get(p.id)?.materials.find((x) => x.materialId === m.material.id)?.tiers ?? [],
                }))}
              />
            ) : (
              <div className="card p-5 text-sm" role="note">
                <p className="eyebrow">Precios</p>
                {priceState === "PENDIENTE" ? <p className="mt-2 text-muted">Tu cuenta está en revisión; verás los precios cuando la aprobemos.</p>
                  : priceState === "RECHAZADO" ? <p className="mt-2 text-muted">Tu cuenta no fue aprobada para ver precios. <Link href="/cotizar" className="font-semibold text-jade underline">Escríbenos</Link> para revisarlo.</p>
                  : <p className="mt-2 text-muted">Los precios son para clientes aprobados. <Link href="/cuenta/ingresar" className="font-semibold text-jade underline">Ingresa</Link> o <Link href="/cuenta/registro" className="font-semibold text-jade underline">crea tu cuenta</Link>.</p>}
              </div>
            )}
          </div>

          {prices && (
            <div className="mt-6">
              <ProductBuy
                productId={p.id} slug={p.slug} unit={p.unit} packSize={p.packSize}
                materials={p.materials.filter((m) => m.material.available).map((m) => ({
                  id: m.material.id, name: m.material.name,
                  gauges: [...new Set([...gauges, ...list(m.material.gauges)])],
                  min: m.minQtyOverride ?? p.minOrderQty,
                  tiers: prices.get(p.id)?.materials.find((x) => x.materialId === m.material.id)?.tiers ?? [],
                }))}
              />
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={`/cotizar?producto=${p.slug}`} className="btn btn-primary">Solicitar cotización</Link>
            {wa && <a href={wa} target="_blank" rel="noopener" className="btn btn-secondary">Consultar por WhatsApp</a>}
          </div>
        </div>
      </div>

      <div className="mt-16 grid gap-12 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <h2 className="text-3xl">Descripción</h2>
          <div className="mt-4 space-y-4 leading-relaxed text-muted">{(p.longDesc || p.shortDesc).split("\n").filter(Boolean).map((l, i) => <p key={i}>{l}</p>)}</div>

          <h2 className="mt-12 text-3xl">Características técnicas</h2>
          <dl className="mt-4 divide-y divide-line card">
            {p.dimensions && <div className="grid grid-cols-3 gap-4 px-5 py-3.5"><dt className="text-sm text-muted">Dimensiones</dt><dd className="col-span-2 text-sm font-medium">{p.dimensions}</dd></div>}
            {specs(p.specs).map((s) => <div key={s.label} className="grid grid-cols-3 gap-4 px-5 py-3.5"><dt className="text-sm text-muted">{s.label}</dt><dd className="col-span-2 text-sm font-medium">{s.value}</dd></div>)}
            {gauges.length > 0 && <div className="grid grid-cols-3 gap-4 px-5 py-3.5"><dt className="text-sm text-muted">Calibres / espesores</dt><dd className="col-span-2 text-sm font-medium">{gauges.join(" · ")}</dd></div>}
            {colors.length > 0 && <div className="grid grid-cols-3 gap-4 px-5 py-3.5"><dt className="text-sm text-muted">Colores</dt><dd className="col-span-2 text-sm font-medium">{colors.join(" · ")}</dd></div>}
          </dl>

          {p.buildNotes && (
            <>
              <h2 className="mt-12 text-3xl">Observaciones de fabricación</h2>
              <p className="mt-4 leading-relaxed text-muted">{p.buildNotes}</p>
            </>
          )}
        </div>

        <aside className="space-y-6">
          <div className="rounded-[var(--db-radius-lg)] bg-dark-surface p-6 text-dark-text">
            <p className="text-xs font-bold uppercase tracking-[.12em] text-dark-primary">Medidas especiales o diseño nuevo</p>
            <p className="mt-3 text-sm leading-relaxed text-dark-muted">¿Necesitas otra medida o un diseño propio de esta referencia? Cuéntanos qué buscas y te enviamos una cotización a la medida.</p>
            <Link href={`/cotizar?producto=${p.slug}`} className="btn btn-primary mt-5">Solicita una cotización</Link>
          </div>
        </aside>
      </div>

      {p.materials.length > 0 && (
        <section className="mt-16">
          <h2 className="text-3xl">Materiales disponibles</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {p.materials.filter((m) => m.material.available).map(({ material: m, restriction, minQtyOverride }) => (
              <Link key={m.id} href="/materiales" className="group card p-3 transition hover:border-graphite">
                {m.images[0]?.asset && <div className="aspect-[4/3] overflow-hidden rounded-[var(--db-radius-md)] bg-mint"><Photo asset={m.images[0].asset} alt="" sizes="25vw" className="h-full w-full transition duration-500 group-hover:scale-105" /></div>}
                <h3 className="mt-3 font-sans text-base">{m.name}</h3>
                <p className="text-xs text-muted">{m.kind}{list(m.gauges).length ? ` · ${list(m.gauges).join(", ")}` : ""}</p>
                {minQtyOverride && <p className="error-text">Mínimo con este material: {num(minQtyOverride)} {p.unit}</p>}
                {restriction && <p className="mt-1 text-xs text-muted">{restriction}</p>}
              </Link>
            ))}
          </div>
        </section>
      )}

      {related.length > 0 && (
        <section className="mt-20">
          <h2 className="text-3xl">Productos relacionados</h2>
          <div className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-4">{related.map((r) => <ProductCard key={r.id} p={r} price={cardPrice(prices, r.id)} />)}</div>
        </section>
      )}

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
    </div>
  );
}
