import { db } from "./db";
import { reconcilePendingPayment } from "./payment-events";
import { cancelWithReason, loadOrderForCancel, type Actor } from "./order-cancel";

export type ExpireResult = { ok?: boolean; error?: string; cancelled?: number; skipped?: number; errors?: number };

export const SYSTEM_ACTOR: Actor = { id: null, name: "Sistema" };
export const DEFAULT_EXPIRY_DAYS = 7;
export const AUTO_BATCH = 20;
export const AUTO_INTERVAL_MS = 3_600_000;
const LAST_RUN_KEY = "orderExpiryLastRun";

/** Plazo de la expiración automática: ORDER_EXPIRY_DAYS (entero de 1 a 90); si falta o es inválido, 7 días. */
export function expiryDays(): number {
  const n = Number(process.env.ORDER_EXPIRY_DAYS);
  return Number.isInteger(n) && n >= 1 && n <= 90 ? n : DEFAULT_EXPIRY_DAYS;
}

/**
 * Cancela pedidos pendientes de pago con más de N días. Antes de cancelar cada uno consulta a Wompi sus pagos pendientes:
 * si Wompi no responde, o algún pago está aprobado o en proceso, el pedido se omite. Procesa como máximo `limit` pedidos.
 */
export async function expireOrders(days: number, actor: Actor, limit: number): Promise<ExpireResult> {
  const cutoff = new Date(Date.now() - days * 86_400_000);
  const orders = await db.order.findMany({ where: { status: "PENDIENTE_PAGO", paymentStatus: "PENDIENTE", createdAt: { lt: cutoff } }, select: { id: true, payments: { where: { status: "PENDING", provider: "WOMPI" }, select: { id: true } } }, orderBy: { createdAt: "asc" }, take: limit });
  let cancelled = 0, skipped = 0, errors = 0;
  for (const ord of orders) {
    let safe = true;
    let failed = false;
    for (const pay of ord.payments) {
      const r = await reconcilePendingPayment(pay.id);
      if (r.ok) { if (r.wompiStatus === "APPROVED" || r.wompiStatus === "PENDING") safe = false; }
      else if (r.kind === "unavailable") { failed = true; break; }
      else if (r.kind === "invalid") safe = false;
    }
    if (failed) { errors++; continue; }
    // Se vuelve a leer: la reconciliación pudo pagar el pedido.
    const o = await loadOrderForCancel(ord.id);
    const approved = o ? await db.payment.count({ where: { orderId: o.id, status: "APPROVED" } }) : 0;
    if (!safe || !o || o.status !== "PENDIENTE_PAGO" || o.paymentStatus !== "PENDIENTE" || approved > 0) { skipped++; continue; }
    const res = await cancelWithReason(o, "Expirado por falta de pago", actor, true);
    if (res.ok) cancelled++; else skipped++;
  }
  return { ok: true, cancelled, skipped, errors };
}

/**
 * Reclama el turno de ejecución con un compare-and-set sobre Setting: solo una petición (o instancia) gana por intervalo.
 * La marca se guarda al reclamar, así que un fallo posterior espera al siguiente intervalo.
 */
async function claimRun(now: number, intervalMs: number): Promise<boolean> {
  const stamp = String(now);
  const row = await db.setting.findUnique({ where: { key: LAST_RUN_KEY } });
  if (!row) {
    try { await db.setting.create({ data: { key: LAST_RUN_KEY, value: stamp } }); return true; } catch { return false; }
  }
  const last = Number(row.value);
  if (Number.isFinite(last) && now - last < intervalMs) return false;
  const upd = await db.setting.updateMany({ where: { key: LAST_RUN_KEY, value: row.value }, data: { value: stamp } });
  return upd.count === 1;
}

/**
 * Expiración automática oportunista: se llama al cargar /admin/pedidos. Como máximo una vez por hora, lote de 20, nunca lanza.
 * Devuelve null si no le tocaba correr.
 */
export async function maybeAutoExpire(opts: { intervalMs?: number; batch?: number; now?: number } = {}): Promise<ExpireResult | null> {
  try {
    if (!(await claimRun(opts.now ?? Date.now(), opts.intervalMs ?? AUTO_INTERVAL_MS))) return null;
    return await expireOrders(expiryDays(), SYSTEM_ACTOR, opts.batch ?? AUTO_BATCH);
  } catch (e) {
    console.error("Expiración automática de pedidos falló", e);
    return null;
  }
}
