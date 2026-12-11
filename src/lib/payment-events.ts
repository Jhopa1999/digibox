import { db } from "./db";
import { notifySales } from "./notify";
import { SITE } from "./site";
import { cop } from "./format";
import { mapStatus } from "./wompi";

export type EventResult = { outcome: "applied" | "duplicate" | "ignored" | "mismatch"; detail?: string };

type Tx = { id?: unknown; reference?: unknown; status?: unknown; amount_in_cents?: unknown; currency?: unknown };

/**
 * Aplica un evento transaction.updated ya verificado. Idempotente y atómico:
 * un pago APPROVED no se reprocesa ni se degrada, y los efectos (pedido pagado, carrito vacío, aviso) ocurren una sola vez.
 */
export async function applyTransactionEvent(body: { data?: { transaction?: Tx } }, raw: string, checksum: string): Promise<EventResult> {
  const t = body.data?.transaction;
  if (!t || typeof t.reference !== "string" || !t.reference) return { outcome: "ignored", detail: "sin referencia" };
  const payment = await db.payment.findUnique({ where: { reference: t.reference }, include: { order: { include: { customer: true } } } });
  if (!payment) return { outcome: "ignored", detail: "referencia desconocida" };
  if (payment.status === "APPROVED") return { outcome: "duplicate" };

  const status = mapStatus(t.status);
  if (t.amount_in_cents !== payment.amountInCents || t.currency !== payment.currency) {
    await db.payment.updateMany({ where: { id: payment.id, status: { not: "APPROVED" } }, data: { rawPayload: raw.slice(0, 20000), lastEventChecksum: checksum } });
    return { outcome: "mismatch", detail: "monto o moneda distintos" };
  }
  if (payment.lastEventChecksum === checksum && payment.status === status) return { outcome: "duplicate" };

  const providerTransactionId = typeof t.id === "string" ? t.id : null;
  let paidNow = false;
  let alreadyPaidOrder = false;
  const applied = await db.$transaction(async (tx) => {
    const upd = await tx.payment.updateMany({
      where: { id: payment.id, status: { not: "APPROVED" } },
      data: { status, rawPayload: raw.slice(0, 20000), lastEventChecksum: checksum, ...(providerTransactionId ? { providerTransactionId } : {}) },
    });
    if (upd.count === 0) return false;
    if (status === "APPROVED") {
      const paid = await tx.order.updateMany({ where: { id: payment.orderId, paymentStatus: { not: "PAGADO" } }, data: { paymentStatus: "PAGADO", status: "CONFIRMADO", paidAt: new Date() } });
      if (paid.count === 1) {
        paidNow = true;
        await tx.cartItem.deleteMany({ where: { cart: { customerId: payment.order.customerId } } });
      } else alreadyPaidOrder = true;
    }
    return true;
  });
  if (!applied) return { outcome: "duplicate" };

  const o = payment.order;
  if (paidNow) {
    await notifySales(`Pedido ${o.number} pagado`, `${o.customer.contactName} (${o.customer.companyName}) pagó ${cop(o.total)} (IVA incluido, envío ${cop(o.shipping)}).\nReferencia: ${payment.reference}\n\n${SITE.url}/admin/pedidos`);
  } else if (alreadyPaidOrder) {
    await notifySales(`Pago duplicado en ${o.number}`, `Llegó un segundo pago aprobado (${payment.reference}) para un pedido que ya estaba pagado. Revisa y gestiona la devolución.\n\n${SITE.url}/admin/pedidos`);
  }
  return { outcome: "applied" };
}
