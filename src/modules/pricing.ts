import { db } from "@/lib/db";
import { getApprovedCustomer, getCustomer } from "@/lib/customer-auth";
import { lowestUnitPrice, type Tier } from "@/lib/pricing";

/**
 * ÚNICA puerta de lectura de precios hacia el sitio público. Ninguna página debe consultar db.priceTier directamente.
 * La etapa 3 (carrito) reutilizará pickUnitPrice de src/lib/pricing.ts con (productId, materialId, qty, gauge).
 */
export type MaterialPrices = { materialId: string; tiers: Tier[] };
export type ProductPrices = { desde: number | null; materials: MaterialPrices[] };

/** null si quien mira no es un cliente APROBADO (sin tocar la BD). Si lo es, mapa por producto (vacío = a cotizar). */
export async function getPricesForViewer(productIds: string[]): Promise<Map<string, ProductPrices> | null> {
  const customer = await getApprovedCustomer();
  if (!customer) return null;
  const map = new Map<string, ProductPrices>();
  for (const id of productIds) map.set(id, { desde: null, materials: [] });
  if (productIds.length === 0) return map;
  const rows = await db.priceTier.findMany({
    where: { productId: { in: productIds } },
    orderBy: [{ materialId: "asc" }, { gauge: "asc" }, { fromQty: "asc" }],
  });
  for (const r of rows) {
    const entry = map.get(r.productId)!;
    let m = entry.materials.find((x) => x.materialId === r.materialId);
    if (!m) entry.materials.push((m = { materialId: r.materialId, tiers: [] }));
    m.tiers.push({ gauge: r.gauge, fromQty: r.fromQty, unitPrice: r.unitPrice });
  }
  for (const e of map.values()) e.desde = lowestUnitPrice(e.materials.flatMap((m) => m.tiers));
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
