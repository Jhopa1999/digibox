import { notifyCustomer, notifySales } from "./notify";
import { orderStatusLabel } from "./order-labels";
import { SITE } from "./site";
import { cop } from "./format";

export type OrderMailKind = "PAGO_APROBADO" | "EN_PRODUCCION" | "LISTO" | "DESPACHADO" | "ENTREGADO" | "CANCELADO" | "LISTO_PARA_PAGO";

type MailOrder = { number: string; total: number; billingEmail: string; contactName: string; customer: { email: string } };
type Extra = { message?: string; carrier?: string; trackingNumber?: string; reason?: string };

const HEAD: Record<OrderMailKind, { subject: (n: string) => string; line: (o: MailOrder) => string }> = {
  PAGO_APROBADO: { subject: (n) => `Recibimos tu pago del pedido ${n}`, line: (o) => `Recibimos tu pago de ${cop(o.total)} (IVA incluido). Tu pedido quedó confirmado.` },
  LISTO_PARA_PAGO: { subject: (n) => `Tu pedido ${n} está listo para pago`, line: (o) => `Preparamos tu pedido por ${cop(o.total)} (IVA incluido). Ya puedes pagarlo desde tu cuenta.` },
  EN_PRODUCCION: { subject: (n) => `Tu pedido ${n} está en producción`, line: () => "Empezamos a fabricar tu pedido." },
  LISTO: { subject: (n) => `Tu pedido ${n} está listo`, line: () => "Tu pedido ya está listo." },
  DESPACHADO: { subject: (n) => `Tu pedido ${n} fue despachado`, line: () => "Despachamos tu pedido." },
  ENTREGADO: { subject: (n) => `Tu pedido ${n} fue entregado`, line: () => "Registramos la entrega de tu pedido. Gracias por comprar con nosotros." },
  CANCELADO: { subject: (n) => `Tu pedido ${n} fue cancelado`, line: () => "Cancelamos tu pedido." },
};

/** Plantilla común de texto para el cliente. Nunca incluye notas internas ni datos de guías o troqueles. */
export function buildOrderMail(kind: OrderMailKind, o: MailOrder, x: Extra = {}) {
  const h = HEAD[kind];
  const lines = [`Hola ${o.contactName},`, "", h.line(o)];
  if (kind === "DESPACHADO" && (x.carrier || x.trackingNumber)) {
    lines.push(`Transportadora: ${x.carrier || "por confirmar"}`, `Guía de transporte: ${x.trackingNumber || "por confirmar"}`);
  }
  if (kind === "CANCELADO" && x.reason) lines.push(`Motivo: ${x.reason}`);
  if (x.message) lines.push("", `Mensaje de DIGIBOX: ${x.message}`);
  lines.push("", `Estado: ${orderStatusLabel(kind === "PAGO_APROBADO" ? "CONFIRMADO" : kind === "LISTO_PARA_PAGO" ? "PENDIENTE_PAGO" : kind)}`, `Consulta tu pedido: ${SITE.url}/cuenta/pedidos/${o.number}`, "", "Equipo DIGIBOX");
  return { subject: h.subject(o.number), text: lines.join("\n") };
}

/** Envía el aviso al cliente. Un fallo se registra y nunca se propaga. */
export async function sendOrderMail(kind: OrderMailKind, o: MailOrder, x: Extra = {}) {
  try {
    const m = buildOrderMail(kind, o, x);
    await notifyCustomer(o.billingEmail || o.customer.email, m.subject, m.text);
  } catch (e) {
    console.error("No se pudo preparar o enviar el aviso del pedido", e);
  }
}

export async function notifySalesSafe(subject: string, text: string) {
  try { await notifySales(subject, text); } catch (e) { console.error("No se pudo avisar al equipo", e); }
}
