"use server";
import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { SITE } from "@/lib/site";
import { canTransition, isOrderStatus } from "@/lib/order-status";
import { cancelWithReason, loadOrderForCancel } from "@/lib/order-cancel";
import { expireOrders, type ExpireResult } from "@/lib/order-expiry";
import { clearPaidCartLines } from "@/lib/cart-clear";
import { orderStatusLabel } from "@/lib/order-labels";
import { cop } from "@/lib/format";
import { reconcilePendingPayment } from "@/lib/payment-events";
import { notifySalesSafe, sendOrderMail, type OrderMailKind } from "@/lib/order-mail";

export type OrderActionResult = { ok?: boolean; error?: string };

const text = (max: number) => z.string().trim().max(max, `Máximo ${max} caracteres.`);
const statusForm = z.object({ status: z.string(), carrier: text(80).optional(), trackingNumber: text(80).optional(), message: text(1000).optional() });
const noteForm = z.object({ body: text(2000).min(1, "Escribe el texto de la nota."), visible: z.boolean() });
const offlineForm = z.object({ reference: text(80).min(1, "Escribe la referencia o comprobante del pago."), note: text(500).optional() });
const cancelForm = z.object({ reason: text(500).min(3, "Escribe el motivo de la cancelación.") });

const field = (fd: FormData, k: string) => (fd.has(k) ? String(fd.get(k) ?? "") : undefined);
const firstError = (e: z.ZodError) => e.issues[0]?.message ?? "Datos inválidos.";
const STALE = "El pedido cambió, recarga la página.";
const MAIL_KIND: Partial<Record<string, OrderMailKind>> = { EN_PRODUCCION: "EN_PRODUCCION", DESPACHADO: "DESPACHADO", ENTREGADO: "ENTREGADO" };

function refresh(id: string) {
  revalidatePath(`/admin/pedidos/${id}`);
  revalidatePath("/admin/pedidos");
}

/** Avanza el pedido un paso. La transición se valida en el servidor y se aplica solo si el estado no cambió entretanto. */
export async function changeOrderStatus(id: string, fd: FormData): Promise<OrderActionResult> {
  const u = await requireUser(["ADMIN", "COMERCIAL"]);
  const p = statusForm.safeParse({ status: String(fd.get("status") ?? ""), carrier: field(fd, "carrier"), trackingNumber: field(fd, "trackingNumber"), message: field(fd, "message") });
  if (!p.success) return { error: firstError(p.error) };
  const { status: to, carrier = "", trackingNumber = "", message = "" } = p.data;
  const o = await db.order.findUnique({ where: { id }, include: { customer: true } });
  if (!o) return { error: "No encontramos el pedido." };
  if (!isOrderStatus(to) || to === "CANCELADO") return { error: "Estado no permitido." };
  if (!canTransition(o.status, to, { paid: o.paymentStatus === "PAGADO" })) {
    return { error: `No se puede pasar de "${orderStatusLabel(o.status)}" a "${orderStatusLabel(to)}".` };
  }
  const now = new Date();
  const done = await db.$transaction(async (tx) => {
    const upd = await tx.order.updateMany({
      where: { id, status: o.status, paymentStatus: "PAGADO" },
      data: {
        status: to,
        ...(to === "DESPACHADO" ? { shippedAt: now, carrier, trackingNumber } : {}),
        ...(to === "ENTREGADO" ? { deliveredAt: now } : {}),
      },
    });
    if (upd.count === 0) return false;
    await tx.orderStatusLog.create({ data: { orderId: id, kind: "ESTADO", fromStatus: o.status, toStatus: to, note: message, customerVisible: true, userId: u.id, userName: u.name } });
    return true;
  });
  if (!done) return { error: STALE };
  const kind = MAIL_KIND[to] ?? (message ? "LISTO" : undefined);
  if (kind) await sendOrderMail(kind, o, { message, carrier, trackingNumber });
  refresh(id);
  return { ok: true };
}

/** Nota interna o mensaje visible para el cliente. */
export async function addOrderNote(id: string, fd: FormData): Promise<OrderActionResult> {
  const u = await requireUser(["ADMIN", "COMERCIAL"]);
  const p = noteForm.safeParse({ body: String(fd.get("body") ?? ""), visible: fd.get("visible") === "on" });
  if (!p.success) return { error: firstError(p.error) };
  const o = await db.order.findUnique({ where: { id }, select: { id: true } });
  if (!o) return { error: "No encontramos el pedido." };
  await db.orderStatusLog.create({ data: { orderId: id, kind: p.data.visible ? "MENSAJE" : "NOTA", note: p.data.body, customerVisible: p.data.visible, userId: u.id, userName: u.name } });
  refresh(id);
  return { ok: true };
}

/** Cancela el pedido con motivo. Si ya estaba pagado marca el reembolso manual; nunca llama a Wompi. */
export async function cancelOrder(id: string, fd: FormData): Promise<OrderActionResult> {
  const u = await requireUser(["ADMIN", "COMERCIAL"]);
  const p = cancelForm.safeParse({ reason: String(fd.get("reason") ?? "") });
  if (!p.success) return { error: firstError(p.error) };
  const o = await loadOrderForCancel(id);
  if (!o) return { error: "No encontramos el pedido." };
  // Cancelar un pedido con pago aprobado exige reembolso manual: solo ADMIN. COMERCIAL cancela solo pedidos sin pagar,
  // y onlyUnpaid evita que cancele si el pago se aprobó entretanto.
  const isAdmin = u.role === "ADMIN";
  if (!isAdmin && o.paymentStatus === "PAGADO") return { error: "Solo un administrador puede cancelar un pedido pagado." };
  const r = await cancelWithReason(o, p.data.reason, u, !isAdmin);
  if (r.ok) refresh(id);
  return r;
}

export type ReconcileActionResult = { ok?: boolean; error?: string; message?: string };

/** Consulta a Wompi el estado de un pago pendiente y lo aplica con la misma lógica del webhook. */
export async function reconcilePayment(paymentId: string): Promise<ReconcileActionResult> {
  await requireUser(["ADMIN", "COMERCIAL"]);
  const pay = await db.payment.findUnique({ where: { id: paymentId }, select: { orderId: true } });
  if (!pay) return { error: "No encontramos el pago." };
  const r = await reconcilePendingPayment(paymentId);
  refresh(pay.orderId);
  if (!r.ok) return { error: r.error };
  if (r.outcome === "mismatch") return { error: "Wompi reporta una transacción que no coincide en referencia, monto o moneda. No se cambió el pago; revisa el panel de Wompi." };
  if (r.outcome === "ignored") return { error: "No se pudo aplicar la respuesta de Wompi." };
  if (r.wompiStatus === "APPROVED") return { ok: true, message: r.outcome === "applied" ? "Wompi confirmó el pago: aprobado. El pedido quedó pagado." : "Wompi confirma el pago aprobado y ya estaba registrado." };
  if (r.wompiStatus === "PENDING") return { ok: true, message: "El pago sigue pendiente en Wompi. No se cambió nada." };
  if (r.wompiStatus === "DECLINED") return { ok: true, message: "Wompi reporta el pago como rechazado. Se actualizó el pago." };
  return { ok: true, message: "Wompi reporta el pago como fallido o anulado. Se actualizó el pago." };
}

export type { ExpireResult };
const expireForm = z.object({ days: z.coerce.number().int("Los días deben ser un número entero.").min(1, "Indica entre 1 y 90 días.").max(90, "Indica entre 1 y 90 días.") });

/** Cancela pedidos pendientes de pago con más de N días (solo ADMIN). La lógica compartida con la expiración automática está en lib/order-expiry. */
export async function expirePendingOrders(fd: FormData): Promise<ExpireResult> {
  const u = await requireUser(["ADMIN"]);
  const p = expireForm.safeParse({ days: String(fd.get("days") ?? "7").trim() || "7" });
  if (!p.success) return { error: firstError(p.error) };
  const r = await expireOrders(p.data.days, u, 200);
  revalidatePath("/admin/pedidos");
  return r;
}

/** Registra un pago por transferencia (fuera de línea, solo ADMIN). Deja el pedido CONFIRMADO; solo aplica a pedidos sin pagar. */
export async function markPaidOffline(id: string, fd: FormData): Promise<OrderActionResult> {
  const u = await requireUser(["ADMIN"]);
  const p = offlineForm.safeParse({ reference: String(fd.get("reference") ?? ""), note: field(fd, "note") });
  if (!p.success) return { error: firstError(p.error) };
  const { reference, note = "" } = p.data;
  const o = await db.order.findUnique({ where: { id }, include: { customer: true, items: true } });
  if (!o) return { error: "No encontramos el pedido." };
  if (o.status !== "PENDIENTE_PAGO" || o.paymentStatus !== "PENDIENTE") return { error: "Solo se puede registrar el pago de un pedido pendiente de pago." };
  const now = new Date();
  const done = await db.$transaction(async (tx) => {
    const upd = await tx.order.updateMany({
      where: { id, status: "PENDIENTE_PAGO", paymentStatus: "PENDIENTE" },
      data: { status: "CONFIRMADO", paymentStatus: "PAGADO", paymentMethod: "TRANSFERENCIA", paidAt: now },
    });
    if (upd.count === 0) return false;
    await tx.payment.create({
      data: { orderId: id, provider: "MANUAL", reference: `MANUAL-${o.number}-${randomBytes(4).toString("hex")}`, amountInCents: BigInt(o.total) * 100n, currency: "COP", status: "APPROVED", providerTransactionId: reference, rawPayload: JSON.stringify({ comprobante: reference, nota: note, registradoPor: u.name }) },
    });
    await tx.orderStatusLog.create({ data: { orderId: id, kind: "ESTADO", fromStatus: "PENDIENTE_PAGO", toStatus: "CONFIRMADO", note: "Pago recibido por transferencia", customerVisible: true, userId: u.id, userName: u.name } });
    await tx.orderStatusLog.create({ data: { orderId: id, kind: "NOTA", note: `Pago fuera de línea. Comprobante: ${reference}${note ? `. ${note}` : ""}`, customerVisible: false, userId: u.id, userName: u.name } });
    // Mismas líneas que vacía el webhook al aprobar un pago en línea.
    await clearPaidCartLines(tx, o);
    return true;
  });
  if (!done) return { error: STALE };
  await sendOrderMail("PAGO_APROBADO", o);
  await notifySalesSafe(`Pedido ${o.number} pagado por transferencia`, `${u.name} registró el pago de ${cop(o.total)} del pedido ${o.number} de ${o.customer.companyName}. Comprobante: ${reference}.\n\n${SITE.url}/admin/pedidos/${id}`);
  refresh(id);
  return { ok: true };
}
