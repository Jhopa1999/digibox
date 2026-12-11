import Link from "next/link";
import { cop, num } from "@/lib/format";
import type { Tier } from "@/lib/pricing";

/** Se renderiza solo en el servidor y solo para clientes APROBADOS (ver getPricesForViewer). */
export function PriceTable({ materials, unit, slug }: { materials: { id: string; name: string; tiers: Tier[] }[]; unit: string; slug: string }) {
  return (
    <div className="card p-5">
      <p className="eyebrow">Precios por volumen</p>
      <p className="mt-1 text-sm text-muted">Precio por unidad en pesos colombianos. IVA incluido.</p>
      <div className="mt-4 space-y-5">
        {materials.length === 0 && <QuoteCta slug={slug} />}
        {materials.map((m) => {
          const groups = [...new Set(m.tiers.map((t) => t.gauge))].sort((a, b) => (a === "" ? -1 : b === "" ? 1 : a.localeCompare(b, "es")));
          return (
            <div key={m.id}>
              <h2 className="font-sans text-base font-semibold">{m.name}</h2>
              {groups.length === 0 && <QuoteCta slug={slug} />}
              {groups.map((g, gi) => {
                const rows = m.tiers.filter((t) => t.gauge === g).sort((a, b) => a.fromQty - b.fromQty);
                const label = g ? `Calibre ${g}` : groups.length > 1 ? "Otros calibres" : "Todos los calibres";
                const table = (
                  <table className="mt-2 w-full text-sm">
                    <caption className={groups.length > 1 ? "sr-only" : "pb-1 text-left text-xs text-muted"}>{label}</caption>
                    <thead><tr className="border-b border-line text-left text-xs text-muted"><th className="py-1.5 font-medium" scope="col">Desde ({unit})</th><th className="py-1.5 text-right font-medium" scope="col">Precio por unidad</th></tr></thead>
                    <tbody>
                      {rows.map((t) => (
                        <tr key={t.fromQty} className="border-b border-line last:border-0"><td className="py-1.5">{num(t.fromQty)}</td><td className="py-1.5 text-right font-semibold">{cop(t.unitPrice)} <span className="text-xs font-normal text-muted">IVA incluido</span></td></tr>
                      ))}
                    </tbody>
                  </table>
                );
                // con varios calibres, cada tabla se pliega para que la lista no sea larguísima en móvil
                return groups.length > 1 ? (
                  <details key={g} open={gi === 0} className="mt-2 rounded-[var(--db-radius-md)] border border-line px-3">
                    <summary className="flex min-h-[44px] cursor-pointer items-center justify-between text-sm font-semibold">{label}<span className="text-xs font-normal text-muted">{rows.length} {rows.length === 1 ? "escala" : "escalas"}</span></summary>
                    <div className="pb-2">{table}</div>
                  </details>
                ) : <div key={g}>{table}</div>;
              })}
            </div>
          );
        })}
      </div>
      <p className="mt-4 border-t border-line pt-3 text-xs text-muted">Medidas especiales o diseño nuevo: se cotiza aparte.</p>
    </div>
  );
}

function QuoteCta({ slug }: { slug: string }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-3">
      <span className="text-sm font-semibold text-muted">Precio a cotizar</span>
      <Link href={`/cotizar?producto=${slug}`} className="btn btn-secondary btn-sm">Solicitar cotización</Link>
    </div>
  );
}
