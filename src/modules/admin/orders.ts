"use server";
import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { SITE } from "@/lib/site";
import { canCancel, canTransition, isOrderStatus } from "@/lib/order-status";
import { orderStatusLabel } from "@/lib/order-labels";
import { cop } from "@/lib/format";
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
  const { reason } = p.data;
  const o = await db.order.findUnique({ where: { id }, include: { customer: true } });
  if (!o) return { error: "No encontramos el pedido." };
  if (!canCancel(o.status)) return { error: `Un pedido "${orderStatusLabel(o.status)}" no se puede cancelar.` };
  const now = new Date();
  const refund = await db.$transaction(async (tx) => {
    const upd = await tx.order.updateMany({ where: { id, status: o.status }, data: { status: "CANCELADO", cancelledAt: now, cancelReason: reason } });
    if (upd.count === 0) return null;
    // Se lee dentro de la transacción: si un pago se aprobó justo antes, también cuenta como pagado.
    const cur = await tx.order.findUnique({ where: { id }, select: { paymentStatus: true } });
    const needsRefund = cur?.paymentStatus === "PAGADO";
    if (needsRefund) await tx.order.update({ where: { id }, data: { refundRequired: true } });
    await tx.orderStatusLog.create({ data: { orderId: id, kind: "ESTADO", fromStatus: o.status, toStatus: "CANCELADO", note: reason, customerVisible: true, userId: u.id, userName: u.name } });
    return needsRefund;
  });
  if (refund === null) return { error: STALE };
  await sendOrderMail("CANCELADO", o, { reason });
  await notifySalesSafe(
    `Pedido ${o.number} cancelado${refund ? ": requiere reembolso manual" : ""}`,
    `${u.name} canceló el pedido ${o.number} de ${o.customer.companyName}. Motivo: ${reason}.${refund ? "\nEl pedido estaba pagado: hay que devolver el dinero manualmente en el panel de Wompi." : ""}\n\n${SITE.url}/admin/pedidos/${id}`,
  );
  refresh(id);
  return { ok: true };
}

/** Registra un pago por transferencia (fuera de línea). Deja el pedido CONFIRMADO; solo aplica a pedidos sin pagar. */
export async function markPaidOffline(id: string, fd: FormData): Promise<OrderActionResult> {
  const u = await requireUser(["ADMIN", "COMERCIAL"]);
  const p = offlineForm.safeParse({ reference: String(fd.get("reference") ?? ""), note: field(fd, "note") });
  if (!p.success) return { error: firstError(p.error) };
  const { reference, note = "" } = p.data;
  const o = await db.order.findUnique({ where: { id }, include: { customer: true } });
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
    return true;
  });
  if (!done) return { error: STALE };
  await sendOrderMail("PAGO_APROBADO", o);
  await notifySalesSafe(`Pedido ${o.number} pagado por transferencia`, `${u.name} registró el pago de ${cop(o.total)} del pedido ${o.number} de ${o.customer.companyName}. Comprobante: ${reference}.\n\n${SITE.url}/admin/pedidos/${id}`);
  refresh(id);
  return { ok: true };
}
