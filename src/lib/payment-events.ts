import { db } from "./db";
import { notifySales } from "./notify";
import { sendOrderMail } from "./order-mail";
import { SITE } from "./site";
import { cop } from "./format";
import { mapStatus, wompiConfig } from "./wompi";

export type EventResult = { outcome: "applied" | "duplicate" | "ignored" | "mismatch"; detail?: string };

type Tx = { id?: unknown; reference?: unknown; status?: unknown; amount_in_cents?: unknown; currency?: unknown };

type Verification = { ok: true } | { ok: false; detail: string };

/**
 * Defensa en profundidad antes de marcar pagado: consulta GET {base}/transactions/{id} con la llave privada y exige que la
 * transacción exista, esté APPROVED y coincida en referencia, monto y moneda con el Payment guardado.
 * Lanza si Wompi no responde o responde que el estado aún no es APPROVED: el webhook contesta 500 y Wompi reintenta.
 */
async function verifyWithWompi(id: unknown, payment: { reference: string; amountInCents: bigint; currency: string }): Promise<Verification> {
  if (typeof id !== "string" || !id) return { ok: false, detail: "evento sin id de transacción" };
  const cfg = wompiConfig();
  const res = await fetch(`${cfg.base}/transactions/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${cfg.privateKey}` }, cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (res.status === 404) return { ok: false, detail: "Wompi no conoce la transacción" };
  if (!res.ok) throw new Error(`Wompi respondió HTTP ${res.status} al verificar la transacción`);
  const t = (await res.json())?.data as Tx | undefined;
  if (!t) throw new Error("Respuesta de Wompi sin datos de transacción");
  if (t.reference !== payment.reference || t.amount_in_cents !== Number(payment.amountInCents) || t.currency !== payment.currency) {
    return { ok: false, detail: "la transacción en Wompi no coincide en referencia, monto o moneda" };
  }
  if (mapStatus(t.status) !== "APPROVED") throw new Error(`Wompi aún reporta ${String(t.status)} para una transacción que el evento da por aprobada`);
  return { ok: true };
}

/**
 * Aplica un evento transaction.updated ya verificado. Idempotente y atómico:
 * un pago APPROVED no se reprocesa ni se degrada, y los efectos (pedido pagado, líneas pagadas fuera del carrito, aviso) ocurren una sola vez.
 */
export async function applyTransactionEvent(body: { data?: { transaction?: Tx } }, raw: string, checksum: string): Promise<EventResult> {
  const t = body.data?.transaction;
  if (!t || typeof t.reference !== "string" || !t.reference) return { outcome: "ignored", detail: "sin referencia" };
  const payment = await db.payment.findUnique({ where: { reference: t.reference }, include: { order: { include: { customer: true, items: true } } } });
  if (!payment) return { outcome: "ignored", detail: "referencia desconocida" };
  if (payment.status === "APPROVED") return { outcome: "duplicate" };

  const status = mapStatus(t.status);
  const mismatch = async (detail: string): Promise<EventResult> => {
    const first = payment.lastEventChecksum !== checksum;
    await db.payment.updateMany({ where: { id: payment.id, status: { not: "APPROVED" } }, data: { rawPayload: raw.slice(0, 20000), lastEventChecksum: checksum } });
    // Un APPROVED que no cuadra significa dinero cobrado sin pedido pagado: hay que avisar al equipo.
    if (status === "APPROVED" && first) {
      await notifySales(`Pago aprobado que no coincide en ${payment.order.number}`, `Wompi aprobó un pago (${payment.reference}) pero ${detail}. El pedido NO se marcó pagado. Revisa la transacción en el panel de Wompi y gestiona la devolución o el pedido.\n\n${SITE.url}/admin/pedidos`);
    }
    return { outcome: "mismatch", detail };
  };
  if (t.amount_in_cents !== Number(payment.amountInCents) || t.currency !== payment.currency) return mismatch("el monto o la moneda del evento son distintos a los del pedido");
  if (payment.lastEventChecksum === checksum && payment.status === status) return { outcome: "duplicate" };
  // Eventos fuera de orden: un estado final no aprobado (DECLINED, VOIDED, ERROR) no se pisa con un evento tardío, salvo APPROVED.
  if (status !== "APPROVED" && payment.status !== "PENDING") return { outcome: "ignored", detail: `evento ${status} tardío sobre un pago ${payment.status}` };
  if (status === "APPROVED") {
    const v = await verifyWithWompi(t.id, payment);
    if (!v.ok) return mismatch(v.detail);
  }

  const providerTransactionId = typeof t.id === "string" ? t.id : null;
  let paidNow = false;
  let alreadyPaidOrder = false;
  let paidOnCancelled = false;
  const applied = await db.$transaction(async (tx) => {
    const upd = await tx.payment.updateMany({
      where: { id: payment.id, status: status === "APPROVED" ? { not: "APPROVED" } : "PENDING" },
      data: { status, rawPayload: raw.slice(0, 20000), lastEventChecksum: checksum, ...(providerTransactionId ? { providerTransactionId } : {}) },
    });
    if (upd.count === 0) return false;
    if (status === "APPROVED") {
      const paid = await tx.order.updateMany({ where: { id: payment.orderId, paymentStatus: { not: "PAGADO" } }, data: { paymentStatus: "PAGADO", paymentMethod: "WOMPI", paidAt: new Date() } });
      if (paid.count === 1) {
        paidNow = true;
        // Solo PENDIENTE_PAGO pasa a CONFIRMADO; un pedido cancelado conserva su estado y exige reembolso manual.
        const conf = await tx.order.updateMany({ where: { id: payment.orderId, status: "PENDIENTE_PAGO" }, data: { status: "CONFIRMADO" } });
        if (conf.count === 1) {
          await tx.orderStatusLog.create({ data: { orderId: payment.orderId, kind: "ESTADO", fromStatus: "PENDIENTE_PAGO", toStatus: "CONFIRMADO", note: "Pago aprobado", customerVisible: true } });
        } else {
          const cur = await tx.order.findUnique({ where: { id: payment.orderId }, select: { status: true } });
          if (cur?.status === "CANCELADO") {
            await tx.order.update({ where: { id: payment.orderId }, data: { refundRequired: true } });
            await tx.orderStatusLog.create({ data: { orderId: payment.orderId, kind: "NOTA", note: "Pago aprobado sobre un pedido cancelado: requiere reembolso manual", customerVisible: false } });
            paidOnCancelled = true;
          }
        }
        // Solo las líneas pagadas: lo que el cliente agregó después de iniciar el pago se conserva.
        for (const it of payment.order.items) {
          if (!it.productId || !it.materialId) continue;
          await tx.cartItem.deleteMany({ where: { cart: { customerId: payment.order.customerId }, productId: it.productId, materialId: it.materialId, gauge: it.gauge, quantity: it.quantity } });
        }
      } else alreadyPaidOrder = true;
    }
    return true;
  });
  if (!applied) return { outcome: "duplicate" };

  const o = payment.order;
  if (paidOnCancelled) {
    await notifySales(`Pago aprobado sobre pedido cancelado ${o.number}`, `${o.customer.companyName} pagó ${cop(o.total)} (${payment.reference}) en un pedido que ya estaba cancelado. El pedido quedó marcado "Requiere reembolso manual": devuelve el dinero desde el panel de Wompi.\n\n${SITE.url}/admin/pedidos/${o.id}`);
  } else if (paidNow) {
    await notifySales(`Pedido ${o.number} pagado`, `${o.customer.contactName} (${o.customer.companyName}) pagó ${cop(o.total)} (IVA incluido, envío ${cop(o.shipping)}).\nReferencia: ${payment.reference}\n\n${SITE.url}/admin/pedidos`);
  } else if (alreadyPaidOrder) {
    await notifySales(`Pago duplicado en ${o.number}`, `Llegó un segundo pago aprobado (${payment.reference}) para un pedido que ya estaba pagado. Revisa y gestiona la devolución.\n\n${SITE.url}/admin/pedidos`);
  }
  // El correo nunca puede romper el webhook: sendOrderMail ya captura sus errores y aquí se protege además todo el bloque.
  if (paidNow && !paidOnCancelled) {
    try { await sendOrderMail("PAGO_APROBADO", o); } catch (e) { console.error("Aviso de pago no enviado", e); }
  }
  return { outcome: "applied" };
}

export type ReconcileResult =
  | { ok: true; outcome: EventResult["outcome"] | "pending"; wompiStatus: string }
  | { ok: false; kind: "no_transaction" | "unavailable" | "invalid"; error: string };

/**
 * Reconciliación manual de un pago PENDING: consulta en Wompi las transacciones de su referencia y aplica la más reciente
 * con la misma applyTransactionEvent del webhook (idempotente; un APPROVED se vuelve a confirmar con GET /transactions/{id}).
 * Si la transacción sigue PENDING no se toca nada. Nunca lanza: Wompi caído o sin transacción devuelve { ok: false }.
 */
export async function reconcilePendingPayment(paymentId: string): Promise<ReconcileResult> {
  const payment = await db.payment.findUnique({ where: { id: paymentId }, select: { id: true, provider: true, status: true, reference: true } });
  if (!payment || payment.provider !== "WOMPI") return { ok: false, kind: "invalid", error: "No encontramos un pago de Wompi para consultar." };
  if (payment.status !== "PENDING") return { ok: false, kind: "invalid", error: "Este pago ya no está pendiente." };
  try {
    const cfg = wompiConfig();
    const res = await fetch(`${cfg.base}/transactions?reference=${encodeURIComponent(payment.reference)}`, { headers: { Authorization: `Bearer ${cfg.privateKey}` }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!res.ok) return { ok: false, kind: "unavailable", error: `Wompi respondió HTTP ${res.status}. Intenta de nuevo en unos minutos.` };
    const list = (await res.json())?.data;
    const txs = (Array.isArray(list) ? list : []).filter((t): t is Tx & { created_at?: unknown } => !!t && typeof t === "object" && (t as Tx).reference === payment.reference);
    if (txs.length === 0) return { ok: false, kind: "no_transaction", error: "Wompi aún no tiene transacción para este pago." };
    const time = (t: { created_at?: unknown }) => (typeof t.created_at === "string" ? Date.parse(t.created_at) || 0 : 0);
    const tx = txs.reduce((a, b) => (time(b) > time(a) ? b : a));
    const status = mapStatus(tx.status);
    if (status === "PENDING") return { ok: true, outcome: "pending", wompiStatus: status };
    const body = { data: { transaction: tx } };
    const r = await applyTransactionEvent(body, JSON.stringify(body), `recon:${payment.id}:${status}`);
    return { ok: true, outcome: r.outcome, wompiStatus: status };
  } catch (e) {
    console.error("Reconciliación con Wompi fallida", e instanceof Error ? e.message : e);
    return { ok: false, kind: "unavailable", error: "No pudimos consultar a Wompi. Intenta de nuevo en unos minutos." };
  }
}
