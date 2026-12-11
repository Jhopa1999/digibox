"use client";
import { useActionState } from "react";
import { saveSettings } from "@/modules/admin/customers";

export function SettingsForm({ shipping }: { shipping: number }) {
  const [s, action, pending] = useActionState(saveSettings, {} as { ok?: boolean; error?: string });
  return (
    <form action={action} className="mt-6 max-w-md space-y-4">
      <div>
        <label className="label" htmlFor="shippingFlatCop">Valor de envío fijo (COP, IVA incluido)</label>
        <input id="shippingFlatCop" name="shippingFlatCop" inputMode="numeric" defaultValue={shipping} className="field" aria-describedby="ship-help" />
        <p id="ship-help" className="help">Se sumará a los pedidos cuando exista la compra en línea. 0 significa por definir.</p>
      </div>
      {s.error && <p role="alert" className="alert alert-error text-sm">{s.error}</p>}
      {s.ok && <p role="status" className="alert alert-success text-sm">Ajustes guardados.</p>}
      <button className="btn btn-primary btn-sm" disabled={pending}>{pending ? "Guardando…" : "Guardar"}</button>
    </form>
  );
}
