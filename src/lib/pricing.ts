/** Lógica pura de precios por volumen (sin dependencias del proyecto). Precios en COP enteros, IVA 19 % incluido. */
export type Tier = { gauge: string; fromQty: number; unitPrice: number };

export const MAX_PRICE_VALUE = 100_000_000;

/**
 * Precio unitario para una cantidad. Si hay escalas específicas del calibre pedido usa solo esas;
 * si no, las de gauge "" (todos los calibres). Devuelve null si la cantidad queda por debajo de la primera escala.
 * La etapa 3 (carrito) lo reutiliza con (productId, materialId, qty, gauge).
 */
export function pickUnitPrice(tiers: Tier[], qty: number, gauge = ""): number | null {
  const specific = gauge ? tiers.filter((t) => t.gauge === gauge) : [];
  const pool = specific.length ? specific : tiers.filter((t) => t.gauge === "");
  let best: Tier | null = null;
  for (const t of pool) if (t.fromQty <= qty && (!best || t.fromQty > best.fromQty)) best = t;
  return best ? best.unitPrice : null;
}

/** Precio mínimo entre todas las escalas (para «Desde»), o null si no hay. */
export function lowestUnitPrice(tiers: Tier[]): number | null {
  return tiers.length ? Math.min(...tiers.map((t) => t.unitPrice)) : null;
}

export type ParsedTiers = { tiers: { fromQty: number; unitPrice: number }[]; error?: string };

function parsePositiveInt(raw: string): number | null {
  let t = raw.replace(/\s/g, "").replace(/^\$/, "");
  // El punto solo vale como separador de miles (1.500); «1.5» o «2500.50» son decimales y se rechazan.
  if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(t)) return null;
  t = t.replace(/\./g, "");
  const v = parseInt(t, 10);
  return v >= 1 && v <= MAX_PRICE_VALUE ? v : null;
}

/** Líneas `cantidad: precio`. `scope` (p. ej. «Cartulina, calibre 14») se usa en los mensajes de error. */
export function validateTierLines(text: string, scope: string): ParsedTiers {
  const out: { fromQty: number; unitPrice: number }[] = [];
  const seen = new Set<number>();
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  for (const [i, line] of lines.entries()) {
    const where = `${scope}, línea ${i + 1}`;
    const idx = line.indexOf(":");
    if (idx === -1) return { tiers: [], error: `${where}: usa el formato «cantidad: precio».` };
    const q = parsePositiveInt(line.slice(0, idx).trim());
    const p = parsePositiveInt(line.slice(idx + 1).trim());
    if (q === null) return { tiers: [], error: `${where}: la cantidad debe ser un entero positivo (máximo ${MAX_PRICE_VALUE.toLocaleString("es-CO")}).` };
    if (p === null) return { tiers: [], error: `${where}: el precio debe ser un entero positivo en COP, sin decimales (máximo ${MAX_PRICE_VALUE.toLocaleString("es-CO")}).` };
    if (seen.has(q)) return { tiers: [], error: `${where}: la cantidad ${q.toLocaleString("es-CO")} está repetida.` };
    seen.add(q);
    out.push({ fromQty: q, unitPrice: p });
  }
  out.sort((a, b) => a.fromQty - b.fromQty);
  return { tiers: out };
}

export const tiersToText = (tiers: { fromQty: number; unitPrice: number }[]) =>
  [...tiers].sort((a, b) => a.fromQty - b.fromQty).map((t) => `${t.fromQty}: ${t.unitPrice}`).join("\n");
