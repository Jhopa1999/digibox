import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, PageHead } from "@/components/admin/ui";
import { cop, dateCO, num } from "@/lib/format";
import { orderStatusLabel, orderStatusTone, paymentAttemptLabel, paymentMethodLabel, paymentStatusMeta } from "@/lib/order-labels";
import { canCancel, nextStatuses } from "@/lib/order-status";
import { CancelForm, NoteForm, OfflinePayForm, ReconcileButton, StatusForm } from "./forms";

export const metadata = { title: "Pedido" };
export const dynamic = "force-dynamic";

/** Resumen del evento de Wompi sin datos sensibles: solo estado, monto, método y fechas. */
function summarize(raw: string) {
  try {
    const t = JSON.parse(raw)?.data?.transaction;
    if (!t) return "";
    return [t.status, t.amount_in_cents != null ? `${t.amount_in_cents} centavos` : "", t.currency, t.payment_method_type, t.status_message].filter(Boolean).join(" · ");
  } catch { return ""; }
}

export default async function PedidoAdmin({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(["ADMIN", "COMERCIAL"]);
  const isAdmin = user.role === "ADMIN";
  const { id } = await params;
  const o = await db.order.findUnique({ where: { id }, include: { customer: true, items: true, payments: { orderBy: { createdAt: "desc" } }, history: { orderBy: { createdAt: "desc" } } } });
  if (!o) notFound();
  const pay = paymentStatusMeta(o.paymentStatus);
  const paid = o.paymentStatus === "PAGADO";
  const next = nextStatuses(o.status, { paid })[0];
  return (
    <div className="max-w-4xl space-y-6">
      <PageHead title={`Pedido ${o.number}`} back={{ href: "/admin/pedidos", label: "Pedidos" }} />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className={`tag ${pay.tone}`}>{pay.label}</span>
        {o.paymentMethod && <span className="tag ring-1 ring-line">Pago: {paymentMethodLabel(o.paymentMethod)}</span>}
        {o.source === "COTIZACION" && <span className="tag ring-1 ring-line">Desde cotización</span>}
        <span className={`tag ${orderStatusTone(o.status)}`}>{orderStatusLabel(o.status)}</span>
        <span className="text-muted">Creado {dateCO(o.createdAt)}{o.paidAt ? ` · Pagado ${dateCO(o.paidAt)}` : ""}</span>
      </div>
      {o.refundRequired && (
        <p role="alert" className="alert alert-error text-sm font-semibold">Requiere reembolso manual en Wompi. El pedido está cancelado y el pago fue aprobado: devuelve el dinero desde el panel de Wompi.</p>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Líneas">
            <ul className="divide-y divide-line text-sm">
              {o.items.map((i) => (
                <li key={i.id} className="flex flex-wrap justify-between gap-3 py-3">
                  <div><p className="font-medium">{i.productName}</p><p className="text-muted">{i.productCode ? `Ref. ${i.productCode} · ` : ""}{i.materialName}{i.gauge ? ` · ${i.gauge}` : ""} · {num(i.quantity)} × {cop(i.unitPrice)}</p></div>
                  <p className="font-medium">{cop(i.lineTotal)}</p>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd>{cop(o.subtotal)}</dd></div>
              <div className="flex justify-between"><dt>Envío</dt><dd>{cop(o.shipping)}</dd></div>
              <div className="flex justify-between font-semibold"><dt>Total (IVA incluido)</dt><dd>{cop(o.total)}</dd></div>
            </dl>
          </Card>
          <Card title="Estado de fabricación" hint={paid ? undefined : o.status === "PENDIENTE_PAGO" ? "El pedido pasa a Confirmado cuando se aprueba el pago." : undefined}>
            <p className="mb-4 text-sm">Estado actual: <strong>{orderStatusLabel(o.status)}</strong>
              {o.carrier || o.trackingNumber ? ` · ${o.carrier || "Transportadora sin indicar"}${o.trackingNumber ? `, guía ${o.trackingNumber}` : ""}` : ""}
              {o.cancelReason ? ` · Motivo: ${o.cancelReason}` : ""}</p>
            {next ? <StatusForm id={o.id} next={next} nextLabel={orderStatusLabel(next)} /> : <p className="text-sm text-muted">No hay más cambios de estado disponibles.</p>}
          </Card>
          <Card title="Notas y mensajes"><NoteForm id={o.id} /></Card>
          <Card title="Historial">
            {o.history.length === 0 ? <p className="text-sm text-muted">Sin movimientos.</p> : (
              <ol className="space-y-3 text-sm">
                {o.history.map((h) => (
                  <li key={h.id} className="rounded-xl bg-paper p-3">
                    <p className="font-medium">
                      {h.kind === "ESTADO" ? `${h.fromStatus ? `${orderStatusLabel(h.fromStatus)} → ` : ""}${orderStatusLabel(h.toStatus ?? "")}` : h.kind === "MENSAJE" ? "Mensaje al cliente" : "Nota"}
                      {!h.customerVisible && <span className="tag ml-2 ring-1 ring-line">Interna</span>}
                    </p>
                    {h.note && <p className="mt-1 whitespace-pre-line text-muted">{h.note}</p>}
                    <p className="mt-1 text-xs text-muted">{dateCO(h.createdAt)} · {h.userName || "Sistema"}</p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
          {isAdmin && o.status === "PENDIENTE_PAGO" && !paid && <Card title="Registrar pago fuera de línea" hint="Para transferencias u otros pagos recibidos sin Wompi. El pedido pasa a Confirmado."><OfflinePayForm id={o.id} /></Card>}
          {canCancel(o.status) && (isAdmin || !paid) && <Card title="Cancelar pedido"><CancelForm id={o.id} paid={paid} /></Card>}
          {!isAdmin && paid && canCancel(o.status) && <Card title="Cancelar pedido"><p className="text-sm text-muted">Este pedido ya está pagado. Solo un administrador puede cancelarlo, porque exige un reembolso manual.</p></Card>}
          <Card title="Pagos">
            <ul className="space-y-3 text-sm">
              {o.payments.map((p) => (
                <li key={p.id} className="rounded-xl bg-paper p-3">
                  <p className="font-medium">{p.provider === "MANUAL" ? "Transferencia · " : ""}{paymentAttemptLabel(p.status)} · {cop(Number(p.amountInCents) / 100)}</p>
                  <p className="break-all text-xs text-muted">Referencia {p.reference}{p.providerTransactionId ? ` · Transacción ${p.providerTransactionId}` : ""} · {dateCO(p.updatedAt)}</p>
                  {p.rawPayload && p.provider !== "MANUAL" && <p className="mt-1 text-xs text-muted">Último evento: {summarize(p.rawPayload) || "recibido"}</p>}
                  {p.provider === "WOMPI" && <ReconcileButton paymentId={p.id} pending={p.status === "PENDING"} />}
                </li>
              ))}
            </ul>
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Cliente">
            <p className="text-sm font-medium">{o.customer.companyName}</p>
            <p className="text-sm text-muted">{o.contactName} · {o.contactPhone}</p>
            <p className="text-sm text-muted">{o.customer.email}</p>
          </Card>
          <Card title="Entrega">
            <p className="text-sm">{o.shipContactName} · {o.shipPhone}</p>
            <p className="text-sm text-muted">{o.shipLine1}{o.shipLine2 ? `, ${o.shipLine2}` : ""}, {o.shipCity}, {o.shipDepartment}</p>
            {o.shipNotes && <p className="text-sm text-muted">{o.shipNotes}</p>}
          </Card>
          <Card title="Facturación">
            <p className="text-sm">{o.billingName}</p>
            <p className="text-sm text-muted">NIT {o.billingNit}{o.billingDv ? `-${o.billingDv}` : ""} · {o.billingEmail}</p>
            <p className="text-sm text-muted">{o.billingAddress}, {o.billingCity}, {o.billingDept}</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
