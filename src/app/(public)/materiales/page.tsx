import type { Metadata } from "next";
import Link from "next/link";
import { Photo } from "@/components/Photo";
import { listMaterials } from "@/modules/catalog";
import { list, specs } from "@/lib/json";

export const metadata: Metadata = {
  title: "Materiales para empaques",
  description: "Cartulinas, cartones, papeles especiales y plásticos disponibles para fabricar tus empaques troquelados.",
  alternates: { canonical: "/materiales" },
};

export const dynamic = "force-dynamic";

export default async function Materiales() {
  const mats = await listMaterials();
  return (
    <div className="mx-auto max-w-7xl px-5 py-12 lg:px-8">
      <p className="eyebrow">Materiales</p>
      <h1 className="mt-3 text-4xl sm:text-5xl">Materiales para cada empaque</h1>
      <p className="mt-4 max-w-2xl text-muted">No todos los materiales sirven para todos los productos. Cada referencia del catálogo muestra solo las opciones compatibles.</p>
      {mats.length === 0 && (
        <div className="empty-state mt-10">
          <p className="text-xl font-bold">Estamos actualizando los materiales.</p>
          <p className="mt-2 text-muted">Cuéntanos qué empaque necesitas y te recomendamos el material adecuado.</p>
          <Link href="/cotizar" className="btn btn-primary mt-6">Cotizar</Link>
        </div>
      )}
      <div className="mt-12 space-y-8">
        {mats.map((m, i) => {
          const prods = m.products.map((x) => x.product).filter((x) => x.active);
          return (
            <article key={m.id} id={m.slug} className="grid gap-8 card p-5 sm:p-8 lg:grid-cols-12">
              <div className={`lg:col-span-5 ${i % 2 ? "lg:order-2" : ""}`}>
                {m.images.length > 0 ? (
                  <div className="grid grid-cols-2 gap-3">
                    {m.images.slice(0, 2).map((im, n) => (
                      <div key={n} className={`overflow-hidden rounded-[var(--db-radius-lg)] bg-mint ${m.images.length > 1 ? "aspect-square" : "col-span-2 aspect-[4/3]"}`}>
                        <Photo asset={im.asset} alt="" sizes="(min-width:1024px) 20vw, 50vw" className="h-full w-full" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex aspect-[4/3] items-center justify-center rounded-[var(--db-radius-lg)] bg-mint" aria-hidden="true">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/brand/illustrations/materiales.svg" alt="" width={120} height={120} className="h-2/3 w-auto" />
                  </div>
                )}
              </div>
              <div className="lg:col-span-7">
                <p className="text-xs font-medium uppercase tracking-wider text-muted">{m.kind} · {m.code}</p>
                <h2 className="mt-1 text-3xl">{m.name}</h2>
                <p className="mt-3 leading-relaxed text-muted">{m.description}</p>
                <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
                  {list(m.gauges).length > 0 && <div><dt className="font-semibold">Calibres / espesores</dt><dd className="mt-1 flex flex-wrap gap-1.5">{list(m.gauges).map((g) => <span key={g} className="chip">{g}</span>)}</dd></div>}
                  {list(m.colors).length > 0 && <div><dt className="font-semibold">Colores</dt><dd className="mt-1 flex flex-wrap gap-1.5">{list(m.colors).map((g) => <span key={g} className="chip">{g}</span>)}</dd></div>}
                  {specs(m.specs).map((s) => <div key={s.label}><dt className="font-semibold">{s.label}</dt><dd className="text-muted">{s.value}</dd></div>)}
                </dl>
                {m.notes && <p className="mt-4 text-sm text-muted">{m.notes}</p>}
                {prods.length > 0 && (
                  <div className="mt-6 border-t border-dashed border-kraft pt-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted">Productos compatibles</p>
                    <div className="mt-2 flex flex-wrap gap-2">{prods.map((p) => <Link key={p.id} href={`/producto/${p.slug}`} className="chip hover:border-graphite hover:text-graphite">{p.name}</Link>)}</div>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
