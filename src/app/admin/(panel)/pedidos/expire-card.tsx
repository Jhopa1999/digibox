"use client";
import { useActionState } from "react";
import { expirePendingOrders, type ExpireResult } from "@/modules/admin/orders";

export function ExpireCard() {
  const [r, act, pending] = useActionState<ExpireResult, FormData>(async (_prev, fd) => {
    const days = String(fd.get("days") ?? "7");
    if (!window.confirm(`Se cancelarán los pedidos sin pago con más de ${days} días, después de consultar a Wompi. ¿Continuar?`)) return {};
    return expirePendingOrders(fd);
  }, {});
  return (
    <section aria-labelledby="expire-title" className="card mb-4 p-4">
      <h2 id="expire-title" className="text-base font-semibold">Cancelar pedidos sin pago</h2>
      <p className="help mt-1">Antes de cancelar se consulta a Wompi. Se omiten los pedidos con pago aprobado o en proceso, y todos si Wompi no responde.</p>
      <form action={act} className="mt-3 flex flex-wrap items-end gap-3">
        <div>
          <label className="label" htmlFor="expire-days">Días sin pago (1 a 90)</label>
          <input id="expire-days" name="days" type="number" min={1} max={90} step={1} defaultValue={7} required className="field w-28" />
        </div>
        <button className="btn btn-danger btn-sm" disabled={pending}>{pending ? "Procesando..." : "Cancelar pedidos sin pago"}</button>
      </form>
      {r.error && <p role="alert" className="alert alert-error mt-3 text-sm">{r.error}</p>}
      {r.ok && <p role="status" className="alert alert-success mt-3 text-sm">Resultado: {r.cancelled} cancelados, {r.skipped} omitidos, {r.errors} con error al consultar a Wompi.</p>}
    </section>
  );
}
