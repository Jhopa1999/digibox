/** Etiquetas de pedidos y pagos para pantallas de cliente y panel. */
export const PAYMENT_STATUS_LABELS = [
  { value: "PENDIENTE", label: "Pago pendiente", tone: "bg-warning-bg text-warning" },
  { value: "PAGADO", label: "Pagado", tone: "bg-success-bg text-success" },
] as const;
export const paymentStatusMeta = (v: string) => PAYMENT_STATUS_LABELS.find((s) => s.value === v) ?? PAYMENT_STATUS_LABELS[0];

const ORDER_STATUS: Record<string, string> = { PENDIENTE_PAGO: "Pendiente de pago", CONFIRMADO: "Confirmado" };
export const orderStatusLabel = (v: string) => ORDER_STATUS[v] ?? v;

const PAYMENT_ATTEMPT: Record<string, string> = { PENDING: "En proceso", APPROVED: "Aprobado", DECLINED: "Rechazado", VOIDED: "Anulado", ERROR: "Con error" };
export const paymentAttemptLabel = (v: string) => PAYMENT_ATTEMPT[v] ?? v;
