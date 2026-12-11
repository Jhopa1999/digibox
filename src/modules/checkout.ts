"use server";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { getApprovedCustomer, type CustomerRow } from "@/lib/customer-auth";
import { getCartForViewer } from "@/modules/cart";
import { nextOrderNumber } from "@/lib/order-number";
import { SITE } from "@/lib/site";
import { WOMPI_CHECKOUT_URL, integritySignature, wompiConfig } from "@/lib/wompi";

/** Checkout y pago con Wompi. Nunca incluye guías ni troqueles. Todo se recalcula en servidor. */
export type CheckoutAddress = { id: string; label: string; contactName: string; phone: string; department: string; city: string; line1: string; line2: string; notes: string; isDefault: boolean };
export type CheckoutLine = { name: string; code: string; materialName: string; gauge: string; unit: string; quantity: number; unitPrice: number; lineTotal: number };
export type CheckoutData = {
  lines: CheckoutLine[];
  hasIssues: boolean;
  issues: string[];
  addresses: CheckoutAddress[];
  billing: { name: string; nit: string; dv: string; email: string; address: string; city: string; dept: string };
  billingComplete: boolean;
  subtotal: number;
  shipping: number;
  shippingPending: boolean;
  total: number;
};

const billingComplete = (c: CustomerRow) => [c.billingName, c.billingNit, c.billingEmail, c.billingAddress, c.billingCity, c.billingDept].every((v) => v.trim().length > 0);

/** null si quien mira no es un cliente APROBADO. */
export async function getCheckoutData(): Promise<CheckoutData | null> {
  const customer = await getApprovedCustomer();
  if (!customer) return null;
  const [cart, addresses] = await Promise.all([
    getCartForViewer(),
    db.address.findMany({ where: { customerId: customer.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] }),
  ]);
  const lines = cart?.lines ?? [];
  return {
    lines: lines.filter((l) => l.status === "ok").map((l) => ({ name: l.name, code: l.code, materialName: l.materialName, gauge: l.gauge, unit: l.unit, quantity: l.quantity, unitPrice: l.unitPrice as number, lineTotal: l.lineTotal as number })),
    hasIssues: cart?.hasIssues ?? false,
    issues: lines.filter((l) => l.status !== "ok").map((l) => l.message),
    addresses: addresses.map((a) => ({ id: a.id, label: a.label, contactName: a.contactName, phone: a.phone, department: a.department, city: a.city, line1: a.line1, line2: a.line2, notes: a.notes, isDefault: a.isDefault })),
    billing: { name: customer.billingName, nit: customer.billingNit, dv: customer.billingDv, email: customer.billingEmail, address: customer.billingAddress, city: customer.billingCity, dept: customer.billingDept },
    billingComplete: billingComplete(customer),
    subtotal: cart?.subtotal ?? 0,
    shipping: cart?.shipping ?? 0,
    shippingPending: cart?.shippingPending ?? true,
    total: cart?.total ?? 0,
  };
}

export type CheckoutParams = { url: string; fields: Record<string, string> };
export type StartPaymentResult = { ok: true; orderNumber: string; checkout: CheckoutParams } | { ok: false; error: string; suggestQuote?: boolean };

const idSchema = z.string().min(1).max(60);

class OrderRaceError extends Error {}

/**
 * Crea (o reutiliza) el pedido PENDIENTE_PAGO con las líneas congeladas y un Payment PENDING, y devuelve los parámetros del Web Checkout.
 * El navegador solo manda la dirección elegida: monto, líneas y precios salen del servidor.
 */
export async function startPayment(input: { addressId: string }): Promise<StartPaymentResult> {
  const customer = await getApprovedCustomer();
  if (!customer) return { ok: false, error: "Solo los clientes aprobados pueden pagar en línea." };
  const addressId = idSchema.safeParse(input?.addressId);
  if (!addressId.success) return { ok: false, error: "Elige una dirección de entrega." };
  const address = await db.address.findFirst({ where: { id: addressId.data, customerId: customer.id } });
  if (!address) return { ok: false, error: "Elige una dirección de entrega." };
  if (!billingComplete(customer)) return { ok: false, error: "Completa tus datos de facturación antes de pagar." };

  const cart = await getCartForViewer();
  if (!cart || cart.count === 0) return { ok: false, error: "Tu carrito está vacío." };
  if (cart.hasIssues) return { ok: false, error: "Hay líneas con avisos en tu carrito. Corrígelas o quítalas antes de pagar." };
  if (cart.shippingPending) return { ok: false, error: "El envío aún no está definido, solicita una cotización.", suggestQuote: true };

  let cfg;
  try { cfg = wompiConfig(); } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    return { ok: false, error: "El pago en línea no está disponible por ahora. Solicita una cotización o escríbenos." };
  }

  const total = cart.total;
  const contentHash = createHash("sha256").update(JSON.stringify({
    l: cart.lines.map((l) => [l.productId, l.materialId, l.gauge, l.quantity, l.unitPrice]),
    a: [address.id, address.contactName, address.phone, address.department, address.city, address.line1, address.line2, address.notes],
    s: cart.shipping, t: total,
  })).digest("hex");

  const newReference = (n: string) => `${n}-${randomBytes(4).toString("hex")}`;
  let reference = "";
  let orderNumber = "";
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      ({ reference, orderNumber } = await db.$transaction(async (tx) => {
        // Bloqueo por cliente: la escritura (sin cambio de valor) toma el bloqueo de fila en PostgreSQL hasta el commit,
        // así que dos envíos simultáneos se serializan y el segundo ve el pedido del primero. SQLite ya serializa las escrituras.
        await tx.customer.update({ where: { id: customer.id }, data: { email: customer.email } });
        const existing = await tx.order.findFirst({
          where: { customerId: customer.id, status: "PENDIENTE_PAGO", paymentStatus: "PENDIENTE", contentHash },
          include: { payments: { orderBy: { createdAt: "desc" } } },
        });
        if (existing) {
          const pending = existing.payments.find((p) => p.status === "PENDING");
          if (pending) return { reference: pending.reference, orderNumber: existing.number };
          const ref = newReference(existing.number);
          await tx.payment.create({ data: { orderId: existing.id, reference: ref, amountInCents: existing.total * 100, currency: "COP" } });
          return { reference: ref, orderNumber: existing.number };
        }
        const number = await nextOrderNumber(tx);
        const ref = newReference(number);
        await tx.order.create({
          data: {
            number, customerId: customer.id, subtotal: cart.subtotal, shipping: cart.shipping, total, contentHash,
            billingName: customer.billingName, billingNit: customer.billingNit, billingDv: customer.billingDv, billingEmail: customer.billingEmail,
            billingAddress: customer.billingAddress, billingCity: customer.billingCity, billingDept: customer.billingDept,
            contactName: customer.contactName, contactPhone: customer.phone,
            shipLabel: address.label, shipContactName: address.contactName, shipPhone: address.phone, shipDepartment: address.department,
            shipCity: address.city, shipLine1: address.line1, shipLine2: address.line2, shipNotes: address.notes,
            items: { create: cart.lines.map((l) => ({ productId: l.productId, materialId: l.materialId, productName: l.name, productCode: l.code, materialName: l.materialName, gauge: l.gauge, quantity: l.quantity, unitPrice: l.unitPrice as number, lineTotal: l.lineTotal as number })) },
            payments: { create: { reference: ref, amountInCents: total * 100, currency: "COP" } },
          },
        });
        return { reference: ref, orderNumber: number };
      }));
      break;
    } catch (e) {
      if ((e as { code?: string })?.code === "P2002" && attempt < 4) continue;
      throw e;
    }
  }
  if (!reference) throw new OrderRaceError("No se pudo crear el pedido");

  return { ok: true, orderNumber, checkout: buildCheckoutParams(cfg, reference, total * 100) };
}

/** Parámetros del Web Checkout de Wompi. La integridad se firma con el monto recibido, que siempre sale de la BD. */
function buildCheckoutParams(cfg: ReturnType<typeof wompiConfig>, reference: string, amountInCents: number): CheckoutParams {
  return {
    url: WOMPI_CHECKOUT_URL,
    fields: {
      "public-key": cfg.publicKey,
      currency: "COP",
      "amount-in-cents": String(amountInCents),
      reference,
      "signature:integrity": integritySignature(reference, amountInCents, "COP", cfg.integritySecret),
      "redirect-url": `${SITE.url.replace(/\/$/, "")}/pago/resultado`,
    },
  };
}

/**
 * Paga un pedido existente (p. ej. nacido de una cotización). Solo el dueño, solo PENDIENTE_PAGO sin pagar.
 * El monto sale de Order.total en la BD; el navegador solo manda el número de pedido.
 */
export async function payOrder(number: string): Promise<StartPaymentResult> {
  const customer = await getApprovedCustomer();
  if (!customer) return { ok: false, error: "Solo los clientes aprobados pueden pagar en línea." };
  const n = z.string().trim().min(1).max(40).safeParse(number);
  if (!n.success) return { ok: false, error: "No encontramos el pedido." };
  const order = await db.order.findFirst({ where: { number: n.data, customerId: customer.id }, select: { id: true, number: true, total: true, status: true, paymentStatus: true } });
  if (!order) return { ok: false, error: "No encontramos el pedido." };
  if (order.status !== "PENDIENTE_PAGO" || order.paymentStatus !== "PENDIENTE") return { ok: false, error: "Este pedido ya no está pendiente de pago." };
  if (!Number.isInteger(order.total) || order.total <= 0) return { ok: false, error: "El pedido no tiene un total válido." };

  let cfg;
  try { cfg = wompiConfig(); } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    return { ok: false, error: "El pago en línea no está disponible por ahora. Escríbenos y te ayudamos." };
  }
  const amountInCents = order.total * 100;
  let reference = "";
  for (let attempt = 0; attempt < 5 && !reference; attempt++) {
    try {
      reference = await db.$transaction(async (tx) => {
        // Misma serialización por cliente que startPayment: dos clics simultáneos comparten el pago PENDING.
        await tx.customer.update({ where: { id: customer.id }, data: { email: customer.email } });
        const cur = await tx.order.findFirst({ where: { id: order.id, status: "PENDIENTE_PAGO", paymentStatus: "PENDIENTE" }, include: { payments: { where: { status: "PENDING", provider: "WOMPI" }, orderBy: { createdAt: "desc" } } } });
        if (!cur) throw new OrderRaceError("El pedido ya no está pendiente");
        const pending = cur.payments.find((p) => Number(p.amountInCents) === amountInCents);
        if (pending) return pending.reference;
        const ref = `${cur.number}-${randomBytes(4).toString("hex")}`;
        await tx.payment.create({ data: { orderId: cur.id, reference: ref, amountInCents, currency: "COP" } });
        return ref;
      });
    } catch (e) {
      if (e instanceof OrderRaceError) return { ok: false, error: "Este pedido ya no está pendiente de pago." };
      if ((e as { code?: string })?.code === "P2002" && attempt < 4) continue;
      throw e;
    }
  }
  if (!reference) throw new OrderRaceError("No se pudo crear el pago");
  return { ok: true, orderNumber: order.number, checkout: buildCheckoutParams(cfg, reference, amountInCents) };
}
