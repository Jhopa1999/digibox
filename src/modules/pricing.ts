import { db } from "@/lib/db";
import { getApprovedCustomer, getCustomer } from "@/lib/customer-auth";
import { lowestUnitPrice, pickUnitPrice, type Tier } from "@/lib/pricing";

/**
 * ÚNICA puerta de lectura de precios hacia el sitio público. Ninguna página debe consultar db.priceTier directamente.
 * El carrito usa getUnitPrices (abajo), que aplica pickUnitPrice con (productId, materialId, qty, gauge).
 */
/** `available`: el material está en venta. Solo los disponibles cuentan para «Desde». */
export type MaterialPrices = { materialId: string; available: boolean; tiers: Tier[] };
export type ProductPrices = { desde: number | null; materials: MaterialPrices[] };

/** null si quien mira no es un cliente APROBADO (sin tocar la BD). Si lo es, mapa por producto (vacío = a cotizar). */
export async function getPricesForViewer(productIds: string[]): Promise<Map<string, ProductPrices> | null> {
  const customer = await getApprovedCustomer();
  if (!customer) return null;
  const map = new Map<string, ProductPrices>();
  for (const id of productIds) map.set(id, { desde: null, materials: [] });
  if (productIds.length === 0) return map;
  const [rows, links] = await Promise.all([
    db.priceTier.findMany({
      where: { productId: { in: productIds } },
      orderBy: [{ materialId: "asc" }, { gauge: "asc" }, { fromQty: "asc" }],
    }),
    db.productMaterial.findMany({ where: { productId: { in: productIds } }, select: { productId: true, materialId: true, material: { select: { available: true } } } }),
  ]);
  const linked = new Map(links.map((l) => [`${l.productId}|${l.materialId}`, l.material.available]));
  for (const r of rows) {
    const available = linked.get(`${r.productId}|${r.materialId}`);
    if (available === undefined) continue; // material ya no vinculado al producto
    const entry = map.get(r.productId)!;
    let m = entry.materials.find((x) => x.materialId === r.materialId);
    if (!m) entry.materials.push((m = { materialId: r.materialId, available, tiers: [] }));
    m.tiers.push({ gauge: r.gauge, fromQty: r.fromQty, unitPrice: r.unitPrice });
  }
  for (const e of map.values()) e.desde = lowestUnitPrice(e.materials.filter((m) => m.available).flatMap((m) => m.tiers));
  return map;
}

export type ViewerPriceState = "APROBADO" | "PENDIENTE" | "RECHAZADO" | "VISITANTE";

/** Solo para elegir mensajes. Un SUSPENDIDO ya llega como null desde getCustomer(), así que cuenta como visitante. */
export async function getViewerPriceState(): Promise<ViewerPriceState> {
  const c = await getCustomer();
  if (!c) return "VISITANTE";
  return c.status === "APROBADO" || c.status === "PENDIENTE" || c.status === "RECHAZADO" ? c.status : "VISITANTE";
}

export type CardPrice = { desde: number } | { cotizar: true };

/** Valor para la prop `price` de ProductCard. undefined cuando el visitante no es APROBADO (la tarjeta no muestra precio). */
export function cardPrice(prices: Map<string, ProductPrices> | null, productId: string): CardPrice | undefined {
  if (!prices) return undefined;
  const d = prices.get(productId)?.desde;
  return d == null ? { cotizar: true } : { desde: d };
}

export type PriceLineKey = { productId: string; materialId: string; gauge: string; quantity: number };

/**
 * Precio unitario por línea, recalculado desde PriceTier. null (sin tocar la BD) si no es un cliente APROBADO.
 * Cada valor es null si no hay precio para la combinación o la cantidad queda bajo la primera escala.
 */
export async function getUnitPrices(lines: PriceLineKey[]): Promise<(number | null)[] | null> {
  if (!(await getApprovedCustomer())) return null;
  if (lines.length === 0) return [];
  const rows = await db.priceTier.findMany({ where: { productId: { in: [...new Set(lines.map((l) => l.productId))] } } });
  return lines.map((l) => {
    const tiers = rows.filter((r) => r.productId === l.productId && r.materialId === l.materialId);
    return pickUnitPrice(tiers, l.quantity, l.gauge);
  });
}
