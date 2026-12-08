import type { Metadata } from "next";
import Link from "next/link";
import { PROCESS } from "@/modules/content";

export const metadata: Metadata = {
  title: "Cómo trabajamos",
  description: "Del producto a la entrega: selección, material, guía o troquel, cotización, fabricación y despacho.",
  alternates: { canonical: "/como-trabajamos" },
};

export default function Proceso() {
  return (
    <div className="mx-auto max-w-5xl px-5 py-12 lg:px-8">
      <p className="eyebrow">Cómo trabajamos</p>
      <h1 className="mt-3 text-5xl font-semibold">Un proceso claro, de la idea a la entrega</h1>
      <p className="mt-4 max-w-2xl text-graphite">Fabricamos bajo pedido. El precio depende del producto, material, calibre, cantidad y de si ya existe la guía.</p>

      <ol className="mt-14 space-y-0">
        {PROCESS.map((s, i) => (
          <li key={s.t} className="relative grid grid-cols-[3rem_1fr] gap-6 pb-12 last:pb-0">
            {i < PROCESS.length - 1 && <span className="absolute left-[1.45rem] top-12 h-[calc(100%-3rem)] w-0 border-l-2 border-dashed border-kraft" aria-hidden />}
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-ink font-display text-lg text-paper">{i + 1}</span>
            <div><h2 className="text-2xl font-semibold">{s.t}</h2><p className="mt-2 max-w-xl leading-relaxed text-graphite">{s.d}</p></div>
          </li>
        ))}
      </ol>

      <section className="mt-16 rounded-3xl bg-ink p-8 text-paper sm:p-12">
        <p className="eyebrow">Guías y troqueles</p>
        <h2 className="mt-3 text-3xl font-semibold">Pagas la guía una sola vez</h2>
        <p className="mt-4 max-w-2xl leading-relaxed text-paper/70">
          La guía es la herramienta que corta y marca cada empaque. Tiene un costo de fabricación único, separado del costo de las unidades. Cuando ya existe, la reutilizamos en tus pedidos futuros sin cobrarla de nuevo.
        </p>
        <Link href="/cotizar" className="btn btn-primary mt-8">Solicitar cotización</Link>
      </section>
    </div>
  );
}
