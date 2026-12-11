"use client";
import { useState } from "react";
import { payOrder } from "@/modules/checkout";

/** Pago del pedido con Wompi. El monto lo decide el servidor desde el pedido. */
export function PayOrderButton({ number }: { number: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const pay = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    const res = await payOrder(number);
    if (!res.ok) {
      setBusy(false);
      setError(res.error);
      return;
    }
    // Web Checkout de Wompi: formulario GET, igual que en el checkout del carrito.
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

  return (
    <div className="mt-4">
      <button type="button" onClick={pay} disabled={busy} className="btn btn-primary btn-sm">{busy ? "Abriendo Wompi..." : "Pagar con Wompi"}</button>
      {error && <p role="alert" className="alert alert-error mt-3 text-sm">{error}</p>}
    </div>
  );
}
