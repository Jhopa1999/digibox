"use client";
import { useState, useTransition } from "react";
import { createOrderFromQuote, linkQuoteCustomer, type QuoteActionResult } from "@/modules/admin/quotes";
import { cop } from "@/lib/format";

export type ConvertLine = { id: string; name: string; material: string; quantity: number; notes: string };
export type ConvertAddress = { id: string; label: string; city: string; line1: string };

export function LinkCustomerForm({ quoteId, customers }: { quoteId: string; customers: { id: string; name: string }[] }) {
  const [r, setR] = useState<QuoteActionResult>({});
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); start(async () => setR(await linkQuoteCustomer(quoteId, fd))); }}
      className="space-y-3"
    >
      <p className="text-sm text-muted">Para convertir esta cotización en pedido, vincula primero un cliente aprobado de la tienda.</p>
      {customers.length === 0 ? <p className="text-sm text-warning">No hay clientes aprobados todavía.</p> : (
        <>
          <div>
            <label className="label" htmlFor="link-customer">Cliente aprobado</label>
            <select id="link-customer" name="customerId" className="field" defaultValue="">
              <option value="" disabled>Elige un cliente</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <button className="btn btn-secondary btn-sm" disabled={pending}>{pending ? "Vinculando..." : "Vincular cliente"}</button>
        </>
      )}
      {r.error && <p role="alert" className="alert alert-error text-sm">{r.error}</p>}
    </form>
  );
}

export function ConvertForm({ quoteId, lines, addresses }: { quoteId: string; lines: ConvertLine[]; addresses: ConvertAddress[] }) {
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [shipping, setShipping] = useState("0");
  const [addressId, setAddressId] = useState(addresses[0]?.id ?? "");
  const [r, setR] = useState<QuoteActionResult>({});
  const [pending, start] = useTransition();

  // Solo vista previa: el servidor recalcula todo.
  const asInt = (v: string) => (/^\d{1,9}$/.test(v.trim()) ? Number(v) : null);
  const sub = lines.map((l) => { const p = asInt(prices[l.id] ?? ""); return p === null ? null : p * l.quantity; });
  const ship = asInt(shipping);
  const subtotal = sub.every((x) => x !== null) ? (sub as number[]).reduce((a, b) => a + b, 0) : null;
  const total = subtotal !== null && ship !== null ? subtotal + ship : null;

  if (addresses.length === 0) return <p className="text-sm text-warning">El cliente no tiene direcciones guardadas. Debe agregar una en su cuenta antes de convertir la cotización.</p>;
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); start(async () => setR(await createOrderFromQuote(quoteId, fd))); }}
      className="space-y-4"
    >
      <p className="text-sm text-muted">Precios en pesos colombianos, IVA (19 %) incluido, solo números enteros sin puntos ni comas.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Líneas de la cotización con su precio unitario</caption>
          <thead><tr className="border-b border-line text-muted"><th scope="col" className="py-2 pr-3 font-medium">Producto</th><th scope="col" className="py-2 pr-3 font-medium">Cantidad</th><th scope="col" className="py-2 pr-3 font-medium">Precio unitario</th><th scope="col" className="py-2 text-right font-medium">Total línea</th></tr></thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.id} className="border-b border-line align-top">
                <td className="py-2 pr-3"><span className="font-medium">{l.name}</span><br /><span className="text-xs text-muted">{l.material}{l.notes ? ` · ${l.notes}` : ""}</span></td>
                <td className="py-2 pr-3">{l.quantity.toLocaleString("es-CO")}</td>
                <td className="py-2 pr-3">
                  <label className="sr-only" htmlFor={`price_${l.id}`}>Precio unitario de {l.name}</label>
                  <input id={`price_${l.id}`} name={`price_${l.id}`} inputMode="numeric" autoComplete="off" value={prices[l.id] ?? ""} onChange={(e) => setPrices({ ...prices, [l.id]: e.target.value })} className="field !w-32" />
                </td>
                <td className="py-2 text-right">{sub[i] === null ? "—" : cop(sub[i] as number)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="conv-shipping">Envío (COP)</label>
          <input id="conv-shipping" name="shipping" inputMode="numeric" autoComplete="off" value={shipping} onChange={(e) => setShipping(e.target.value)} className="field" aria-describedby="conv-shipping-hint" />
          <p id="conv-shipping-hint" className="help">0 significa sin costo de envío.</p>
        </div>
        <div>
          <label className="label" htmlFor="conv-address">Dirección de entrega</label>
          <select id="conv-address" name="addressId" value={addressId} onChange={(e) => setAddressId(e.target.value)} className="field">
            {addresses.map((a) => <option key={a.id} value={a.id}>{a.label} · {a.line1}, {a.city}</option>)}
          </select>
        </div>
      </div>
      <dl className="space-y-1 border-t border-line pt-3 text-sm">
        <div className="flex justify-between"><dt>Subtotal</dt><dd>{subtotal === null ? "—" : cop(subtotal)}</dd></div>
        <div className="flex justify-between"><dt>Envío</dt><dd>{ship === null ? "—" : ship === 0 ? "Sin costo" : cop(ship)}</dd></div>
        <div className="flex justify-between font-semibold"><dt>Total (IVA incluido)</dt><dd>{total === null ? "—" : cop(total)}</dd></div>
      </dl>
      <p className="help">Al confirmar se crea el pedido pendiente de pago y se avisa al cliente. El cliente verá los precios y podrá pagar desde su cuenta.</p>
      <button className="btn btn-primary btn-sm" disabled={pending}>{pending ? "Creando pedido..." : "Crear pedido"}</button>
      {r.error && <p role="alert" className="alert alert-error text-sm">{r.error}</p>}
    </form>
  );
}
