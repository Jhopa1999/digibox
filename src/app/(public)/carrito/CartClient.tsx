"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { convertCartToQuote, removeFromCart, updateCartQty, type CartView } from "@/modules/cart";
import { cop, num } from "@/lib/format";

export function CartClient({ cart }: { cart: CartView }) {
  const router = useRouter();
  const [qtys, setQtys] = useState<Record<string, string>>(() => Object.fromEntries(cart.lines.map((l) => [l.id, String(l.quantity)])));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const update = async (id: string) => {
    setBusy(true);
    const q = /^\d+$/.test(qtys[id] ?? "") ? parseInt(qtys[id], 10) : NaN;
    const res = Number.isFinite(q) ? await updateCartQty(id, q) : { ok: false, error: "Cantidad inválida." };
    setBusy(false);
    setErrors((e) => ({ ...e, [id]: res.ok ? "" : (res.error ?? "No pudimos actualizar.") }));
    if (res.ok) router.refresh();
  };
  const remove = async (id: string) => {
    setBusy(true);
    await removeFromCart(id);
    setBusy(false);
    router.refresh();
  };
  const toQuote = async () => {
    setBusy(true);
    setMsg(null);
    const res = await convertCartToQuote();
    setBusy(false);
    if (res.ok) {
      setMsg({ kind: "ok", text: `Listo. Creamos la solicitud de cotización #${res.quoteNumber} con tu carrito. Te contactaremos pronto.` });
      router.refresh();
    } else setMsg({ kind: "error", text: res.error ?? "No pudimos crear la cotización." });
  };

  const payBlock = cart.hasIssues ? "Corrige las líneas con avisos para pagar."
    : cart.shippingPending ? "El envío aún no está definido: pide una cotización con este carrito."
    : "";

  if (cart.lines.length === 0) {
    return (
      <div>
        {msg && <p role={msg.kind === "ok" ? "status" : "alert"} className={`alert mb-6 text-sm ${msg.kind === "ok" ? "alert-success" : "alert-error"}`}>{msg.text}</p>}
        <div className="empty-state">
          <p className="text-xl font-bold">Tu carrito está vacío.</p>
          <p className="mt-2 text-muted">Agrega referencias desde el catálogo o pide una cotización si necesitas algo a medida.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/catalogo" className="btn btn-primary">Ver catálogo</Link>
            <Link href="/cotizar" className="btn btn-secondary">Cotizar</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-10 lg:grid-cols-3">
      <ul className="space-y-4 lg:col-span-2" aria-label="Líneas del carrito">
        {cart.lines.map((l) => (
          <li key={l.id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-sans text-lg"><Link href={`/producto/${l.slug}`} className="hover:underline">{l.name}</Link></h2>
                <p className="text-sm text-muted">Ref. {l.code} · {l.materialName}{l.gauge ? ` · ${l.gauge}` : ""}</p>
              </div>
              {l.lineTotal != null && <p className="text-right font-semibold">{cop(l.lineTotal)} <span className="block text-xs font-normal text-muted">IVA incluido</span></p>}
            </div>
            {l.status !== "ok" && <p role="alert" className="alert alert-warning mt-3 text-sm">{l.message}</p>}
            {l.unitPrice != null && <p className="mt-2 text-sm text-muted">{cop(l.unitPrice)} por unidad, IVA incluido</p>}
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <div>
                <label className="label" htmlFor={`q-${l.id}`}>Cantidad ({l.unit})</label>
                <input id={`q-${l.id}`} className="field w-36" inputMode="numeric" value={qtys[l.id] ?? ""} onChange={(e) => setQtys((s) => ({ ...s, [l.id]: e.target.value.trim() }))} aria-describedby={`h-${l.id}`} />
              </div>
              <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => update(l.id)}>Actualizar cantidad</button>
              <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => remove(l.id)} aria-label={`Quitar ${l.name} del carrito`}>Quitar</button>
            </div>
            <p id={`h-${l.id}`} className="help">{l.min != null ? `Mínimo ${num(l.min)} ${l.unit}` : ""}{l.packSize > 1 ? `${l.min != null ? ", " : ""}múltiplos de ${num(l.packSize)}` : ""}</p>
            {errors[l.id] && <p role="alert" className="error-text">{errors[l.id]}</p>}
          </li>
        ))}
      </ul>

      <aside className="card h-fit p-5 lg:sticky lg:top-24" aria-labelledby="resumen">
        <h2 id="resumen" className="font-sans text-lg">Resumen</h2>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd className="font-medium">{cop(cart.subtotal)}</dd></div>
          <div className="flex justify-between">
            <dt>Envío</dt>
            <dd className="font-medium">{cart.shippingPending ? "por definir" : cop(cart.shipping)}</dd>
          </div>
          <div className="flex justify-between border-t border-line pt-2 text-base"><dt className="font-semibold">Total</dt><dd className="font-semibold">{cop(cart.total)}</dd></div>
        </dl>
        <p className="mt-2 text-xs text-muted">IVA incluido (19 %). {cart.shippingPending ? "Envío: por definir. Te confirmamos el valor del envío antes de cobrar." : "Envío fijo, IVA incluido."}</p>
        {cart.hasIssues && <p className="mt-3 text-sm text-warning">Corrige o quita las líneas con avisos para continuar. No se cuentan en el total.</p>}
        {payBlock ? (
          <>
            <button type="button" className="btn btn-primary mt-5 w-full" disabled aria-describedby="pago-nota">Pagar</button>
            <p id="pago-nota" className="mt-2 text-center text-xs text-muted">{payBlock}</p>
          </>
        ) : (
          <Link href="/checkout" className="btn btn-primary mt-5 w-full">Pagar</Link>
        )}
        <button type="button" className="btn btn-secondary mt-4 w-full" disabled={busy || cart.hasIssues} onClick={toQuote}>Solicitar cotización con este carrito</button>
        {msg && <p role={msg.kind === "ok" ? "status" : "alert"} className={`alert mt-4 text-sm ${msg.kind === "ok" ? "alert-success" : "alert-error"}`}>{msg.text}</p>}
      </aside>
    </div>
  );
}
