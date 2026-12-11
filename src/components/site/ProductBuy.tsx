"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { addToCart } from "@/modules/cart";
import { pickUnitPrice, type Tier } from "@/lib/pricing";
import { cop, num } from "@/lib/format";

export type BuyMaterial = { id: string; name: string; gauges: string[]; min: number; tiers: Tier[] };

/**
 * Selector de compra de la ficha. Solo se renderiza para clientes APROBADOS (el servidor no le pasa datos a nadie más).
 * Los precios mostrados son una vista previa; el servidor recalcula todo al agregar.
 */
export function ProductBuy({ productId, slug, unit, packSize, materials }: { productId: string; slug: string; unit: string; packSize: number; materials: BuyMaterial[] }) {
  const router = useRouter();
  const [materialId, setMaterialId] = useState(materials[0]?.id ?? "");
  const mat = materials.find((m) => m.id === materialId) ?? materials[0];
  const [gauge, setGauge] = useState(mat?.gauges[0] ?? "");
  const [qty, setQty] = useState(String(mat?.min ?? ""));
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!mat) {
    return (
      <div className="card p-5 text-sm">
        <p className="eyebrow">Comprar</p>
        <p className="mt-2 text-muted">Por ahora no hay materiales disponibles para comprar en línea.</p>
        <Link href={`/cotizar?producto=${slug}`} className="btn btn-secondary btn-sm mt-3">Cotizar</Link>
      </div>
    );
  }

  const q = /^\d+$/.test(qty) ? parseInt(qty, 10) : NaN;
  const g = mat.gauges.includes(gauge) ? gauge : (mat.gauges[0] ?? "");
  let problem = "";
  if (!Number.isFinite(q) || q <= 0) problem = "Escribe una cantidad.";
  else if (q < mat.min) problem = `La cantidad mínima es ${num(mat.min)} ${unit}.`;
  else if (packSize > 1 && q % packSize !== 0) problem = `La cantidad debe ser múltiplo de ${num(packSize)} ${unit}.`;
  const unitPrice = !problem ? pickUnitPrice(mat.tiers, q, g) : null;
  const noPrice = !problem && unitPrice == null;

  const pickMaterial = (id: string) => {
    const m = materials.find((x) => x.id === id);
    setMaterialId(id);
    setGauge(m?.gauges[0] ?? "");
    setQty(String(m?.min ?? ""));
    setMsg(null);
  };

  const add = async () => {
    setBusy(true);
    setMsg(null);
    const res = await addToCart({ productId, materialId: mat.id, gauge: g, quantity: q });
    setBusy(false);
    if (res.ok) {
      setMsg({ kind: "ok", text: "Agregado a tu carrito." });
      router.refresh();
    } else setMsg({ kind: "error", text: res.error ?? "No pudimos agregarlo." });
  };

  return (
    <div className="card p-5" role="group" aria-labelledby="buy-title">
      <p id="buy-title" className="eyebrow">Agregar al carrito</p>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="buy-material">Material</label>
          <select id="buy-material" className="field" value={mat.id} onChange={(e) => pickMaterial(e.target.value)}>
            {materials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
        {mat.gauges.length > 0 && (
          <div>
            <label className="label" htmlFor="buy-gauge">Calibre</label>
            <select id="buy-gauge" className="field" value={g} onChange={(e) => { setGauge(e.target.value); setMsg(null); }}>
              {mat.gauges.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </div>
        )}
        <div className="sm:col-span-2">
          <label className="label" htmlFor="buy-qty">Cantidad ({unit})</label>
          <input id="buy-qty" className="field" inputMode="numeric" value={qty} onChange={(e) => { setQty(e.target.value.trim()); setMsg(null); }} aria-describedby="buy-help" aria-invalid={problem ? true : undefined} />
          <p id="buy-help" className="help">Mínimo {num(mat.min)} {unit}{packSize > 1 ? `, en múltiplos de ${num(packSize)}` : ""}.</p>
          {problem && <p className="error-text">{problem}</p>}
        </div>
      </div>

      <div className="mt-4 border-t border-line pt-4 text-sm" aria-live="polite">
        {unitPrice != null && (
          <>
            <p>Precio por unidad: <strong>{cop(unitPrice)}</strong> <span className="text-xs text-muted">IVA incluido</span></p>
            <p className="mt-1">Total de la línea: <strong>{cop(unitPrice * q)}</strong> <span className="text-xs text-muted">IVA incluido</span></p>
          </>
        )}
        {noPrice && (
          <p className="text-muted">No tenemos precio para esta combinación o cantidad. Pídenos una cotización.</p>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        {noPrice ? (
          <Link href={`/cotizar?producto=${slug}`} className="btn btn-primary">Cotizar</Link>
        ) : (
          <button type="button" className="btn btn-primary" disabled={busy || !!problem} onClick={add}>Agregar al carrito</button>
        )}
        <Link href="/carrito" className="btn btn-secondary">Ver carrito</Link>
      </div>
      {msg && <p role={msg.kind === "ok" ? "status" : "alert"} className={`alert mt-4 text-sm ${msg.kind === "ok" ? "alert-success" : "alert-error"}`}>{msg.text}</p>}
    </div>
  );
}
