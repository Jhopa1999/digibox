"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { QUOTE_STATUSES } from "@/lib/format";
import { nextOrderNumber } from "@/lib/order-number";
import { sendOrderMail } from "@/lib/order-mail";

export async function changeStatus(id: string, fd: FormData) {
  await requireUser();
  const status = String(fd.get("status"));
  if (!QUOTE_STATUSES.some((x) => x.value === status)) return;
  const q = await db.quoteRequest.findUnique({ where: { id } });
  if (!q || q.status === status) return;
  await db.quoteRequest.update({ where: { id }, data: { status, history: { create: { status } } } });
  revalidatePath(`/admin/cotizaciones/${id}`);
  revalidatePath("/admin/cotizaciones");
}

export async function addNote(id: string, fd: FormData) {
  const u = await requireUser();
  const body = String(fd.get("body") ?? "").trim().slice(0, 3000);
  if (!body) return;
  await db.quoteNote.create({ data: { quoteId: id, userId: u.id, body } });
  revalidatePath(`/admin/cotizaciones/${id}`);
}

export async function assignDie(itemId: string, quoteId: string, fd: FormData) {
  await requireUser();
  const dieId = String(fd.get("dieId") ?? "");
  const newDie = fd.get("needsNewDie") === "on";
  await db.quoteItem.update({ where: { id: itemId }, data: { dieId: dieId || null, needsNewDie: newDie } });
  revalidatePath(`/admin/cotizaciones/${quoteId}`);
}

export type QuoteActionResult = { ok?: boolean; error?: string; orderId?: string; orderNumber?: string; existing?: boolean };

const MAX_COP = 100_000_000;
/** Entero COP estricto: solo dígitos, sin decimales, signo ni separadores. */
function parseCop(raw: FormDataEntryValue | null, min: number): number | null {
  const s = String(raw ?? "").trim();
  if (!/^\d{1,9}$/.test(s)) return null;
  const n = Number(s);
  return n >= min && n <= MAX_COP ? n : null;
}

/** Vincula un cliente APROBADO a una cotización que aún no tiene cliente. No crea clientes. */
export async function linkQuoteCustomer(quoteId: string, fd: FormData): Promise<QuoteActionResult> {
  await requireUser();
  const customerId = String(fd.get("customerId") ?? "");
  if (!customerId) return { error: "Elige un cliente aprobado." };
  const c = await db.customer.findUnique({ where: { id: customerId }, select: { status: true } });
  if (!c || c.status !== "APROBADO") return { error: "Solo se puede vincular un cliente aprobado." };
  const upd = await db.quoteRequest.updateMany({ where: { id: quoteId, customerId: null }, data: { customerId } });
  if (upd.count === 0) return { error: "La cotización no existe o ya tiene un cliente vinculado." };
  revalidatePath(`/admin/cotizaciones/${quoteId}`);
  return { ok: true };
}

/**
 * Convierte una cotización APROBADA con cliente APROBADO en un pedido PENDIENTE_PAGO. Precios y totales se calculan aquí:
 * el navegador solo manda precios unitarios, envío y dirección. Una cotización genera un solo pedido (se marca convertedAt con una actualización condicional dentro de la transacción).
 * Nunca copia ni consulta guías o troqueles.
 */
class AlreadyConverted extends Error {}

export async function createOrderFromQuote(quoteId: string, fd: FormData): Promise<QuoteActionResult> {
  const u = await requireUser();
  const existingOf = () => db.order.findFirst({ where: { quoteId }, orderBy: { createdAt: "asc" }, select: { id: true, number: true } });
  const done = (o: { id: string; number: string }, existing: boolean): QuoteActionResult => {
    revalidatePath(`/admin/cotizaciones/${quoteId}`);
    revalidatePath("/admin/pedidos");
    return { ok: true, orderId: o.id, orderNumber: o.number, existing };
  };
  const already = await existingOf();
  if (already) return done(already, true);

  const q = await db.quoteRequest.findUnique({ where: { id: quoteId }, include: { customer: true, items: { include: { product: true, material: true } } } });
  if (!q) return { error: "No encontramos la cotización." };
  if (q.status !== "APROBADA") return { error: "Solo se puede convertir una cotización en estado Aprobada." };
  if (!q.customer) return { error: "Vincula primero un cliente aprobado a la cotización." };
  const customer = q.customer;
  if (customer.status !== "APROBADO") return { error: "El cliente vinculado no está aprobado." };
  if (q.items.length === 0) return { error: "La cotización no tiene productos." };

  const shipping = parseCop(fd.get("shipping"), 0);
  if (shipping === null) return { error: "El envío debe ser un número entero de pesos, entre 0 y 100.000.000." };
  const addressId = String(fd.get("addressId") ?? "");
  const address = addressId ? await db.address.findFirst({ where: { id: addressId, customerId: customer.id } }) : null;
  if (!address) return { error: "Elige una dirección de entrega del cliente." };

  const lines: { productId: string; materialId: string; productName: string; productCode: string; materialName: string; gauge: string; quantity: number; unitPrice: number; lineTotal: number; notes: string }[] = [];
  for (const it of q.items) {
    if (!it.product || !it.material) return { error: `La línea "${it.productName || "sin nombre"}" no tiene producto o material definido en el catálogo. Corrígela antes de convertir.` };
    const price = parseCop(fd.get(`price_${it.id}`), 1);
    if (price === null) return { error: `El precio unitario de "${it.productName || it.product.name}" debe ser un número entero de pesos, entre 1 y 100.000.000.` };
    if (it.quantity < 1) return { error: `La cantidad de "${it.productName || it.product.name}" no es válida.` };
    lines.push({
      productId: it.product.id, materialId: it.material.id, productName: it.productName || it.product.name, productCode: it.product.code,
      materialName: it.material.name, gauge: "", quantity: it.quantity, unitPrice: price, lineTotal: price * it.quantity, notes: it.customSize,
    });
  }
  const subtotal = lines.reduce((a, l) => a + l.lineTotal, 0);
  const total = subtotal + shipping;
  if (total > 2_000_000_000) return { error: "El total del pedido es demasiado alto." };

  let created: { id: string; number: string } | null = null;
  for (let attempt = 0; attempt < 5 && !created; attempt++) {
    try {
      created = await db.$transaction(async (tx) => {
        // Compare-and-set: solo un envío logra pasar convertedAt de null a fecha; el otro espera el bloqueo de fila y recibe count 0.
        const claim = await tx.quoteRequest.updateMany({ where: { id: quoteId, convertedAt: null }, data: { convertedAt: new Date() } });
        if (claim.count === 0) throw new AlreadyConverted();
        const number = await nextOrderNumber(tx);
        const o = await tx.order.create({
          data: {
            number, customerId: customer.id, source: "COTIZACION", quoteId, subtotal, shipping, total, contentHash: `cotizacion-${quoteId}`,
            billingName: customer.billingName || customer.companyName, billingNit: customer.billingNit || customer.nit, billingDv: customer.billingDv,
            billingEmail: customer.billingEmail || customer.email, billingAddress: customer.billingAddress, billingCity: customer.billingCity, billingDept: customer.billingDept,
            contactName: customer.contactName, contactPhone: customer.phone,
            shipLabel: address.label, shipContactName: address.contactName, shipPhone: address.phone, shipDepartment: address.department,
            shipCity: address.city, shipLine1: address.line1, shipLine2: address.line2, shipNotes: address.notes,
            items: { create: lines },
            history: { create: { kind: "ESTADO", toStatus: "PENDIENTE_PAGO", note: `Pedido creado desde la cotización #${q.number}`, customerVisible: true, userId: u.id, userName: u.name } },
          },
          select: { id: true, number: true },
        });
        return o;
      });
    } catch (e) {
      if (e instanceof AlreadyConverted) {
        // Otro envío creó antes el pedido de esta cotización: se devuelve ese.
        const other = await existingOf();
        if (other) return done(other, true);
        return { error: "Esta cotización ya fue convertida en un pedido." };
      }
      // Si chocó el número del pedido (P2002), la transacción se revirtió y se reintenta.
      if ((e as { code?: string })?.code !== "P2002") throw e;
    }
  }
  if (!created) return { error: "No se pudo crear el pedido, intenta de nuevo." };

  await sendOrderMail("LISTO_PARA_PAGO", { number: created.number, total, billingEmail: customer.billingEmail || customer.email, contactName: customer.contactName, customer: { email: customer.email } });
  return done(created, false);
}
