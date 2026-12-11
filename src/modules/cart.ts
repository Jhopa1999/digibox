"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getApprovedCustomer, type CustomerRow } from "@/lib/customer-auth";
import { getUnitPrices } from "@/modules/pricing";
import { getShippingFlat } from "@/lib/settings";
import { CART_OPTIONS, validateLine, type LineCode } from "@/lib/order-rules";
import { computeTotals, type CartTotals } from "@/lib/cart-totals";
import { nextQuoteNumber } from "@/lib/quote-number";
import { notifySales } from "@/lib/notify";
import { SITE } from "@/lib/site";

/** Estado de cada línea, recalculado en cada lectura. */
export type CartLineStatus = "ok" | LineCode | "SIN_PRECIO";

export type CartLine = {
  id: string;
  productId: string;
  slug: string;
  name: string;
  code: string;
  materialId: string;
  materialName: string;
  gauge: string;
  unit: string;
  packSize: number;
  min: number | null;
  quantity: number;
  unitPrice: number | null;
  lineTotal: number | null;
  status: CartLineStatus;
  message: string;
};

export type CartView = { lines: CartLine[]; count: number; hasIssues: boolean } & CartTotals;
export type CartResult = { ok: boolean; error?: string; suggestQuote?: boolean; quoteNumber?: number };

class CartChangedError extends Error {}

const MAX_CART_LINES = 30;
const MAX_QTY = 100_000_000;

const NO_PRICE_MSG = "No hay precio para esta combinación o cantidad. Pídenos una cotización.";

const addSchema = z.object({
  productId: z.string().min(1).max(60),
  materialId: z.string().min(1).max(60),
  gauge: z.string().trim().max(60).default(""),
  quantity: z.coerce.number().int().positive().max(MAX_QTY),
});
const idSchema = z.string().min(1).max(60);

const lineInclude = {
  product: { include: { materials: { include: { material: true } } } },
  material: true,
} as const;

/**
 * Carrito del cliente. null si quien mira no es APROBADO (no toca la BD de carrito ni de precios).
 * Nunca incluye guías ni troqueles. Los precios no se guardan: se recalculan aquí.
 */
export async function getCartForViewer(): Promise<CartView | null> {
  const customer = await getApprovedCustomer();
  if (!customer) return null;
  const cart = await db.cart.findUnique({ where: { customerId: customer.id }, include: { items: { include: lineInclude, orderBy: { createdAt: "asc" } } } });
  const items = cart?.items ?? [];
  const prices = (await getUnitPrices(items.map((i) => ({ productId: i.productId, materialId: i.materialId, gauge: i.gauge, quantity: i.quantity })))) ?? [];
  const lines: CartLine[] = items.map((i, idx) => {
    const check = validateLine(i.product, { materialId: i.materialId, gauge: i.gauge, quantity: i.quantity }, CART_OPTIONS);
    const unitPrice = prices[idx] ?? null;
    let status: CartLineStatus = "ok";
    let message = "";
    if (!check.ok) { status = check.code; message = check.message; }
    else if (unitPrice == null) { status = "SIN_PRECIO"; message = NO_PRICE_MSG; }
    const ok = status === "ok";
    return {
      id: i.id, productId: i.productId, slug: i.product.slug, name: i.product.name, code: i.product.code,
      materialId: i.materialId, materialName: i.material.name, gauge: i.gauge, unit: i.product.unit, packSize: i.product.packSize,
      min: check.ok ? check.min : check.min ?? null,
      quantity: i.quantity, unitPrice: ok ? unitPrice : null, lineTotal: ok && unitPrice != null ? unitPrice * i.quantity : null,
      status, message,
    };
  });
  const totals = computeTotals(lines.map((l) => ({ ok: l.status === "ok", lineTotal: l.lineTotal })), await getShippingFlat());
  return { lines, count: lines.length, hasIssues: lines.some((l) => l.status !== "ok"), ...totals };
}

/** Cantidad de líneas del carrito, solo para clientes APROBADOS (null para el resto). Sin precios. */
export async function getCartCount(): Promise<number | null> {
  const customer = await getApprovedCustomer();
  if (!customer) return null;
  return db.cartItem.count({ where: { cart: { customerId: customer.id } } });
}

async function ensureCart(customer: CustomerRow) {
  return db.cart.upsert({ where: { customerId: customer.id }, create: { customerId: customer.id }, update: {} });
}

/** Valida una línea completa (reglas comunes + precio). El precio del navegador nunca se acepta. */
async function checkLine(l: { productId: string; materialId: string; gauge: string; quantity: number }): Promise<CartResult> {
  const product = await db.product.findUnique({ where: { id: l.productId }, include: { materials: { include: { material: true } } } });
  if (!product) return { ok: false, error: "El producto ya no está disponible." };
  const check = validateLine(product, l, CART_OPTIONS);
  if (!check.ok) return { ok: false, error: check.message };
  const [price] = (await getUnitPrices([l])) ?? [null];
  if (price == null) return { ok: false, error: NO_PRICE_MSG, suggestQuote: true };
  return { ok: true };
}

export async function addToCart(input: { productId: string; materialId: string; gauge?: string; quantity: number }): Promise<CartResult> {
  const customer = await getApprovedCustomer();
  if (!customer) return { ok: false, error: "Solo los clientes aprobados pueden usar el carrito." };
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Revisa la cantidad y las opciones elegidas." };
  const d = parsed.data;
  const cart = await ensureCart(customer);
  const key = { cartId: cart.id, productId: d.productId, materialId: d.materialId, gauge: d.gauge };
  const existing = await db.cartItem.findUnique({ where: { cartId_productId_materialId_gauge: key } });
  if (!existing && (await db.cartItem.count({ where: { cartId: cart.id } })) >= MAX_CART_LINES) return { ok: false, error: `El carrito admite hasta ${MAX_CART_LINES} líneas.` };
  const quantity = (existing?.quantity ?? 0) + d.quantity;
  if (quantity > MAX_QTY) return { ok: false, error: "Cantidad demasiado alta." };
  const res = await checkLine({ productId: d.productId, materialId: d.materialId, gauge: d.gauge, quantity });
  if (!res.ok) return res;
  // increment evita perder una suma si dos clics llegan a la vez
  await db.cartItem.upsert({ where: { cartId_productId_materialId_gauge: key }, create: { ...key, quantity: d.quantity }, update: { quantity: { increment: d.quantity } } });
  return { ok: true };
}

async function ownItem(customer: CustomerRow, itemId: unknown) {
  const id = idSchema.safeParse(itemId);
  if (!id.success) return null;
  return db.cartItem.findFirst({ where: { id: id.data, cart: { customerId: customer.id } } });
}

export async function updateCartQty(itemId: string, quantity: number): Promise<CartResult> {
  const customer = await getApprovedCustomer();
  if (!customer) return { ok: false, error: "Solo los clientes aprobados pueden usar el carrito." };
  const q = z.coerce.number().int().positive().max(MAX_QTY).safeParse(quantity);
  if (!q.success) return { ok: false, error: "Cantidad inválida." };
  const item = await ownItem(customer, itemId);
  if (!item) return { ok: false, error: "Esa línea ya no está en tu carrito." };
  const res = await checkLine({ productId: item.productId, materialId: item.materialId, gauge: item.gauge, quantity: q.data });
  if (!res.ok) return res;
  await db.cartItem.update({ where: { id: item.id }, data: { quantity: q.data } });
  return { ok: true };
}

export async function removeFromCart(itemId: string): Promise<CartResult> {
  const customer = await getApprovedCustomer();
  if (!customer) return { ok: false, error: "Solo los clientes aprobados pueden usar el carrito." };
  const item = await ownItem(customer, itemId);
  if (item) await db.cartItem.delete({ where: { id: item.id } });
  return { ok: true };
}

/** Crea una cotización (QuoteRequest) con las líneas del carrito, vinculada al cliente, y vacía el carrito. Exige que todas las líneas sean válidas. */
export async function convertCartToQuote(): Promise<CartResult> {
  const customer = await getApprovedCustomer();
  if (!customer) return { ok: false, error: "Solo los clientes aprobados pueden usar el carrito." };
  const cart = await getCartForViewer();
  if (!cart || cart.count === 0) return { ok: false, error: "Tu carrito está vacío." };
  if (cart.hasIssues) return { ok: false, error: "Corrige o quita las líneas con problemas antes de continuar." };
  const dies = await db.productDie.findMany({ where: { productId: { in: cart.lines.map((l) => l.productId) }, die: { status: "EXISTENTE" } } });
  const lineIds = cart.lines.map((l) => l.id);
  let number = 0;
  // Todo en una transacción: el carrito se vacía primero (un segundo envío encuentra 0 líneas y se revierte)
  // y el consecutivo se calcula dentro; si dos cotizaciones chocan en el número, se reintenta.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      number = await db.$transaction(async (tx) => {
        const removed = await tx.cartItem.deleteMany({ where: { id: { in: lineIds }, cart: { customerId: customer.id } } });
        if (removed.count !== lineIds.length) throw new CartChangedError();
        const n = await nextQuoteNumber(tx);
        await tx.quoteRequest.create({
          data: {
            number: n,
            customerId: customer.id,
            name: customer.contactName,
            company: customer.companyName,
            phone: customer.phone,
            email: customer.email,
            comments: "[Creada desde el carrito]",
            items: {
              create: cart.lines.map((l) => ({
                productId: l.productId,
                productName: `${l.name} (${l.code})`,
                materialId: l.materialId,
                quantity: l.quantity,
                customSize: l.gauge ? `Calibre ${l.gauge}` : "",
                needsNewDie: false,
                dieId: dies.find((d) => d.productId === l.productId)?.dieId ?? null,
              })),
            },
            history: { create: { status: "NUEVA" } },
          },
        });
        return n;
      });
      break;
    } catch (e) {
      if (e instanceof CartChangedError) return { ok: false, error: "Tu carrito cambió. Revísalo e inténtalo de nuevo." };
      if ((e as { code?: string })?.code === "P2002" && attempt < 4) continue;
      throw e;
    }
  }
  await notifySales(`Nueva cotización #${number}`, `${customer.contactName} (${customer.companyName}) desde el carrito\n${customer.phone} · ${customer.email}\n\n${cart.lines.map((l) => `- ${l.name} (${l.code}), ${l.materialName}: ${l.quantity}`).join("\n")}\n\n${SITE.url}/admin/cotizaciones`);
  return { ok: true, quoteNumber: number };
}
