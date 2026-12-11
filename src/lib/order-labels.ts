/** Etiquetas de pedidos y pagos para pantallas de cliente y panel. */
export const PAYMENT_STATUS_LABELS = [
  { value: "PENDIENTE", label: "Pago pendiente", tone: "bg-warning-bg text-warning" },
  { value: "PAGADO", label: "Pagado", tone: "bg-success-bg text-success" },
] as const;
export const paymentStatusMeta = (v: string) => PAYMENT_STATUS_LABELS.find((s) => s.value === v) ?? PAYMENT_STATUS_LABELS[0];

const ORDER_STATUS: Record<string, { label: string; tone: string }> = {
  PENDIENTE_PAGO: { label: "Pendiente de pago", tone: "bg-warning-bg text-warning" },
  CONFIRMADO: { label: "Confirmado", tone: "bg-info-bg text-info" },
  EN_PRODUCCION: { label: "En producción", tone: "bg-info-bg text-info" },
  LISTO: { label: "Listo", tone: "bg-info-bg text-info" },
  DESPACHADO: { label: "Despachado", tone: "bg-success-bg text-success" },
  ENTREGADO: { label: "Entregado", tone: "bg-success-bg text-success" },
  CANCELADO: { label: "Cancelado", tone: "bg-danger-bg text-danger" },
};
export const orderStatusLabel = (v: string) => ORDER_STATUS[v]?.label ?? v;
export const orderStatusTone = (v: string) => ORDER_STATUS[v]?.tone ?? "bg-paper text-muted ring-1 ring-line";
export const ORDER_STATUS_OPTIONS = Object.entries(ORDER_STATUS).map(([value, m]) => ({ value, label: m.label }));

const PAYMENT_ATTEMPT: Record<string, string> = { PENDING: "En proceso", APPROVED: "Aprobado", DECLINED: "Rechazado", VOIDED: "Anulado", ERROR: "Con error" };
export const paymentAttemptLabel = (v: string) => PAYMENT_ATTEMPT[v] ?? v;

const PAYMENT_METHOD: Record<string, string> = { WOMPI: "Wompi", TRANSFERENCIA: "Transferencia" };
/** Método con el que se pagó el pedido; vacío si aún no hay pago. */
export const paymentMethodLabel = (v: string | null | undefined) => (v ? PAYMENT_METHOD[v] ?? v : "");
