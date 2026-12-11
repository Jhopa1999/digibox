"use client";
import { useActionState } from "react";
import { addOrderNote, cancelOrder, changeOrderStatus, markPaidOffline, reconcilePayment, type OrderActionResult, type ReconcileActionResult } from "@/modules/admin/orders";

type Act = (id: string, fd: FormData) => Promise<OrderActionResult>;

function useOrderForm(action: Act, id: string) {
  return useActionState<OrderActionResult, FormData>(async (_prev, fd) => action(id, fd), {});
}

function Result({ r, okText }: { r: OrderActionResult; okText: string }) {
  if (r.error) return <p role="alert" className="alert alert-error mt-3 text-sm">{r.error}</p>;
  if (r.ok) return <p role="status" className="alert alert-success mt-3 text-sm">{okText}</p>;
  return null;
}

export function StatusForm({ id, next, nextLabel }: { id: string; next: string; nextLabel: string }) {
  const [r, act, pending] = useOrderForm(changeOrderStatus, id);
  const dispatching = next === "DESPACHADO";
  return (
    <form action={act} className="space-y-3">
      <input type="hidden" name="status" value={next} />
      {dispatching && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="carrier">Transportadora (opcional)</label><input id="carrier" name="carrier" maxLength={80} className="field" /></div>
          <div><label className="label" htmlFor="trackingNumber">Guía de transporte (opcional)</label><input id="trackingNumber" name="trackingNumber" maxLength={80} className="field" /></div>
        </div>
      )}
      <div>
        <label className="label" htmlFor="status-message">Mensaje visible para el cliente (opcional)</label>
        <textarea id="status-message" name="message" rows={2} maxLength={1000} className="field" />
      </div>
      <button className="btn btn-primary btn-sm" disabled={pending}>{pending ? "Guardando..." : `Pasar a ${nextLabel}`}</button>
      <Result r={r} okText="Estado actualizado." />
    </form>
  );
}

export function NoteForm({ id }: { id: string }) {
  const [r, act, pending] = useOrderForm(addOrderNote, id);
  return (
    <form action={act} className="space-y-3">
      <div>
        <label className="label" htmlFor="note-body">Nota o mensaje</label>
        <textarea id="note-body" name="body" rows={3} maxLength={2000} required className="field" />
      </div>
      <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm">
        <input type="checkbox" name="visible" className="h-5 w-5 accent-jade" /> Visible para el cliente
      </label>
      <p className="help">Sin marcar, la nota es interna y el cliente no la ve.</p>
      <button className="btn btn-secondary btn-sm" disabled={pending}>{pending ? "Guardando..." : "Agregar"}</button>
      <Result r={r} okText="Guardado." />
    </form>
  );
}

export function CancelForm({ id, paid }: { id: string; paid: boolean }) {
  const [r, act, pending] = useOrderForm(cancelOrder, id);
  return (
    <form action={act} className="space-y-3">
      <div>
        <label className="label" htmlFor="cancel-reason">Motivo de la cancelación *</label>
        <textarea id="cancel-reason" name="reason" rows={2} maxLength={500} required className="field" aria-describedby="cancel-hint" />
        <p id="cancel-hint" className="help">El cliente verá el motivo.{paid ? " El pedido está pagado: quedará marcado para reembolso manual en Wompi." : ""}</p>
      </div>
      <button className="btn btn-danger btn-sm" disabled={pending}>{pending ? "Cancelando..." : "Cancelar pedido"}</button>
      <Result r={r} okText="Pedido cancelado." />
    </form>
  );
}

export function OfflinePayForm({ id }: { id: string }) {
  const [r, act, pending] = useOrderForm(markPaidOffline, id);
  return (
    <form action={act} className="space-y-3">
      <div>
        <label className="label" htmlFor="offline-ref">Referencia o comprobante *</label>
        <input id="offline-ref" name="reference" maxLength={80} required className="field" />
      </div>
      <div>
        <label className="label" htmlFor="offline-note">Nota (opcional, interna)</label>
        <textarea id="offline-note" name="note" rows={2} maxLength={500} className="field" />
      </div>
      <button className="btn btn-primary btn-sm" disabled={pending}>{pending ? "Guardando..." : "Marcar como pagado"}</button>
      <Result r={r} okText="Pago registrado." />
    </form>
  );
}

/** El resultado se conserva aunque el pago deje de estar pendiente y desaparezca el botón. */
export function ReconcileButton({ paymentId, pending }: { paymentId: string; pending: boolean }) {
  const [r, act, busy] = useActionState<ReconcileActionResult, FormData>(async () => reconcilePayment(paymentId), {});
  if (!pending && !r.ok && !r.error) return null;
  return (
    <form action={act} className="mt-2">
      {pending && <button className="btn btn-secondary btn-sm" disabled={busy}>{busy ? "Consultando..." : "Consultar estado en Wompi"}</button>}
      {r.error && <p role="alert" className="alert alert-error mt-2 text-sm">{r.error}</p>}
      {r.ok && r.message && <p role="status" className="alert alert-success mt-2 text-sm">{r.message}</p>}
    </form>
  );
}
