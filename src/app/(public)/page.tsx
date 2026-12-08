import Link from "next/link";
import { Photo } from "@/components/Photo";
import { ProductCard } from "@/components/site/ProductCard";
import { listCategories, searchProducts } from "@/modules/catalog";
import { PROCESS, SERVICES } from "@/modules/content";
import { SITE, waLink } from "@/lib/site";
import { db } from "@/lib/db";
import { num } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [cats, featured, total, minQty] = await Promise.all([
    listCategories(), searchProducts({ featured: true, take: 4 }),
    db.product.count({ where: { active: true } }), db.product.aggregate({ where: { active: true }, _min: { minOrderQty: true } }),
  ]);
  const heroImgs = featured.map((p) => p.images[0]?.asset).filter(Boolean).slice(0, 3);

  return (
    <>
      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="dots absolute inset-0 opacity-60" aria-hidden />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 lg:grid-cols-12 lg:px-8 lg:py-24">
          <div className="lg:col-span-6">
            <p className="eyebrow rise">Fabricantes mayoristas</p>
            <h1 className="rise rise-2 mt-5 text-5xl font-semibold leading-[1.05] sm:text-6xl lg:text-7xl">
              Empaques troquelados <em className="font-normal text-kraft-dark">hechos para tu marca</em>
            </h1>
            <p className="rise rise-3 mt-6 max-w-lg text-lg leading-relaxed text-graphite">
              Cajas, sobres y bolsas fabricados por volumen, con guías propias y materiales de primera. Vendemos al por mayor: cada referencia tiene su cantidad mínima de fabricación.
            </p>
            <div className="rise rise-4 mt-9 flex flex-wrap gap-3">
              <Link href="/catalogo" className="btn btn-dark">Explorar catálogo</Link>
              <Link href="/cotizar" className="btn btn-ghost">Solicitar cotización</Link>
            </div>
            <dl className="rise rise-4 mt-12 grid max-w-md grid-cols-3 gap-4 sm:gap-6 border-t border-dashed border-kraft pt-6">
              {[[String(total), "referencias"], ["Guías", "reutilizables"], [num(minQty._min.minOrderQty ?? 0), "unidades mínimo"]].map(([a, b]) => (
                <div key={b}><dt className="font-display text-lg font-semibold sm:text-2xl">{a}</dt><dd className="text-xs uppercase tracking-wider text-graphite">{b}</dd></div>
              ))}
            </dl>
          </div>
          <div className="relative lg:col-span-6">
            <div className="grid grid-cols-6 grid-rows-6 gap-3 sm:gap-4" style={{ aspectRatio: "1 / 1" }}>
              <div className="col-span-4 row-span-6 overflow-hidden rounded-3xl bg-paper-2 shadow-xl rise rise-2">
                <Photo asset={heroImgs[0]} priority sizes="(min-width:1024px) 40vw, 70vw" className="h-full w-full" />
              </div>
              <div className="col-span-2 row-span-3 overflow-hidden rounded-3xl bg-paper-2 rise rise-3">
                <Photo asset={heroImgs[1]} priority sizes="25vw" className="h-full w-full" />
              </div>
              <div className="col-span-2 row-span-3 overflow-hidden rounded-3xl bg-paper-2 rise rise-4">
                <Photo asset={heroImgs[2]} sizes="25vw" className="h-full w-full" />
              </div>
            </div>
            <span className="absolute -bottom-3 left-4 rounded-full bg-cut px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white shadow-lg">Venta solo al por mayor</span>
          </div>
        </div>
      </section>

      {/* CATEGORÍAS */}
      <section className="mx-auto max-w-7xl px-5 py-20 lg:px-8">
        <div className="flex items-end justify-between gap-6">
          <div><p className="eyebrow">Categorías</p><h2 className="mt-3 text-4xl font-semibold">Lo que fabricamos</h2></div>
          <Link href="/catalogo" className="hidden text-sm font-semibold underline-offset-4 hover:underline sm:block">Ver todo el catálogo</Link>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cats.map((c) => (
            <Link key={c.id} href={`/catalogo?categoria=${c.slug}`} className="group relative block aspect-[4/5] overflow-hidden rounded-3xl bg-paper-2">
              <Photo asset={c.image} alt={c.name} sizes="(min-width:1024px) 25vw, 50vw" className="h-full w-full transition duration-700 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/75 via-ink/10 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 text-paper">
                <h3 className="text-2xl font-semibold">{c.name}</h3>
                <p className="mt-1 text-sm text-paper/75">{c._count.products} {c._count.products === 1 ? "referencia" : "referencias"}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* DESTACADOS */}
      {featured.length > 0 && (
        <section className="bg-white py-20">
          <div className="mx-auto max-w-7xl px-5 lg:px-8">
            <p className="eyebrow">Destacados</p>
            <h2 className="mt-3 text-4xl font-semibold">Referencias más solicitadas</h2>
            <div className="mt-10 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
              {featured.map((p) => <ProductCard key={p.id} p={p} />)}
            </div>
          </div>
        </section>
      )}

      {/* SERVICIOS */}
      <section className="mx-auto max-w-7xl px-5 py-20 lg:px-8">
        <p className="eyebrow">Servicios</p>
        <h2 className="mt-3 max-w-xl text-4xl font-semibold">Capacidad industrial, atención cercana</h2>
        <div className="mt-10 grid gap-px overflow-hidden rounded-3xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {SERVICES.map((s, i) => (
            <div key={s.t} className="bg-paper p-8">
              <span className="font-display text-3xl text-kraft">0{i + 1}</span>
              <h3 className="mt-4 text-xl font-semibold">{s.t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-graphite">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* PROCESO */}
      <section className="bg-ink py-20 text-paper">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <p className="eyebrow">Proceso</p>
          <h2 className="mt-3 max-w-xl text-4xl font-semibold">De tu idea a tu pedido, en cuatro pasos</h2>
          <ol className="mt-12 grid gap-8 md:grid-cols-4">
            {[PROCESS[0], PROCESS[3], PROCESS[4], PROCESS[6]].map((s, i) => (
              <li key={s.t} className="relative border-t border-dashed border-kraft pt-6">
                <span className="absolute -top-3 left-0 flex h-6 w-6 items-center justify-center rounded-full bg-cut text-xs font-bold">{i + 1}</span>
                <h3 className="text-xl font-semibold">{s.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-paper/65">{s.d}</p>
              </li>
            ))}
          </ol>
          <Link href="/como-trabajamos" className="mt-10 inline-block text-sm font-semibold text-kraft underline-offset-4 hover:underline">Ver el proceso completo</Link>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-7xl px-5 py-20 lg:px-8">
        <div className="relative overflow-hidden rounded-[2rem] bg-kraft px-8 py-16 text-center sm:px-16">
          <div className="dots absolute inset-0 opacity-50" aria-hidden />
          <div className="relative">
            <h2 className="mx-auto max-w-2xl text-4xl font-semibold text-ink sm:text-5xl">¿Qué empaque necesitas fabricar?</h2>
            <p className="mx-auto mt-4 max-w-lg text-ink/75">Cuéntanos producto, material y cantidad. Revisamos si ya tenemos la guía y te enviamos tu cotización.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/cotizar" className="btn btn-dark">Solicitar cotización</Link>
              <a href={waLink()} target="_blank" rel="noopener" className="btn btn-ghost">Escribir por WhatsApp</a>
            </div>
            <p className="mt-6 text-sm text-ink/70">{SITE.email} · {SITE.phone}</p>
          </div>
        </div>
      </section>
    </>
  );
}
