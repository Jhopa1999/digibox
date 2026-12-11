/** Máquina de estados de fabricación del pedido. Módulo puro (sin alias "@/") para probarlo con tsx. */
export const ORDER_STATUSES = ["PENDIENTE_PAGO", "CONFIRMADO", "EN_PRODUCCION", "LISTO", "DESPACHADO", "ENTREGADO", "CANCELADO"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Pasos de la línea de tiempo del cliente, en orden. */
export const TIMELINE_STEPS: OrderStatus[] = ["CONFIRMADO", "EN_PRODUCCION", "LISTO", "DESPACHADO", "ENTREGADO"];

const FORWARD: Partial<Record<OrderStatus, OrderStatus>> = { CONFIRMADO: "EN_PRODUCCION", EN_PRODUCCION: "LISTO", LISTO: "DESPACHADO", DESPACHADO: "ENTREGADO" };
const CANCELLABLE: OrderStatus[] = ["PENDIENTE_PAGO", "CONFIRMADO", "EN_PRODUCCION", "LISTO"];

export const isOrderStatus = (v: string): v is OrderStatus => (ORDER_STATUSES as readonly string[]).includes(v);
export const isFinal = (s: string) => s === "ENTREGADO" || s === "CANCELADO";
export const canCancel = (s: string) => (CANCELLABLE as string[]).includes(s);

/**
 * Transición manual válida. PENDIENTE_PAGO->CONFIRMADO ocurre solo por pago (webhook, reconciliación o pago fuera de línea),
 * nunca por el selector manual. Sin retrocesos: una corrección se hace con una nota. `paid` indica si el pedido está pagado.
 */
export function canTransition(from: string, to: string, opts: { paid: boolean }): boolean {
  if (!isOrderStatus(from) || !isOrderStatus(to) || from === to) return false;
  if (to === "CANCELADO") return canCancel(from);
  if (from === "PENDIENTE_PAGO" || from === "CANCELADO") return false;
  if (!opts.paid) return false; // fabricar o despachar exige pedido pagado
  return FORWARD[from] === to;
}

/** Estados a los que el selector manual puede mover el pedido (sin incluir CANCELADO, que tiene su propio formulario). */
export function nextStatuses(status: string, opts: { paid: boolean } = { paid: true }): OrderStatus[] {
  const n = FORWARD[status as OrderStatus];
  return n && canTransition(status, n, opts) ? [n] : [];
}
