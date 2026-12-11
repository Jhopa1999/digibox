"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { startPayment, type CheckoutData } from "@/modules/checkout";
import { AddressForm } from "../cuenta/forms";
import { cop, num } from "@/lib/format";

export function CheckoutClient({ data }: { data: CheckoutData }) {
  const router = useRouter();
  const [addressId, setAddressId] = useState(data.addresses.find((a) => a.isDefault)?.id ?? data.addresses[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [suggestQuote, setSuggestQuote] = useState(false);

  const empty = data.lines.length === 0 && !data.hasIssues;
  const reason = empty ? "Tu carrito está vacío."
    : data.hasIssues ? "Hay líneas con avisos en tu carrito. Corrígelas o quítalas para pagar."
    : data.shippingPending ? "El envío aún no está definido, solicita una cotización."
    : !data.billingComplete ? "Completa tus datos de facturación para pagar."
    : !addressId ? "Elige o agrega una dirección de entrega."
    : "";

  const pay = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    const res = await startPayment({ addressId });
    if (!res.ok) {
      setBusy(false);
      setError(res.error);
      setSuggestQuote(!!res.suggestQuote);
      return;
    }
    // Web Checkout de Wompi: formulario GET. El botón queda deshabilitado mientras el navegador navega.
    const form = document.createElement("form");
    form.method = "GET";
    form.action = res.checkout.url;
    for (const [k, v] of Object.entries(res.checkout.fields)) {
      const i = document.createElement("input");
      i.type = "hidden"; i.name = k; i.value = v;
      form.appendChild(i);
    }
    document.body.appendChild(form);
    form.submit();
  };

  if (empty) {
    return (
      <div>
        <div className="empty-state">
          <p className="text-xl font-bold">Tu carrito está vacío.</p>
          <p className="mt-2 text-muted">Para pagar necesitas al menos una referencia en el carrito.</p>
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
      <div className="space-y-8 lg:col-span-2">
        <section aria-labelledby="h-entrega">
          <h2 id="h-entrega" className="font-sans text-xl">Dirección de entrega</h2>
          {data.addresses.length > 0 && (
            <fieldset className="mt-4 space-y-3">
              <legend className="sr-only">Elige la dirección de entrega</legend>
              {data.addresses.map((a) => (
                <label key={a.id} className="card flex cursor-pointer items-start gap-3 p-4 text-sm">
                  <input type="radio" name="address" value={a.id} checked={addressId === a.id} onChange={() => setAddressId(a.id)} className="mt-1 h-5 w-5 accent-jade" />
                  <span>
                    <span className="block font-semibold">{a.label}{a.isDefault && <span className="tag tag-success ml-2">Principal</span>}</span>
                    <span className="block text-muted">{a.contactName} · {a.phone}</span>
                    <span className="block text-muted">{a.line1}{a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.department}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          <details className="card mt-4 p-5" open={data.addresses.length === 0}>
            <summary className="flex min-h-[44px] cursor-pointer items-center font-semibold">Agregar una dirección nueva</summary>
            <div className="mt-4"><AddressForm onSaved={() => router.refresh()} /></div>
          </details>
        </section>

        <section aria-labelledby="h-fact">
          <h2 id="h-fact" className="font-sans text-xl">Facturación</h2>
          {data.billingComplete ? (
            <div className="card mt-4 p-4 text-sm">
              <p className="font-semibold">{data.billing.name}</p>
              <p className="text-muted">NIT {data.billing.nit}{data.billing.dv ? `-${data.billing.dv}` : ""} · {data.billing.email}</p>
              <p className="text-muted">{data.billing.address}, {data.billing.city}, {data.billing.dept}</p>
              <Link href="/cuenta/facturacion" className="mt-2 inline-flex min-h-[44px] items-center font-semibold text-jade underline">Editar datos de facturación</Link>
            </div>
          ) : (
            <p role="alert" className="alert alert-warning mt-4 text-sm">Faltan datos de facturación. <Link href="/cuenta/facturacion" className="font-semibold underline">Complétalos aquí</Link> y vuelve para pagar.</p>
          )}
        </section>

        <section aria-labelledby="h-lineas">
          <h2 id="h-lineas" className="font-sans text-xl">Tu pedido</h2>
          {data.issues.length > 0 && (
            <div role="alert" className="alert alert-warning mt-4 text-sm">
              <ul className="list-disc pl-5">{data.issues.map((m, i) => <li key={i}>{m}</li>)}</ul>
              <Link href="/carrito" className="mt-2 inline-flex min-h-[44px] items-center font-semibold underline">Volver al carrito</Link>
            </div>
          )}
          <ul className="mt-4 divide-y divide-line card" aria-label="Líneas del pedido">
            {data.lines.map((l, i) => (
              <li key={i} className="flex flex-wrap items-start justify-between gap-3 p-4 text-sm">
                <div>
                  <p className="font-semibold">{l.name}</p>
                  <p className="text-muted">Ref. {l.code} · {l.materialName}{l.gauge ? ` · ${l.gauge}` : ""}</p>
                  <p className="text-muted">{num(l.quantity)} {l.unit} × {cop(l.unitPrice)}</p>
                </div>
                <p className="font-semibold">{cop(l.lineTotal)}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <aside className="card h-fit p-5 lg:sticky lg:top-24" aria-labelledby="resumen">
        <h2 id="resumen" className="font-sans text-lg">Resumen</h2>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd className="font-medium">{cop(data.subtotal)}</dd></div>
          <div className="flex justify-between"><dt>Envío</dt><dd className="font-medium">{data.shippingPending ? "por definir" : cop(data.shipping)}</dd></div>
          <div className="flex justify-between border-t border-line pt-2 text-base"><dt className="font-semibold">Total</dt><dd className="font-semibold">{cop(data.total)}</dd></div>
        </dl>
        <p className="mt-2 text-xs text-muted">IVA incluido (19 %).</p>
        {data.shippingPending && (
          <p role="note" className="alert alert-warning mt-4 text-sm">El envío aún no está definido, solicita una cotización. <Link href="/carrito" className="font-semibold underline">Convierte tu carrito en cotización</Link>.</p>
        )}
        <button type="button" className="btn btn-primary mt-5 w-full" disabled={busy || !!reason} onClick={pay} aria-describedby={reason ? "pago-motivo" : undefined}>
          {busy ? "Redirigiendo a Wompi…" : "Pagar con Wompi"}
        </button>
        {reason && <p id="pago-motivo" className="mt-2 text-center text-xs text-muted">{reason}</p>}
        {error && (
          <p role="alert" className="alert alert-error mt-4 text-sm">
            {error}{suggestQuote && <> <Link href="/carrito" className="font-semibold underline">Ir al carrito</Link></>}
          </p>
        )}
        <p className="mt-4 text-xs text-muted">Pagas en el sitio seguro de Wompi. Al terminar volverás aquí con el estado de tu pago.</p>
      </aside>
    </div>
  );
}
