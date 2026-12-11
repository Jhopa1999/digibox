import { db } from "./db";
import { SITE } from "./site";
import { canCancel } from "./order-status";
import { orderStatusLabel } from "./order-labels";
import { notifySalesSafe, sendOrderMail } from "./order-mail";

export type CancelResult = { ok?: boolean; error?: string };
/** id null = sistema (expiración automática). */
export type Actor = { id: string | null; name: string };
export type CancelTarget = NonNullable<Awaited<ReturnType<typeof loadOrderForCancel>>>;
export const loadOrderForCancel = (id: string) => db.order.findUnique({ where: { id }, include: { customer: true } });

/**
 * Ruta común de cancelación (cancelOrder y expiración): estado, historial con autor, aviso al cliente y al equipo.
 * onlyUnpaid evita cancelar si el pago se aprobó entretanto. No revalida rutas: lo hace quien llama.
 */
export async function cancelWithReason(o: CancelTarget, reason: string, u: Actor, onlyUnpaid = false): Promise<CancelResult> {
  if (!canCancel(o.status)) return { error: `Un pedido "${orderStatusLabel(o.status)}" no se puede cancelar.` };
  const id = o.id;
  const now = new Date();
  const refund = await db.$transaction(async (tx) => {
    const upd = await tx.order.updateMany({ where: { id, status: o.status, ...(onlyUnpaid ? { paymentStatus: "PENDIENTE" } : {}) }, data: { status: "CANCELADO", cancelledAt: now, cancelReason: reason } });
    if (upd.count === 0) return null;
    // Se lee dentro de la transacción: si un pago se aprobó justo antes, también cuenta como pagado.
    const cur = await tx.order.findUnique({ where: { id }, select: { paymentStatus: true } });
    const needsRefund = cur?.paymentStatus === "PAGADO";
    if (needsRefund) await tx.order.update({ where: { id }, data: { refundRequired: true } });
    await tx.orderStatusLog.create({ data: { orderId: id, kind: "ESTADO", fromStatus: o.status, toStatus: "CANCELADO", note: reason, customerVisible: true, userId: u.id, userName: u.name } });
    return needsRefund;
  });
  if (refund === null) return { error: "El pedido cambió, recarga la página." };
  await sendOrderMail("CANCELADO", o, { reason });
  await notifySalesSafe(
    `Pedido ${o.number} cancelado${refund ? ": requiere reembolso manual" : ""}`,
    `${u.name} canceló el pedido ${o.number} de ${o.customer.companyName}. Motivo: ${reason}.${refund ? "\nEl pedido estaba pagado: hay que devolver el dinero manualmente en el panel de Wompi." : ""}\n\n${SITE.url}/admin/pedidos/${id}`,
  );
  return { ok: true };
}
