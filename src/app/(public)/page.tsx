import Link from "next/link";
import { Photo } from "@/components/Photo";
import { cardPrice, getPricesForViewer } from "@/modules/pricing";
import { ProductCard } from "@/components/site/ProductCard";
import { listCategories, searchProducts } from "@/modules/catalog";
import { PROCESS, SERVICES } from "@/modules/content";
import { SITE, waLink } from "@/lib/site";
import { illustrationFor } from "@/lib/illustration";
import { collectUses } from "@/lib/uses";
import { db } from "@/lib/db";

const ILLUSTRATION = (slug: string, name: string) => illustrationFor(slug, name);

export const dynamic = "force-dynamic";

export default async function Home() {
  const [cats, featured, home, cases] = await Promise.all([
    listCategories(),
    searchProducts({ featured: true, take: 4 }),
    db.homeImage.findMany({ include: { asset: true } }),
    db.testimonial.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 6 }),
  ]);
  const prices = await getPricesForViewer(featured.map((p) => p.id));
  const fallback = featured.map((p) => p.images[0]?.asset).filter(Boolean);
  // cada hueco usa su imagen del panel; si falta, el respaldo de destacados (sin repetir)
  const bySlot = [0, 1, 2].map((slot) => home.find((h) => h.slot === slot));
  const used = new Set(bySlot.filter(Boolean).map((h) => h!.asset.key));
  const spare = fallback.filter((a) => a && !used.has(a.key));
  const heroImgs = bySlot.map((h) => (h ? { ...h.asset, alt: h.alt || h.asset.alt } : spare.shift()));

  const hasImages = heroImgs.some(Boolean);
  const wa = waLink();
  const uses = collectUses(cats);
  return (
    <>
      {/* HERO */}
      <section className="border-b border-line bg-mint/60">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 lg:grid-cols-12 lg:px-8 lg:py-20">
          <div className="lg:col-span-6">
            <p className="eyebrow">Fabricantes mayoristas</p>
            <h1 className="mt-4 text-4xl sm:text-5xl lg:text-6xl">Empaques troquelados hechos para tu marca</h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted">
              Cajas, sobres y bolsas fabricados por volumen, con materiales seleccionados. Vendemos al por mayor: cada referencia tiene su cantidad mínima de fabricación.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/cotizar" className="btn btn-primary">Cotizar</Link>
              <Link href="/catalogo" className="btn btn-secondary">Ver catálogo</Link>
            </div>
          </div>
          <div className="relative lg:col-span-6">
            {hasImages ? (
              <div className="grid grid-cols-6 grid-rows-6 gap-3 sm:gap-4" style={{ aspectRatio: "1 / 1" }}>
                {([[0, "col-span-4 row-span-6"], [1, "col-span-2 row-span-3"], [2, "col-span-2 row-span-3"]] as const).map(([i, cls]) => (
                  <div key={i} className={`${cls} overflow-hidden rounded-[var(--db-radius-xl)] bg-mint ${i === 0 ? "shadow-[var(--db-shadow)]" : ""}`}>
                    {heroImgs[i] ? <Photo asset={heroImgs[i]} priority={i === 0} sizes={i === 0 ? "(min-width:1024px) 40vw, 70vw" : "25vw"} className="h-full w-full" /> : <div className="h-full w-full" aria-hidden="true" />}
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-3 items-end gap-2 rounded-[var(--db-radius-xl)] border border-line bg-white p-6 sm:gap-4 sm:p-10" aria-hidden="true">
                {["cajas", "sobres", "bolsas"].map((n) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={n} src={`/brand/illustrations/${n}.svg`} alt="" width={160} height={160} className="mx-auto h-auto w-full max-w-[9rem]" />
                ))}
              </div>
            )}
            <span className="tag tag-success mt-4 inline-flex !px-4 !py-1.5 shadow-sm ring-1 ring-success/30 lg:absolute lg:-bottom-3 lg:left-4 lg:mt-0">Venta solo al por mayor</span>
          </div>
        </div>
      </section>

      {/* CATEGORÍAS */}
      {cats.length > 0 && (
      <section className="mx-auto max-w-7xl px-4 py-12 lg:px-8 lg:py-20">
        <div className="flex items-end justify-between gap-6">
          <div><p className="eyebrow">Categorías</p><h2 className="mt-3 text-3xl sm:text-4xl">Lo que fabricamos</h2></div>
          <Link href="/catalogo" className="hidden min-h-[44px] items-center text-sm font-semibold text-jade underline-offset-4 hover:underline sm:inline-flex">Ver todo el catálogo</Link>
        </div>
        <ul className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {cats.map((c) => (
            <li key={c.id}>
              <Link href={`/catalogo?categoria=${c.slug}`} className="card group flex h-full flex-col overflow-hidden transition-shadow hover:shadow-[var(--db-shadow)]">
                <div className="aspect-[4/3] overflow-hidden bg-mint">
                  {c.image ? (
                    <Photo asset={c.image} alt="" sizes="(min-width:1024px) 25vw, 50vw" className="h-full w-full transition duration-500 group-hover:scale-105" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/brand/illustrations/${ILLUSTRATION(c.slug, c.name)}.svg`} alt="" width={120} height={120} loading="lazy" className="mx-auto h-full w-auto max-w-[60%] p-4 sm:p-6" />
                  )}
                </div>
                <div className="p-3 sm:p-5">
                  <h3 className="text-lg sm:text-xl">{c.name}</h3>
                  {c._count.products > 0 && <p className="mt-1 text-sm text-muted">{c._count.products} {c._count.products === 1 ? "referencia" : "referencias"}</p>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      )}

      {/* COMPRA POR USO (solo si alguna categoría tiene usos definidos en el panel) */}
      {uses.length > 0 && (
        <section className="border-y border-line bg-mint/50 py-10 lg:py-14" aria-labelledby="uso-t">
          <div className="mx-auto max-w-7xl px-4 lg:px-8">
            <p className="eyebrow">Compra por uso</p>
            <h2 id="uso-t" className="mt-3 text-3xl sm:text-4xl">¿Para qué es tu empaque?</h2>
            <ul className="mt-6 flex flex-wrap gap-2 sm:gap-3">
              {uses.map((u) => (
                <li key={u.slug}><Link href={`/catalogo?uso=${u.slug}`} className="chip !min-h-[44px] !px-5 text-base">{u.label}</Link></li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* DESTACADOS */}
      {featured.length > 0 && (
        <section className="bg-white py-12 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 lg:px-8">
            <p className="eyebrow">Destacados</p>
            <h2 className="mt-3 text-3xl sm:text-4xl">Referencias más solicitadas</h2>
            <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-6 sm:gap-y-12 lg:grid-cols-4">
              {featured.map((p) => <ProductCard key={p.id} p={p} price={cardPrice(prices, p.id)} />)}
            </div>
          </div>
        </section>
      )}

      {/* SERVICIOS */}
      <section className="mx-auto max-w-7xl px-4 py-12 lg:px-8 lg:py-20">
        <p className="eyebrow">Servicios</p>
        <h2 className="mt-3 max-w-xl text-3xl sm:text-4xl">Capacidad industrial, atención cercana</h2>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SERVICES.map((s) => (
            <li key={s.t} className="card p-6">
              <span className="block h-1 w-10 rounded bg-kraft" aria-hidden="true" />
              <h3 className="mt-4 text-xl">{s.t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{s.d}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* PROCESO */}
      <section className="bg-dark-surface py-16 text-dark-text lg:py-20">
        <div className="mx-auto max-w-7xl px-4 lg:px-8">
          <p className="text-xs font-bold uppercase tracking-[.12em] text-dark-primary">Proceso</p>
          <h2 className="mt-3 max-w-xl text-3xl text-dark-text sm:text-4xl">De tu idea a tu pedido, en cuatro pasos</h2>
          <ol className="mt-12 grid gap-8 md:grid-cols-4">
            {[PROCESS[0], PROCESS[3], PROCESS[4], PROCESS[6]].map((s, i) => (
              <li key={s.t} className="relative border-t border-dashed border-kraft pt-6">
                <span className="absolute -top-4 left-0 flex h-8 w-8 items-center justify-center rounded-full bg-dark-primary text-sm font-bold text-graphite">{i + 1}</span>
                <h3 className="text-xl text-dark-text">{s.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-dark-muted">{s.d}</p>
              </li>
            ))}
          </ol>
          <Link href="/como-trabajamos" className="mt-10 inline-flex min-h-[44px] items-center text-sm font-semibold text-dark-primary underline underline-offset-4">Ver el proceso completo</Link>
        </div>
      </section>

      {/* CASOS Y TESTIMONIOS (administrables; no se muestra si no hay activos) */}
      {cases.length > 0 && (
        <section className="bg-white py-12 lg:py-20" aria-labelledby="casos-t">
          <div className="mx-auto max-w-7xl px-4 lg:px-8">
            <p className="eyebrow">Casos</p>
            <h2 id="casos-t" className="mt-3 text-3xl sm:text-4xl">Lo que dicen quienes nos compran</h2>
            <ul className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {cases.map((c) => (
                <li key={c.id} className="card p-6">
                  <blockquote className="leading-relaxed">“{c.quote}”</blockquote>
                  {(c.author || c.company) && <p className="mt-4 text-sm font-semibold text-muted">{[c.author, c.company].filter(Boolean).join(", ")}</p>}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* CTA */}
      <section className="mx-auto max-w-7xl px-4 py-12 lg:px-8 lg:py-20">
        <div className="rounded-[var(--db-radius-xl)] border border-line bg-mint px-6 py-14 text-center sm:px-16">
          <h2 className="mx-auto max-w-2xl text-3xl sm:text-4xl">¿Qué empaque necesitas fabricar?</h2>
          <p className="mx-auto mt-4 max-w-lg text-muted">Cuéntanos producto, material y cantidad. Te enviamos tu cotización.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/cotizar" className="btn btn-primary">Cotizar</Link>
            {wa && <a href={wa} target="_blank" rel="noopener" className="btn btn-secondary">Escribir por WhatsApp</a>}
          </div>
          {(SITE.email || SITE.phone) && <p className="mt-6 text-sm text-muted">{[SITE.email, SITE.phone].filter(Boolean).join(" · ")}</p>}
        </div>
      </section>
    </>
  );
}
